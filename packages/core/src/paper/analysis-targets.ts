import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { paperPortfolios, paperPositions, watchlistItems } from '../db/schema';
import { normalizeTicker } from '../shared/market/tickers';
import { buildPortfolioContext } from './portfolio-context';

export async function getPortfolioTargets(userId: number, portfolioId: number, uniqueItemIds: number[]) {
  const [portfolio] = await db
    .select()
    .from(paperPortfolios)
    .where(
      and(
        eq(paperPortfolios.id, portfolioId),
        eq(paperPortfolios.userId, userId),
        eq(paperPortfolios.status, 'active')
      )
    )
    .limit(1);

  if (!portfolio) return { error: 'portfolio_missing' } as const;

  const [items, positions] = await Promise.all([
    db
      .select()
      .from(watchlistItems)
      .where(
        and(
          eq(watchlistItems.userId, userId),
          eq(watchlistItems.isActive, true),
          inArray(watchlistItems.id, uniqueItemIds)
        )
      ),
    db
      .select()
      .from(paperPositions)
      .where(eq(paperPositions.portfolioId, portfolio.id))
  ]);

  if (items.length !== uniqueItemIds.length) return { error: 'watchlist_changed' } as const;

  const watchlist = items.map(item => item.ticker);
  return {
    targets: items.map(item => {
      const ticker = normalizeTicker(item.ticker);
      return {
        ticker,
        paper: {
          portfolioId: portfolio.id,
          watchlistItemId: item.id,
          context: buildPortfolioContext({ portfolio, positions, targetTicker: ticker, watchlist })
        }
      };
    })
  };
}

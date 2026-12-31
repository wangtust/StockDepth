import { and, eq, inArray, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { db } from '@core/db/drizzle';
import {
  analysisJobs,
  paperAnalysisRuns,
  paperPortfolios,
  paperPositions,
  paperTrades,
  users,
  watchlistItems
} from '@core/db/schema';
import { AmountRangeError, centsFromDecimal } from '@core/paper/amount';
import { executeManualTrade, integerAmount, PaperTradeError, parseIdempotencyKey } from '@core/paper/trading';
import { executePaperDecisionForUser } from '@core/paper/execution';
import { readPaperOverview, readPaperDetails } from '@core/paper/read-query';
import { buildPortfolioContext } from '@core/paper/portfolio-context';
import { ensureInstrument } from '@core/market/catalogue';
import { normalizeTicker } from '@core/market/tickers';
import { getDefaultModelConfig } from '@core/server/model-configs-server';
import { getDepthCreditCostFromDb } from '@core/analysis/pricing-server';
import { lockBillingAccounts, mutateCredits } from '@core/server/credits-ledger';
import { ModelSelectionError, pinModelVersions } from '@core/analysis/model-versions';
import { publicAnalysisJob } from '@core/analysis/public-job';
import { AppError } from '../errors';
import { todayInTradeZone } from '../dates';

/**
 * Paper-trading business logic + data access (CONTRACTS §6). The portfolio
 * setup transaction, watchlist mutations, batch analysis enqueue, and the
 * trade/decision execution wrappers live here; routes only decode HTTP, call
 * guards, and map results. P-09 (conservative): known business failures keep
 * their frozen 400 + message, while unexpected errors now surface as a generic
 * 500 instead of leaking the raw driver message.
 */

export function readOverview(userId: number) {
  return readPaperOverview(userId);
}

export function readDetails(portfolio: { id: number; currency?: string }) {
  return readPaperDetails(portfolio);
}

export interface CreatePortfolioInput {
  name: string;
  initialCash: number;
}

/**
 * Create (or reset an unused) paper portfolio. Mirrors the trade lock order:
 * shares the user row, then serializes against trades before checking usage.
 */
export async function createPortfolio(userId: number, input: CreatePortfolioInput) {
  let initialCashCents: number;
  try {
    initialCashCents = integerAmount(centsFromDecimal(String(input.initialCash)), 'Initial cash', 1);
  } catch (error) {
    // Frozen: monetary validation failures are 400 + the driver message.
    if (error instanceof Error && error.message) throw AppError.badRequest(error.message);
    throw AppError.badRequest('Portfolio setup failed.');
  }

  return db.transaction(async (tx) => {
    const [user] = await tx.select({ status: users.status, deletedAt: users.deletedAt })
      .from(users).where(eq(users.id, userId)).for('share');
    // Frozen: a user disabled mid-session keeps the historical 400 'Unauthorized'.
    if (!user || user.status !== 'active' || user.deletedAt) throw AppError.badRequest('Unauthorized');

    const [existingPortfolio] = await tx
      .select({ id: paperPortfolios.id })
      .from(paperPortfolios)
      .where(and(eq(paperPortfolios.userId, userId), eq(paperPortfolios.status, 'active')))
      .limit(1)
      .for('update');

    if (existingPortfolio) {
      const [usage] = await tx
        .select({
          positions: sql<number>`count(distinct ${paperPositions.id})::int`,
          trades: sql<number>`count(distinct ${paperTrades.id})::int`
        })
        .from(paperPortfolios)
        .leftJoin(paperPositions, eq(paperPositions.portfolioId, paperPortfolios.id))
        .leftJoin(paperTrades, eq(paperTrades.portfolioId, paperPortfolios.id))
        .where(eq(paperPortfolios.id, existingPortfolio.id));

      if ((usage?.positions || 0) > 0 || (usage?.trades || 0) > 0) {
        throw AppError.badRequest('An active paper portfolio with trading history already exists.');
      }

      const [updatedPortfolio] = await tx
        .update(paperPortfolios)
        .set({ name: input.name, initialCashCents, cashCents: initialCashCents, updatedAt: new Date() })
        .where(eq(paperPortfolios.id, existingPortfolio.id))
        .returning();
      return updatedPortfolio;
    }

    const [createdPortfolio] = await tx
      .insert(paperPortfolios)
      .values({ userId, name: input.name, initialCashCents, cashCents: initialCashCents })
      .returning();
    return createdPortfolio;
  });
  // Unexpected DB errors are no longer caught here (P-09): they propagate to
  // the global handler and render as a generic 500 instead of a raw 400 leak.
}

export interface PortfolioSettingsInput {
  portfolioId: number;
  autoTradeEnabled: boolean;
}

export async function updatePortfolioSettings(userId: number, input: PortfolioSettingsInput) {
  const [portfolio] = await db
    .update(paperPortfolios)
    .set({ autoTradeEnabled: input.autoTradeEnabled, updatedAt: new Date() })
    .where(and(eq(paperPortfolios.id, input.portfolioId), eq(paperPortfolios.userId, userId), eq(paperPortfolios.status, 'active')))
    .returning();
  if (!portfolio) throw AppError.notFound('Portfolio not found.');
  return portfolio;
}

export interface WatchlistInput {
  ticker: string;
  market?: string;
  name?: string;
}

export async function addWatchlistItem(userId: number, input: WatchlistInput) {
  const ticker = normalizeTicker(input.ticker);
  const instrument = await ensureInstrument(ticker);
  const [item] = await db
    .insert(watchlistItems)
    .values({
      instrumentId: instrument?.id,
      userId,
      ticker,
      market: input.market || null,
      name: input.name || null,
      isActive: true,
      updatedAt: new Date()
    })
    .onConflictDoUpdate({
      target: [watchlistItems.userId, watchlistItems.ticker],
      set: {
        instrumentId: instrument?.id ?? null,
        market: input.market || null,
        name: input.name || null,
        isActive: true,
        updatedAt: new Date()
      }
    })
    .returning();
  return item;
}

export async function removeWatchlistItem(userId: number, id: number) {
  const [item] = await db
    .update(watchlistItems)
    .set({ isActive: false, updatedAt: new Date() })
    .where(and(eq(watchlistItems.id, id), eq(watchlistItems.userId, userId)))
    .returning();
  if (!item) throw AppError.notFound('Not found');
  return item;
}

export interface PortfolioAnalysisInput {
  portfolioId: number;
  watchlistItemIds: number[];
  tradeDate?: string;
  realtimeData: boolean;
  language: string;
  depth: number;
  analysts: string[];
}

/**
 * Enqueue a batch portfolio analysis: one queued job + charged credits + a
 * paper_analysis_runs row per selected watchlist item, atomically.
 */
export async function enqueuePortfolioAnalysis(userId: number, data: PortfolioAnalysisInput) {
  try {
    const modelConfig = await getDefaultModelConfig();
    if (!modelConfig) {
      throw AppError.badRequest('No active model config is available. Please ask an admin to configure a model.');
    }

    const creditCost = await getDepthCreditCostFromDb(data.depth);
    const uniqueItemIds = [...new Set(data.watchlistItemIds)];
    const totalCreditCost = creditCost * uniqueItemIds.length;
    const tradeDate = data.tradeDate || todayInTradeZone();

    const [portfolio] = await db
      .select()
      .from(paperPortfolios)
      .where(and(eq(paperPortfolios.id, data.portfolioId), eq(paperPortfolios.userId, userId), eq(paperPortfolios.status, 'active')))
      .limit(1);
    if (!portfolio) throw AppError.notFound('Portfolio not found.');

    const [items, positions] = await Promise.all([
      db.select().from(watchlistItems).where(and(eq(watchlistItems.userId, userId), eq(watchlistItems.isActive, true), inArray(watchlistItems.id, uniqueItemIds))),
      db.select().from(paperPositions).where(eq(paperPositions.portfolioId, portfolio.id))
    ]);
    if (items.length !== uniqueItemIds.length) {
      throw AppError.badRequest('One or more selected stocks are no longer in your watchlist.');
    }

    const contexts = new Map(items.map((item) => [item.id, buildPortfolioContext({
      portfolio,
      positions,
      targetTicker: normalizeTicker(item.ticker),
      watchlist: items.map((watchlistItem) => watchlistItem.ticker)
    })]));

    const jobs = await db.transaction(async (tx) => {
      const [account] = await lockBillingAccounts(tx, [userId]);
      if (!account || account.analysisCredits < totalCreditCost) return null;
      const pinned = await pinModelVersions(tx, modelConfig, modelConfig);
      let remainingCredits = account.analysisCredits;

      const createdJobs = [];
      for (const item of items) {
        const ticker = normalizeTicker(item.ticker);
        const context = contexts.get(item.id)!;

        const instrument = await ensureInstrument(ticker, tx);
        const [createdJob] = await tx
          .insert(analysisJobs)
          .values({
            runId: `saas-job-${randomUUID()}`,
            userId,
            ticker,
            instrumentId: instrument.id,
            tradeDate,
            realtimeData: data.realtimeData,
            language: data.language,
            depth: data.depth,
            analysts: JSON.stringify(data.analysts),
            ...pinned,
            chargedCredits: creditCost,
            status: 'queued'
          })
          .returning();

        const charged = await mutateCredits(tx, {
          userId,
          jobId: createdJob.id,
          amount: -creditCost,
          reason: 'paper_portfolio_analysis',
          operationKey: `analysis-charge:${createdJob.id}`
        });
        remainingCredits = charged.balance;

        await tx.insert(paperAnalysisRuns).values({
          portfolioId: portfolio.id,
          userId,
          watchlistItemId: item.id,
          analysisJobId: createdJob.id,
          ticker,
          context
        });

        createdJobs.push(createdJob);
      }

      return { jobs: createdJobs, creditCost, totalCreditCost, remainingCredits };
    });

    if (!jobs) {
      throw AppError.paymentRequired(`Not enough analysis credits. This batch costs ${totalCreditCost} credits.`);
    }

    return { ...jobs, jobs: jobs.jobs.map(publicAnalysisJob) };
  } catch (error) {
    if (error instanceof ModelSelectionError) throw AppError.badRequest(error.message);
    if (error instanceof AmountRangeError) throw AppError.unprocessable('Monetary valuation exceeds the supported safe integer range.');
    throw error;
  }
}

type ManualTradeInput = Parameters<typeof executeManualTrade>[1];

/**
 * Execute a manual trade. The route wraps parse+execute in its try/catch so a
 * malformed body maps to the frozen 400 'Trade failed.' (not a 500); this is a
 * thin pass-through to the core executor.
 */
export function executeTrade(userId: number, input: ManualTradeInput, key: string | undefined) {
  return executeManualTrade(userId, input, key);
}

/** Execute a saved decision; PaperTradeError keeps its frozen status, others → 400. */
export async function executeDecision(userId: number, decisionId: number) {
  try {
    return await executePaperDecisionForUser(decisionId, userId);
  } catch (error) {
    if (error instanceof PaperTradeError) throw error;
    throw AppError.badRequest('Execution failed.');
  }
}

export { parseIdempotencyKey };
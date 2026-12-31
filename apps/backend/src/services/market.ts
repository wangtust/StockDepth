import { and, asc, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { db } from '@core/db/drizzle';
import { analysisDecisions, analysisJobs, dailyPrices, instruments } from '@core/db/schema';
import { jobModelFields } from '@core/analysis/job-models';
import { listInstruments as coreListInstruments, instrumentDetail as coreInstrumentDetail, marketRecords, quoteDTO } from '@core/market/service';

/**
 * Market data access + orchestration (CONTRACTS §6). The catalogue reads delegate
 * to @core/market/service; the decisions chart query and the sync transaction
 * (which carried SQL in the route) live here.
 */

/**
 * Catalogue list. With `includeQuote`, attaches an optional `latestQuote`
 * summary per item using a single batched marketRecords query (no N+1). The
 * default (no include) response is byte-identical to the frozen baseline.
 */
export async function listInstruments(opts: { q?: string; before?: number; limit?: number }, options: { includeQuote?: boolean } = {}) {
  const page = await coreListInstruments(opts);
  if (!options.includeQuote) return page;
  const ids = page.instruments.map((item) => item.id);
  if (ids.length === 0) return page;
  const records = await marketRecords(ids);
  return {
    ...page,
    instruments: page.instruments.map((item) => {
      const record = records.get(item.id);
      return { ...item, latestQuote: record?.quote ? quoteDTO(record.instrument, record.quote) : null };
    })
  };
}

export function getInstrumentDetail(id: number, opts: { before?: string; limit?: number }) {
  return coreInstrumentDetail(id, opts);
}

export interface InstrumentDecisionsQuery {
  basis: 'analysis' | 'generated';
  from: string;
  to: string;
}

/**
 * Price chart + analysis decisions for an instrument. Uses one unadjusted
 * source series throughout (never mixes vendor series). Returns null when the
 * instrument does not exist (route renders 404).
 */
export async function getInstrumentDecisions(userId: number, instrumentId: number, q: InstrumentDecisionsQuery) {
  const [instrument] = await db.select().from(instruments).where(eq(instruments.id, instrumentId)).limit(1);
  if (!instrument) return null;

  const { basis, from, to } = q;
  const [sourceRow] = await db.select({ source: dailyPrices.source }).from(dailyPrices)
    .where(and(eq(dailyPrices.instrumentId, instrument.id), eq(dailyPrices.adjusted, false), gte(dailyPrices.tradingDate, from), lte(dailyPrices.tradingDate, to)))
    .orderBy(desc(dailyPrices.tradingDate), desc(dailyPrices.fetchedAt), asc(dailyPrices.source)).limit(1);

  const decisionDate = basis === 'generated'
    ? sql<string>`to_char((${analysisJobs.completedAt} at time zone 'UTC') at time zone ${instrument.timezone || 'UTC'}, 'YYYY-MM-DD')`
    : sql<string>`${analysisJobs.tradeDate}`;

  const [prices, decisions] = await Promise.all([
    sourceRow
      ? db.select({ date: dailyPrices.tradingDate, close: dailyPrices.close }).from(dailyPrices)
          .where(and(eq(dailyPrices.instrumentId, instrument.id), eq(dailyPrices.source, sourceRow.source), eq(dailyPrices.adjusted, false), gte(dailyPrices.tradingDate, from), lte(dailyPrices.tradingDate, to)))
          .orderBy(asc(dailyPrices.tradingDate))
      : Promise.resolve([]),
    db.select({
      jobId: analysisJobs.id, date: decisionDate, analysisDate: analysisJobs.tradeDate, completedAt: analysisJobs.completedAt,
      model: jobModelFields.deepModel, action: analysisDecisions.action, summary: analysisDecisions.summary, extractionStatus: analysisDecisions.extractionStatus
    })
      .from(analysisJobs).leftJoin(analysisDecisions, eq(analysisDecisions.jobId, analysisJobs.id))
      .where(and(eq(analysisJobs.userId, userId), eq(analysisJobs.instrumentId, instrument.id), eq(analysisJobs.status, 'complete'), isNull(analysisJobs.hiddenAt), gte(decisionDate, from), lte(decisionDate, to)))
      .orderBy(asc(decisionDate), asc(analysisJobs.id))
  ]);

  return {
    prices,
    decisions,
    source: sourceRow?.source ?? null,
    adjusted: false,
    currency: instrument.currency,
    timezone: instrument.timezone,
    from,
    to
  };
}

/** Toggle an instrument's sync flag inside a transaction; null when not found. */
export async function syncInstrument(instrumentId: number, enabled: boolean) {
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(instruments).where(eq(instruments.id, instrumentId)).for('update');
    if (!current) return null;
    const [updated] = await tx.update(instruments).set({ syncEnabled: enabled }).where(eq(instruments.id, instrumentId))
      .returning({ id: instruments.id, enabled: instruments.syncEnabled });
    return updated;
  });
}
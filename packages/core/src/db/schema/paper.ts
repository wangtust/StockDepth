import {
  pgTable,
  serial,
  varchar,
  text,
  timestamp,
  integer,
  bigint,
  numeric,
  index,
  uniqueIndex,
  boolean,
  uuid,
  jsonb,
  check,
  foreignKey,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { cents } from './cents';
import { users } from './users-billing';
import { instruments, priceSnapshots } from './market';
import { analysisJobs, llmModelConfigVersions } from './analysis';

export const watchlistItems = pgTable(
  'watchlist_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    instrumentId: integer('instrument_id').references(() => instruments.id),
    ticker: varchar('ticker', { length: 40 }).notNull(),
    market: varchar('market', { length: 40 }),
    name: varchar('name', { length: 160 }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('watchlist_items_id_owner_idx').on(table.id,table.userId),
    uniqueIndex('watchlist_items_user_ticker_idx').on(table.userId, table.ticker),
    index('watchlist_items_user_active_idx').on(table.userId, table.isActive),
  ]
);

export const paperPortfolios = pgTable(
  'paper_portfolios',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    name: varchar('name', { length: 120 }).notNull().default('Paper Portfolio'),
    initialCashCents: cents('initial_cash_cents').notNull(),
    cashCents: cents('cash_cents').notNull(),
    currency: varchar('currency', { length: 12 }).notNull().default('USD'),
    status: varchar('status', { length: 30 }).notNull().default('active'),
    autoTradeEnabled: boolean('auto_trade_enabled').notNull().default(false),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('paper_portfolios_id_owner_idx').on(table.id, table.userId),
    check('paper_portfolios_initialCashCents_safe', sql`${table.initialCashCents} BETWEEN -9007199254740991 AND 9007199254740991`),
    check('paper_portfolios_cashCents_safe', sql`${table.cashCents} BETWEEN -9007199254740991 AND 9007199254740991`),

    index('paper_portfolios_user_status_idx').on(table.userId, table.status),
    check('paper_portfolios_cash_nonnegative', sql`${table.cashCents} >= 0`),
  ]
);

export const paperPositions = pgTable(
  'paper_positions',
  {
    id: serial('id').primaryKey(),
    portfolioId: integer('portfolio_id')
      .notNull()
      .references(() => paperPortfolios.id),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    instrumentId: integer('instrument_id').references(() => instruments.id),
    ticker: varchar('ticker', { length: 40 }).notNull(),
    quantity: integer('quantity').notNull().default(0),
    avgCostCents: cents('avg_cost_cents').notNull().default(0),
    lastPriceCents: cents('last_price_cents').notNull().default(0),
    realizedPnlCents: cents('realized_pnl_cents').notNull().default(0),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('paper_positions_id_scope_idx').on(table.id, table.portfolioId, table.userId),
    foreignKey({name:'paper_positions_portfolio_owner_fk', columns:[table.portfolioId,table.userId], foreignColumns:[paperPortfolios.id,paperPortfolios.userId]}),
    check('paper_positions_avgCostCents_safe', sql`${table.avgCostCents} BETWEEN -9007199254740991 AND 9007199254740991`),
    check('paper_positions_lastPriceCents_safe', sql`${table.lastPriceCents} BETWEEN -9007199254740991 AND 9007199254740991`),
    check('paper_positions_realizedPnlCents_safe', sql`${table.realizedPnlCents} BETWEEN -9007199254740991 AND 9007199254740991`),

    uniqueIndex('paper_positions_portfolio_ticker_idx').on(table.portfolioId, table.ticker),
    index('paper_positions_user_idx').on(table.userId),
    check('paper_positions_amounts_nonnegative', sql`${table.quantity} >= 0 AND ${table.avgCostCents} >= 0 AND ${table.lastPriceCents} >= 0`),
  ]
);

export const paperTrades = pgTable(
  'paper_trades',
  {
    id: serial('id').primaryKey(),
    portfolioId: integer('portfolio_id')
      .notNull()
      .references(() => paperPortfolios.id),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    positionId: integer('position_id').references(() => paperPositions.id),
    priceSnapshotId: integer('price_snapshot_id').references(() => priceSnapshots.id),
    executionPrice: numeric('execution_price', { precision: 24, scale: 8 }),
    decisionId: integer('decision_id').references(() => paperTradeDecisions.id),
    instrumentId: integer('instrument_id').references(() => instruments.id),
    ticker: varchar('ticker', { length: 40 }).notNull(),
    side: varchar('side', { length: 12 }).notNull(),
    quantity: integer('quantity').notNull(),
    priceCents: cents('price_cents').notNull(),
    grossAmountCents: cents('gross_amount_cents').notNull(),
    feeCents: cents('fee_cents').notNull().default(0),
    realizedPnlCents: cents('realized_pnl_cents').notNull().default(0),
    note: text('note'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    foreignKey({name:'paper_trades_portfolio_owner_fk',columns:[table.portfolioId,table.userId],foreignColumns:[paperPortfolios.id,paperPortfolios.userId]}),
    foreignKey({name:'paper_trades_position_scope_fk',columns:[table.positionId,table.portfolioId,table.userId],foreignColumns:[paperPositions.id,paperPositions.portfolioId,paperPositions.userId]}),
    foreignKey({name:'paper_trades_decision_scope_fk',columns:[table.decisionId,table.portfolioId,table.userId],foreignColumns:[paperTradeDecisions.id,paperTradeDecisions.portfolioId,paperTradeDecisions.userId]}),
    check('paper_trades_priceCents_safe', sql`${table.priceCents} BETWEEN -9007199254740991 AND 9007199254740991`),
    check('paper_trades_grossAmountCents_safe', sql`${table.grossAmountCents} BETWEEN -9007199254740991 AND 9007199254740991`),
    check('paper_trades_feeCents_safe', sql`${table.feeCents} BETWEEN -9007199254740991 AND 9007199254740991`),
    check('paper_trades_realizedPnlCents_safe', sql`${table.realizedPnlCents} BETWEEN -9007199254740991 AND 9007199254740991`),

    index('paper_trades_portfolio_created_idx').on(table.portfolioId, table.createdAt),
    index('paper_trades_user_created_idx').on(table.userId, table.createdAt),
    uniqueIndex('paper_trades_decision_idx').on(table.decisionId),
    check('paper_trades_amounts_valid', sql`${table.quantity} > 0 AND ${table.priceCents} > 0 AND ${table.grossAmountCents}::bigint = ${table.quantity}::bigint * ${table.priceCents}::bigint AND ${table.feeCents} >= 0`),
  ]
);

// The portfolio lock serializes claims; result is written in the trade transaction.
export const paperTradeRequests = pgTable('paper_trade_requests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  portfolioId: integer('portfolio_id').notNull().references(() => paperPortfolios.id),
  key: uuid('key').notNull(),
  request: text('request').notNull(),
  result: jsonb('result').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (table) => [
    foreignKey({name:'paper_requests_portfolio_owner_fk',columns:[table.portfolioId,table.userId],foreignColumns:[paperPortfolios.id,paperPortfolios.userId]}),
  uniqueIndex('paper_trade_requests_scope_key_idx').on(table.userId, table.portfolioId, table.key),
]);

export const paperAnalysisRuns = pgTable(
  'paper_analysis_runs',
  {
    id: serial('id').primaryKey(),
    portfolioId: integer('portfolio_id')
      .notNull()
      .references(() => paperPortfolios.id),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    watchlistItemId: integer('watchlist_item_id').references(() => watchlistItems.id),
    analysisJobId: integer('analysis_job_id')
      .notNull()
      .references(() => analysisJobs.id),
    ticker: varchar('ticker', { length: 40 }).notNull(),
    context: text('context'),
    processingState: varchar('processing_state', { length: 30 }).notNull().default('queued'),
    workerOwner: varchar('worker_owner', { length: 100 }),
    workerLeaseUntil: timestamp('worker_lease_until', { withTimezone: true }),
    modelSubmittedAt: timestamp('model_submitted_at', { withTimezone: true }),
    modelCallId: varchar('model_call_id', { length: 100 }),
    traderModelVersionId: integer('trader_model_version_id').references(() => llmModelConfigVersions.id),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('paper_analysis_runs_id_scope_job_idx').on(table.id,table.portfolioId,table.userId,table.analysisJobId),
    foreignKey({name:'paper_runs_portfolio_owner_fk',columns:[table.portfolioId,table.userId],foreignColumns:[paperPortfolios.id,paperPortfolios.userId]}),
    foreignKey({name:'paper_runs_job_owner_fk',columns:[table.analysisJobId,table.userId],foreignColumns:[analysisJobs.id,analysisJobs.userId]}),
    foreignKey({name:'paper_runs_watchlist_owner_fk',columns:[table.watchlistItemId,table.userId],foreignColumns:[watchlistItems.id,watchlistItems.userId]}),
    uniqueIndex('paper_analysis_runs_job_idx').on(table.analysisJobId),
    index('paper_analysis_runs_portfolio_created_idx').on(table.portfolioId, table.createdAt),
    index('paper_analysis_runs_user_created_idx').on(table.userId, table.createdAt),
    index('paper_runs_processing_lease_idx').on(table.processingState, table.workerLeaseUntil, table.createdAt),
  ]
);

export const paperModelCalls = pgTable('paper_model_calls', {
  id: serial('id').primaryKey(),
  paperRunId: integer('paper_run_id').notNull().references(() => paperAnalysisRuns.id, { onDelete: 'cascade' }),
  callId: varchar('call_id', { length: 100 }).notNull(),
  modelConfigId: integer('model_config_id'),
  modelVersionId: integer('model_version_id').references(() => llmModelConfigVersions.id),
  costCurrency: varchar('cost_currency', { length: 3 }),
  provider: varchar('provider', { length: 80 }).notNull(),
  model: text('model').notNull(),
  status: varchar('status', { length: 30 }).notNull(),
  inputTokens: bigint('input_tokens', { mode: 'number' }),
  outputTokens: bigint('output_tokens', { mode: 'number' }),
  cachedInputTokens: bigint('cached_input_tokens', { mode: 'number' }),
  rawUsage: text('raw_usage'),
  pricingSnapshot: text('pricing_snapshot'),
  estimatedCost: numeric('estimated_cost', { precision: 24, scale: 12 }),
  costComplete: boolean('cost_complete').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp('ended_at', { withTimezone: true }),
}, (table) => [uniqueIndex('paper_model_calls_run_call_idx').on(table.paperRunId, table.callId),
  foreignKey({name:'paper_calls_version_config_fk',columns:[table.modelVersionId,table.modelConfigId],foreignColumns:[llmModelConfigVersions.id,llmModelConfigVersions.configId]})]);

export const paperTradeDecisions = pgTable(
  'paper_trade_decisions',
  {
    id: serial('id').primaryKey(),
    portfolioId: integer('portfolio_id')
      .notNull()
      .references(() => paperPortfolios.id),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    paperAnalysisRunId: integer('paper_analysis_run_id')
      .notNull()
      .references(() => paperAnalysisRuns.id),
    analysisJobId: integer('analysis_job_id')
      .notNull()
      .references(() => analysisJobs.id),
    ticker: varchar('ticker', { length: 40 }).notNull(),
    action: varchar('action', { length: 12 }).notNull(),
    confidenceBps: integer('confidence_bps').notNull().default(0),
    targetWeightBps: integer('target_weight_bps').notNull().default(0),
    quantity: integer('quantity').notNull().default(0),
    priceCents: cents('price_cents').notNull().default(0),
    reason: text('reason'),
    riskNotes: text('risk_notes'),
    rawResponse: text('raw_response'),
    status: varchar('status', { length: 30 }).notNull().default('proposed'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    executedAt: timestamp('executed_at'),
  },
  (table) => [
    uniqueIndex('paper_decisions_id_scope_idx').on(table.id,table.portfolioId,table.userId),
    foreignKey({name:'paper_decisions_portfolio_owner_fk',columns:[table.portfolioId,table.userId],foreignColumns:[paperPortfolios.id,paperPortfolios.userId]}),
    foreignKey({name:'paper_decisions_run_scope_job_fk',columns:[table.paperAnalysisRunId,table.portfolioId,table.userId,table.analysisJobId],foreignColumns:[paperAnalysisRuns.id,paperAnalysisRuns.portfolioId,paperAnalysisRuns.userId,paperAnalysisRuns.analysisJobId]}),
    check('paper_trade_decisions_priceCents_safe', sql`${table.priceCents} BETWEEN -9007199254740991 AND 9007199254740991`),

    uniqueIndex('paper_trade_decisions_analysis_run_idx').on(table.paperAnalysisRunId),
    index('paper_trade_decisions_portfolio_created_idx').on(table.portfolioId, table.createdAt),
    index('paper_trade_decisions_user_created_idx').on(table.userId, table.createdAt),
    index('paper_trade_decisions_status_idx').on(table.status),
  ]
);

export type WatchlistItem = typeof watchlistItems.$inferSelect;
export type NewWatchlistItem = typeof watchlistItems.$inferInsert;
export type PaperPortfolio = typeof paperPortfolios.$inferSelect;
export type NewPaperPortfolio = typeof paperPortfolios.$inferInsert;
export type PaperPosition = typeof paperPositions.$inferSelect;
export type NewPaperPosition = typeof paperPositions.$inferInsert;
export type PaperTrade = typeof paperTrades.$inferSelect;
export type NewPaperTrade = typeof paperTrades.$inferInsert;
export type PaperAnalysisRun = typeof paperAnalysisRuns.$inferSelect;
export type NewPaperAnalysisRun = typeof paperAnalysisRuns.$inferInsert;
export type PaperTradeDecision = typeof paperTradeDecisions.$inferSelect;
export type NewPaperTradeDecision = typeof paperTradeDecisions.$inferInsert;

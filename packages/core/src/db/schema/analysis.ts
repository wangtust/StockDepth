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
  type AnyPgColumn,
  foreignKey,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { users } from './users-billing';
import { instruments } from './market';

export const analysisJobs = pgTable(
  'analysis_jobs',
  {
    id: serial('id').primaryKey(),
    runId: varchar('run_id', { length: 120 }).notNull().unique(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    instrumentId: integer('instrument_id').references(() => instruments.id),
    ticker: varchar('ticker', { length: 40 }).notNull(),
    tradeDate: varchar('trade_date', { length: 20 }).notNull(),
    realtimeData: boolean('realtime_data').notNull().default(false),
    language: varchar('language', { length: 40 }).notNull().default('English'),
    depth: integer('depth').notNull().default(1),
    analysts: text('analysts').notNull(),
    quickModelVersionId: integer('quick_model_version_id').references(() => llmModelConfigVersions.id),
    deepModelVersionId: integer('deep_model_version_id').references(() => llmModelConfigVersions.id),
    configurationState: text('configuration_state').notNull().default('legacy_unknown'),
    chargedCredits: integer('charged_credits'),
    inputTokens: bigint('input_tokens', { mode: 'number' }).notNull().default(0),
    outputTokens: bigint('output_tokens', { mode: 'number' }).notNull().default(0),
    totalTokens: bigint('total_tokens', { mode: 'number' }).notNull().default(0),
    tokenUsageComplete: boolean('token_usage_complete').notNull().default(false),
    status: varchar('status', { length: 30 }).notNull().default('queued'),
    externalStatus: varchar('external_status', { length: 30 }),
    externalPid: integer('external_pid'),
    workerOwner: varchar('worker_owner', { length: 100 }),
    workerLeaseUntil: timestamp('worker_lease_until', { withTimezone: true }),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at'),
    completedAt: timestamp('completed_at'),
    visibility: text('visibility').notNull().default('private'),
    publicId: uuid('public_id').notNull().defaultRandom().unique(),
    publishedAt: timestamp('published_at', {withTimezone:true}),
    hiddenAt: timestamp('hidden_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    check('analysis_jobs_visibility_valid', sql`${table.visibility} in ('private','public')`),
    index('analysis_jobs_public_page_idx').on(table.publishedAt, table.publicId).where(sql`${table.visibility} = 'public' and ${table.status} = 'complete' and ${table.hiddenAt} is null`),
    uniqueIndex('analysis_jobs_id_owner_idx').on(table.id,table.userId),
    check('analysis_jobs_configuration_state', sql`(${table.configurationState} = 'legacy_unknown' AND ${table.quickModelVersionId} IS NULL AND ${table.deepModelVersionId} IS NULL) OR (${table.configurationState} = 'versioned' AND ${table.quickModelVersionId} IS NOT NULL AND ${table.deepModelVersionId} IS NOT NULL)`),
    check('analysis_jobs_charged_credits_nonnegative', sql`${table.chargedCredits} IS NULL OR ${table.chargedCredits} >= 0`),
    index('analysis_jobs_failed_retry_idx').on(sql`coalesce(${table.completedAt}, ${table.updatedAt})`).where(sql`${table.status} = 'failed' and ${table.hiddenAt} is null`),
    index('analysis_jobs_status_created_at_idx').on(table.status, table.createdAt),
    index('analysis_jobs_worker_lease_idx').on(table.status, table.workerLeaseUntil, table.createdAt),
    index('analysis_jobs_user_created_at_idx').on(table.userId, table.createdAt),
    check('analysis_jobs_trade_date_valid', sql`CASE WHEN ${table.tradeDate} ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN (${table.tradeDate}::date IS NOT NULL) ELSE false END`),
    index('analysis_jobs_user_instrument_date_idx').on(table.userId, table.instrumentId, table.tradeDate).where(sql`hidden_at is null`),
    index('analysis_jobs_user_visible_id_idx').on(table.userId, table.id).where(sql`hidden_at is null`),
  ]
);

// Historical evidence for jobs without reliable model version lineage only.
export const analysisJobLegacyConfigs = pgTable('analysis_job_legacy_configs', {
  jobId: integer('job_id').primaryKey().references(() => analysisJobs.id, { onDelete: 'cascade' }),
  evidence: jsonb('evidence').$type<Record<string, unknown>>().notNull(),
}, t => [check('job_legacy_evidence_object', sql`jsonb_typeof(${t.evidence}) = 'object'`)]);

export const analysisWorkerSettings = pgTable('analysis_worker_settings', {
  key: varchar('key', { length: 50 }).primaryKey(),
  systemConcurrency: integer('system_concurrency').notNull().default(200),
  userConcurrency: integer('user_concurrency').notNull().default(5),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const llmModelConfigs = pgTable('llm_model_configs', {
  id: serial('id').primaryKey(),
  currentVersionId: integer('current_version_id'),
  name: varchar('name', { length: 120 }).notNull(),
  quickEnabled: boolean('quick_enabled').notNull().default(true),
  deepEnabled: boolean('deep_enabled').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  unavailableReason: varchar('unavailable_reason', { length: 40 }),
  unavailableAt: timestamp('unavailable_at', { withTimezone: true }),
  availabilityCheckedAt: timestamp('availability_checked_at', { withTimezone: true }),
  retiredAt: timestamp('retired_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, t => [foreignKey({ name: 'model_configs_current_version_owner_fk', columns: [t.currentVersionId,t.id], foreignColumns: [llmModelConfigVersions.id,llmModelConfigVersions.configId] })]);

export const llmModelConfigVersions = pgTable('llm_model_config_versions', {
  id: serial('id').primaryKey(),
  configId: integer('config_id').notNull().references((): AnyPgColumn => llmModelConfigs.id),
  version: integer('version').notNull(),
  provider: varchar('provider', { length: 80 }).notNull(),
  baseUrl: text('base_url').notNull(),
  modelName: varchar('model_name', { length: 160 }).notNull(),
  modelOptions: jsonb('model_options').$type<Record<string, string | number | boolean>>().notNull().default(sql`'{}'::jsonb`),
  encryptedApiKey: text('encrypted_api_key'),
  inputPrice: numeric('input_price', { precision: 15, scale: 6 }),
  cachePrice: numeric('cache_price', { precision: 15, scale: 6 }),
  outputPrice: numeric('output_price', { precision: 15, scale: 6 }),
  priceCurrency: varchar('price_currency', { length: 3 }).notNull().default('CNY'),
  priceUnitTokens: integer('price_unit_tokens').notNull().default(1000000),
  provenance: text('provenance').notNull().default('configured'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('model_versions_config_version_unique').on(t.configId,t.version),
  uniqueIndex('model_versions_id_config_unique').on(t.id,t.configId),
  check('model_versions_values_valid', sql`${t.version} > 0 AND ${t.priceUnitTokens} > 0 AND (${t.inputPrice} IS NULL OR ${t.inputPrice} >= 0) AND (${t.cachePrice} IS NULL OR ${t.cachePrice} >= 0) AND (${t.outputPrice} IS NULL OR ${t.outputPrice} >= 0) AND jsonb_typeof(${t.modelOptions}) = 'object' AND ${t.provenance} IN ('configured','historical_snapshot') AND ${t.encryptedApiKey} LIKE 'sdkey:%'`),
]);

export const analysisReports = pgTable('analysis_reports', {
  id: serial('id').primaryKey(),
  jobId: integer('job_id')
    .notNull()
    .references(() => analysisJobs.id),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id),
  reportKey: varchar('report_key', { length: 80 }).notNull(),
  title: varchar('title', { length: 160 }).notNull(),
  relativePath: text('relative_path'),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, (table) => [index('analysis_reports_job_user_idx').on(table.jobId, table.userId),
  uniqueIndex('analysis_reports_job_key_idx').on(table.jobId,table.reportKey),
  foreignKey({name:'analysis_reports_job_owner_fk',columns:[table.jobId,table.userId],foreignColumns:[analysisJobs.id,analysisJobs.userId]})]);

export const analysisPricing = pgTable('analysis_pricing', {
  depth: integer('depth').primaryKey(),
  label: varchar('label', { length: 40 }).notNull(),
  creditCost: integer('credit_cost').notNull(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const analysisModelCalls = pgTable('analysis_model_calls', {
  id: serial('id').primaryKey(),
  jobId: integer('job_id').notNull().references(() => analysisJobs.id, { onDelete: 'cascade' }),
  callId: varchar('call_id', { length: 100 }).notNull(),
  agent: varchar('agent', { length: 160 }).notNull(),
  model: text('model').notNull(),
  role: varchar('role', { length: 20 }).notNull().default('legacy'),
  modelConfigId: integer('model_config_id'),
  modelVersionId: integer('model_version_id').references(() => llmModelConfigVersions.id),
  costCurrency: varchar('cost_currency', { length: 3 }),
  provider: varchar('provider', { length: 80 }),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  endedAt: timestamp('ended_at', { withTimezone: true }),
  status: varchar('status', { length: 30 }).notNull(),
  inputTokens: bigint('input_tokens', { mode: 'number' }),
  outputTokens: bigint('output_tokens', { mode: 'number' }),
  totalTokens: bigint('total_tokens', { mode: 'number' }),
  usageAvailable: boolean('usage_available').notNull().default(false),
  cachedInputTokens: bigint('cached_input_tokens', { mode: 'number' }),
  rawUsage: text('raw_usage'),
  pricingSnapshot: text('pricing_snapshot'),
  estimatedCost: numeric('estimated_cost', { precision: 24, scale: 12 }),
  costComplete: boolean('cost_complete').notNull().default(false),
  isRetry: boolean('is_retry').notNull().default(false),
  requestKind: varchar('request_kind', { length: 30 }).notNull().default('standard'),
}, (table) => [uniqueIndex('analysis_model_calls_job_call_idx').on(table.jobId, table.callId),
  foreignKey({name:'analysis_calls_version_config_fk',columns:[table.modelVersionId,table.modelConfigId],foreignColumns:[llmModelConfigVersions.id,llmModelConfigVersions.configId]})]);

export const analysisDecisions = pgTable('analysis_decisions', {
  id: serial('id').primaryKey(),
  jobId: integer('job_id').notNull().unique().references(() => analysisJobs.id, { onDelete: 'cascade' }),
  action: varchar('action', { length: 8 }),
  summary: text('summary'),
  extractionStatus: varchar('extraction_status', { length: 20 }).notNull(),
  extractionVersion: integer('extraction_version').notNull().default(1),
  extractedAt: timestamp('extracted_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [check('analysis_decisions_action_valid', sql`${t.action} in ('buy','sell','hold')`),
  check('analysis_decisions_status_valid', sql`${t.extractionStatus} in ('pending','succeeded','unrecognized','failed')`)]);

export const analysisJobResumptions = pgTable('analysis_job_resumptions', {
  id: serial('id').primaryKey(),
  jobId: integer('job_id').notNull(),
  userId: integer('user_id').notNull().references(() => users.id),
  // Pre-normalization evidence only; new versioned entries use the four foreign keys.
  legacyEvidence: jsonb('legacy_evidence').$type<Record<string, unknown>>(),
  previousQuickVersionId: integer('previous_quick_version_id').references(() => llmModelConfigVersions.id),
  previousDeepVersionId: integer('previous_deep_version_id').references(() => llmModelConfigVersions.id),
  nextQuickVersionId: integer('next_quick_version_id').references(() => llmModelConfigVersions.id),
  nextDeepVersionId: integer('next_deep_version_id').references(() => llmModelConfigVersions.id),
  configurationState: text('configuration_state').notNull().default('legacy_unknown'),
  initiator: text('initiator').notNull().default('legacy_unknown'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [foreignKey({name:'analysis_resumptions_job_owner_fk',columns:[t.jobId,t.userId],foreignColumns:[analysisJobs.id,analysisJobs.userId]}),
  check('analysis_resumptions_legacy_evidence_object', sql`${t.legacyEvidence} IS NULL OR jsonb_typeof(${t.legacyEvidence}) = 'object'`),
  check('analysis_resumptions_initiator_valid', sql`${t.initiator} IN ('user','automatic','admin','legacy_unknown')`),
  check('analysis_resumptions_state_valid', sql`(${t.configurationState} = 'legacy_unknown' AND ${t.nextQuickVersionId} IS NULL AND ${t.nextDeepVersionId} IS NULL) OR (${t.configurationState} = 'versioned' AND ${t.nextQuickVersionId} IS NOT NULL AND ${t.nextDeepVersionId} IS NOT NULL)`),
  index('analysis_resumptions_job_created_idx').on(t.jobId,t.createdAt)]);

// Persistent clock shared by analysis workers; advanced with the retry transaction.
export const analysisRetrySchedule = pgTable('analysis_retry_schedule', {
  key: text('key').primaryKey(),
  nextRunAt: timestamp('next_run_at', {withTimezone:true}).notNull(),
});

export type AnalysisJob = typeof analysisJobs.$inferSelect;
export type NewAnalysisJob = typeof analysisJobs.$inferInsert;
export type LlmModelConfig = typeof llmModelConfigs.$inferSelect & Pick<typeof llmModelConfigVersions.$inferSelect, 'provider' | 'baseUrl' | 'modelName' | 'modelOptions' | 'inputPrice' | 'cachePrice' | 'outputPrice'> & { apiKey: string; modelVersionId: number };
export type NewLlmModelConfig = typeof llmModelConfigs.$inferInsert;
export type AnalysisReport = typeof analysisReports.$inferSelect;
export type NewAnalysisReport = typeof analysisReports.$inferInsert;
export type AnalysisPricing = typeof analysisPricing.$inferSelect;
export type NewAnalysisPricing = typeof analysisPricing.$inferInsert;

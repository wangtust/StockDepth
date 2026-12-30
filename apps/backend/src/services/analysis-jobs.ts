import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { db } from '@core/db/drizzle';
import { analysisJobs, analysisReports, llmModelConfigs } from '@core/db/schema';
import { lockBillingAccounts, mutateCredits } from '@core/server/credits-ledger';
import { ModelSelectionError, pinModelVersions } from '@core/analysis/model-versions';
import { publicAnalysisJob } from '@core/analysis/public-job';
import { ensureInstrument } from '@core/market/catalogue';
import { getJobsPage } from '@core/analysis/jobs-page';
import { getDepthCreditCostFromDb } from '@core/analysis/pricing-server';
import { normalizeTicker } from '@core/market/tickers';
import { resumptionHistory } from '@core/analysis/resumption-history';
import { jobModelFields } from '@core/analysis/job-models';
import { setJobVisibility } from '@core/analysis/shared-jobs';
import { resumeAnalysisJob, type ReplacementModels } from '@core/analysis/resume-job';
import { todayInTradeZone } from '../dates';

/**
 * Analysis-job business logic and data access (CONTRACTS §6). Routes decode
 * HTTP and map results; the frozen wire (400/402/404/409 shapes, the create
 * transaction, the json_agg detail query) lives here.
 */

export interface CreateJobInput {
  ticker: string;
  tradeDate?: string;
  realtimeData: boolean;
  language: string;
  depth: number;
  analysts: string[];
  modelConfigId?: number;
  quickModelConfigId?: number;
  deepModelConfigId?: number;
}

export type CreateJobResult =
  | { status: 'created'; job: ReturnType<typeof publicAnalysisJob> }
  | { status: 'failed'; httpStatus: number; message: string };

/** Enqueue an analysis job: resolve models, charge credits, pin versions — atomically. */
export async function createAnalysisJob(userId: number, input: CreateJobInput): Promise<CreateJobResult> {
  const ticker = normalizeTicker(input.ticker);
  const tradeDate = input.tradeDate || todayInTradeZone();
  const creditCost = await getDepthCreditCostFromDb(input.depth);
  const quickId = input.quickModelConfigId ?? input.modelConfigId;
  const deepId = input.deepModelConfigId ?? input.modelConfigId;
  if (!quickId || !deepId) {
    return { status: 'failed', httpStatus: 400, message: 'Select both Quick and Deep models.' };
  }

  const [quickConfig] = await db.select().from(llmModelConfigs)
    .where(and(eq(llmModelConfigs.id, quickId), eq(llmModelConfigs.isActive, true), isNull(llmModelConfigs.retiredAt), isNull(llmModelConfigs.unavailableReason), eq(llmModelConfigs.quickEnabled, true))).limit(1);
  const [deepConfig] = await db.select().from(llmModelConfigs)
    .where(and(eq(llmModelConfigs.id, deepId), eq(llmModelConfigs.isActive, true), isNull(llmModelConfigs.retiredAt), isNull(llmModelConfigs.unavailableReason), eq(llmModelConfigs.deepEnabled, true))).limit(1);

  if (!quickConfig || !deepConfig) {
    return { status: 'failed', httpStatus: 400, message: 'The selected model is unavailable. Select another active model.' };
  }

  let job: { id: number; creditCost: number; remainingCredits: number } | null;
  try {
    job = await db.transaction(async (tx) => {
      const [account] = await lockBillingAccounts(tx, [userId]);
      if (!account || account.analysisCredits < creditCost) return null;
      const pinned = await pinModelVersions(tx, quickConfig, deepConfig);

      const instrument = await ensureInstrument(ticker, tx);
      const [createdJob] = await tx
        .insert(analysisJobs)
        .values({
          runId: `saas-job-${randomUUID()}`,
          userId,
          ticker,
          instrumentId: instrument.id,
          tradeDate,
          realtimeData: input.realtimeData,
          language: input.language,
          depth: input.depth,
          analysts: JSON.stringify(input.analysts),
          ...pinned,
          chargedCredits: creditCost,
          status: 'queued'
        })
        .returning();

      const charged = await mutateCredits(tx, {
        userId,
        jobId: createdJob.id,
        amount: -creditCost,
        reason: 'analysis_job_created',
        operationKey: `analysis-charge:${createdJob.id}`
      });

      return { ...createdJob, creditCost, remainingCredits: charged.balance };
    });
  } catch (error) {
    if (error instanceof ModelSelectionError) {
      return { status: 'failed', httpStatus: 400, message: error.message };
    }
    throw error;
  }

  if (!job) {
    return { status: 'failed', httpStatus: 402, message: `Not enough analysis credits. This depth costs ${creditCost} credits.` };
  }
  return { status: 'created', job: publicAnalysisJob(job) };
}

/** Cursor-paginated job list for a user (core query). */
export function listJobs(userId: number, before?: number) {
  return getJobsPage(userId, before);
}

/** Full job detail row (job fields + aggregated reports/calls + resumption history), or null. */
export async function findJobDetail(userId: number, jobId: number) {
  const [job] = await db
    .select({
      id: analysisJobs.id, ticker: analysisJobs.ticker, status: analysisJobs.status,
      quickModelConfigId: jobModelFields.quickModelConfigId, deepModelConfigId: jobModelFields.deepModelConfigId,
      quickModelVersionId: analysisJobs.quickModelVersionId, deepModelVersionId: analysisJobs.deepModelVersionId,
      configurationState: analysisJobs.configurationState, chargedCredits: analysisJobs.chargedCredits,
      externalStatus: analysisJobs.externalStatus, errorMessage: analysisJobs.errorMessage,
      visibility: analysisJobs.visibility, publicId: analysisJobs.publicId,
      hiddenAt: analysisJobs.hiddenAt,
      startedAt: analysisJobs.startedAt, completedAt: analysisJobs.completedAt,
      updatedAt: analysisJobs.updatedAt, inputTokens: analysisJobs.inputTokens,
      outputTokens: analysisJobs.outputTokens, totalTokens: analysisJobs.totalTokens,
      tokenUsageComplete: analysisJobs.tokenUsageComplete,
      reports: sql`coalesce((select json_agg(json_build_object('id', r.id, 'reportKey', r.report_key,
        'title', r.title, 'updatedAt', r.updated_at at time zone 'UTC') order by r.id)
        from analysis_reports r where r.job_id = analysis_jobs.id and r.user_id = ${userId}), '[]'::json)`,
      resumptions: resumptionHistory(userId),
      calls: sql`coalesce((select json_agg(json_build_object('callId', c.call_id, 'agent', c.agent,
        'model', c.model, 'role', c.role, 'provider', c.provider, 'modelConfigId', c.model_config_id,
        'modelVersionId', c.model_version_id, 'costCurrency', c.cost_currency,
        'status', c.status, 'startedAt', c.started_at,
        'endedAt', c.ended_at, 'inputTokens', c.input_tokens,
        'outputTokens', c.output_tokens, 'totalTokens', c.total_tokens, 'cachedInputTokens', c.cached_input_tokens,
        'usageAvailable', c.usage_available, 'isRetry', c.is_retry, 'requestKind', c.request_kind)
        order by c.started_at) from analysis_model_calls c where c.job_id = analysis_jobs.id), '[]'::json)`
    })
    .from(analysisJobs)
    .where(and(eq(analysisJobs.id, jobId), eq(analysisJobs.userId, userId), isNull(analysisJobs.hiddenAt)))
    .limit(1);
  return job ?? null;
}

/** A single report owned by the user for a job, or null. */
export async function findJobReport(userId: number, jobId: number, reportKey: string) {
  const [report] = await db.select({
    id: analysisReports.id, reportKey: analysisReports.reportKey,
    title: analysisReports.title, content: analysisReports.content
  }).from(analysisReports).innerJoin(analysisJobs, eq(analysisJobs.id, analysisReports.jobId))
    .where(and(eq(analysisJobs.id, jobId), eq(analysisJobs.userId, userId),
      isNull(analysisJobs.hiddenAt), eq(analysisReports.userId, userId),
      eq(analysisReports.reportKey, reportKey))).limit(1);
  return report ?? null;
}

/** Soft-delete (hide) an owned job; true when a row was updated. */
export async function deleteJob(userId: number, jobId: number): Promise<boolean> {
  const [job] = await db.update(analysisJobs)
    .set({ hiddenAt: sql`coalesce(${analysisJobs.hiddenAt}, now())`, visibility: 'private', publishedAt: null })
    .where(and(eq(analysisJobs.id, jobId), eq(analysisJobs.userId, userId)))
    .returning({ id: analysisJobs.id });
  return Boolean(job);
}

/** Restore (unhide) an owned job; true when a row was updated. */
export async function restoreJob(userId: number, jobId: number): Promise<boolean> {
  const [job] = await db.update(analysisJobs).set({ hiddenAt: null })
    .where(and(eq(analysisJobs.id, jobId), eq(analysisJobs.userId, userId)))
    .returning({ id: analysisJobs.id });
  return Boolean(job);
}

/** Recently hidden (deleted) jobs for a user. */
export async function listDeletedJobs(userId: number) {
  return db.select({
    id: analysisJobs.id,
    ticker: analysisJobs.ticker,
    tradeDate: analysisJobs.tradeDate,
    status: analysisJobs.status,
    hiddenAt: analysisJobs.hiddenAt
  }).from(analysisJobs)
    .where(and(eq(analysisJobs.userId, userId), isNotNull(analysisJobs.hiddenAt)))
    .orderBy(desc(analysisJobs.hiddenAt))
    .limit(50);
}

/** Toggle public/private visibility (core transaction). */
export function setVisibility(userId: number, jobId: number, visibility: 'public' | 'private') {
  return setJobVisibility(userId, jobId, visibility);
}

/** Continue/resume a job with optional replacement models (core). */
export function retryJob(userId: number, jobId: number, replacement?: ReplacementModels) {
  return resumeAnalysisJob(userId, jobId, replacement);
}
import { eq, sql } from 'drizzle-orm';
import { db } from '@stockdepth/core/db/drizzle';
import { analysisJobs, analysisReports, analysisDecisions, analysisModelCalls } from '@stockdepth/core/db/schema';
import { extractDecision } from '@stockdepth/core/analysis/reports/decision-extraction';
import { recordQuotaFailures } from '@stockdepth/core/analysis/models/model-availability';
import { assertAnalysisOwner, ownedAnalysis } from './analysis-ownership';
import { reportValues, reportMatches, type Report, type Run } from './analysis-polling';

export type ClaimedJob = typeof analysisJobs.$inferSelect;
type ModelCall = {
  call_id: string; agent: string; model: string;
  failure_reason?: string | null;
  role?: string; model_config_id?: number | null; model_version_id?: number | null; provider?: string | null;
  started_at: string; ended_at: string | null; status: string;
  input_tokens: number | null; output_tokens: number | null; total_tokens: number | null;
  cached_input_tokens?: number | null; raw_usage?: object | null;
  pricing_snapshot?: object | null; estimated_cost?: string | null; cost_complete?: boolean;
  usage_available: boolean; is_retry: boolean; request_kind: string;
};

export type StockDepthRun = Run<{ calls: ModelCall[]; history_complete: boolean }>;

export async function saveReports(job: ClaimedJob, reports: Report[]) {
  await db.transaction(async (tx) => {
    await assertAnalysisOwner(tx, job);
    const decision = reports.find(report => report.key === 'decision');
    if (decision) {
      const values = { ...extractDecision(decision.content), updatedAt: new Date(), extractedAt: new Date() };
      await tx.insert(analysisDecisions).values({ jobId: job.id, ...values }).onConflictDoUpdate({ target: analysisDecisions.jobId, set: values });
    } else {
      await tx.delete(analysisDecisions).where(eq(analysisDecisions.jobId, job.id));
    }
    const existing = await tx.select().from(analysisReports).where(eq(analysisReports.jobId, job.id));
    const remaining = new Map(reports.map(report => [report.key, report]));
    for (const row of existing) {
      const report = remaining.get(row.reportKey);
      if (!report) {
        await tx.delete(analysisReports).where(eq(analysisReports.id, row.id));
        continue;
      }
      remaining.delete(row.reportKey);
      if (!reportMatches(row, report)) {
        await tx.update(analysisReports).set({ ...reportValues(report), updatedAt: new Date() })
          .where(eq(analysisReports.id, row.id));
      }
    }
    if (remaining.size) await tx.insert(analysisReports).values([...remaining.values()].map(report => ({
      jobId: job.id, userId: job.userId, ...reportValues(report)
    })));
  });
}

export async function syncUsage(job: ClaimedJob, run: StockDepthRun, previousCalls: Map<string, string>) {
  if (!run.usage) return;
  await db.transaction(async (tx) => {
    await assertAnalysisOwner(tx, job);
    for (const call of run.usage!.calls) {
      if (previousCalls.get(call.call_id) === JSON.stringify(call)) continue;
      const values = {
        jobId: job.id, callId: call.call_id, agent: call.agent, model: call.model,
        modelVersionId: call.model_version_id ?? null,
        costCurrency: (call.pricing_snapshot as {currency?:string}|null)?.currency ?? null,
        role: call.role || 'legacy', modelConfigId: call.model_config_id ?? null, provider: call.provider ?? null,
        startedAt: new Date(call.started_at), endedAt: call.ended_at ? new Date(call.ended_at) : null,
        status: call.status, inputTokens: call.input_tokens, outputTokens: call.output_tokens,
        totalTokens: call.total_tokens, usageAvailable: call.usage_available,
        isRetry: call.is_retry, requestKind: call.request_kind,
        cachedInputTokens: call.cached_input_tokens ?? null,
        rawUsage: call.raw_usage ? JSON.stringify(call.raw_usage) : null,
        pricingSnapshot: call.pricing_snapshot ? JSON.stringify(call.pricing_snapshot) : null,
        estimatedCost: call.estimated_cost ?? null, costComplete: call.cost_complete ?? false,
      };
      await tx.insert(analysisModelCalls).values(values).onConflictDoUpdate({
        target: [analysisModelCalls.jobId, analysisModelCalls.callId], set: {...values,
          modelVersionId:sql`coalesce(${analysisModelCalls.modelVersionId}, ${values.modelVersionId})`},
        // Terminal usage is a billing fact. Late/replayed runner payloads must not rewrite it.
        setWhere: eq(analysisModelCalls.status, 'running'),
      });
    }
    const [totals] = await tx.select({
      input: sql<number>`coalesce(sum(${analysisModelCalls.inputTokens}), 0)::bigint`,
      output: sql<number>`coalesce(sum(${analysisModelCalls.outputTokens}), 0)::bigint`,
      total: sql<number>`coalesce(sum(${analysisModelCalls.totalTokens}), 0)::bigint`,
      complete: sql<boolean>`coalesce(bool_and(${analysisModelCalls.usageAvailable}), false)`,
    }).from(analysisModelCalls).where(eq(analysisModelCalls.jobId, job.id));
    await tx.update(analysisJobs).set({
      inputTokens: Number(totals.input), outputTokens: Number(totals.output), totalTokens: Number(totals.total),
      tokenUsageComplete: totals.complete && run.usage!.history_complete,
    }).where(ownedAnalysis(job));
  });
  await recordQuotaFailures(job,run.usage.calls,run.status==='failed'?run.runner_log:undefined);
  for (const call of run.usage.calls) previousCalls.set(call.call_id, JSON.stringify(call));
}

import 'server-only';
import { jobModelFields } from '@stockdepth/core/analysis/jobs/job-models';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@stockdepth/core/db/drizzle';
import { analysisJobs, analysisReports, analysisModelCalls, paperAnalysisRuns, paperModelCalls, users } from '@stockdepth/core/db/schema';

export async function getAdminJob(jobId: number) {
  const [job] = await db
    .select({
      id: analysisJobs.id,
      runId: analysisJobs.runId,
      ticker: analysisJobs.ticker,
      tradeDate: analysisJobs.tradeDate,
      language: analysisJobs.language,
      depth: analysisJobs.depth,
      analysts: analysisJobs.analysts,
      provider: jobModelFields.provider,
      quickModel: jobModelFields.quickModel,
      deepModel: jobModelFields.deepModel,
      status: analysisJobs.status,
      hiddenAt: analysisJobs.hiddenAt,
      externalStatus: analysisJobs.externalStatus,
      externalPid: analysisJobs.externalPid,
      errorMessage: analysisJobs.errorMessage,
      createdAt: analysisJobs.createdAt,
      inputTokens: analysisJobs.inputTokens,
      outputTokens: analysisJobs.outputTokens,
      totalTokens: analysisJobs.totalTokens,
      tokenUsageComplete: analysisJobs.tokenUsageComplete,
      startedAt: analysisJobs.startedAt,
      completedAt: analysisJobs.completedAt,
      updatedAt: analysisJobs.updatedAt,
      userId: users.id,
      userEmail: users.email
    })
    .from(analysisJobs)
    .leftJoin(users, eq(analysisJobs.userId, users.id))
    .where(eq(analysisJobs.id, jobId))
    .limit(1);

  if (!job) {
    return null;
  }

  const [[cost], [paperCost], reports] = await Promise.all([
    db.select({
      count: sql<number>`count(*)::int`, knownCount: sql<number>`count(${analysisModelCalls.estimatedCost})::int`,
      total: sql<string>`coalesce(sum(${analysisModelCalls.estimatedCost}), 0)::text`,
      complete: sql<boolean>`coalesce(bool_and(${analysisModelCalls.costComplete}), false)`
    }).from(analysisModelCalls).where(eq(analysisModelCalls.jobId, jobId)),
    db.select({
      count: sql<number>`count(*)::int`, knownCount: sql<number>`count(${paperModelCalls.estimatedCost})::int`,
      total: sql<string>`coalesce(sum(${paperModelCalls.estimatedCost}), 0)::text`,
      complete: sql<boolean>`coalesce(bool_and(${paperModelCalls.costComplete}), false)`
    }).from(paperModelCalls).innerJoin(paperAnalysisRuns, eq(paperAnalysisRuns.id, paperModelCalls.paperRunId))
      .where(eq(paperAnalysisRuns.analysisJobId, jobId)),

    db
      .select({
        id: analysisReports.id,
        reportKey: analysisReports.reportKey,
        title: analysisReports.title,
        relativePath: analysisReports.relativePath,
        content: sql<string>`''`,
        updatedAt: analysisReports.updatedAt
      })
      .from(analysisReports)
      .where(and(eq(analysisReports.jobId, jobId), eq(analysisReports.userId, job.userId!)))
      .orderBy(analysisReports.id)
  ]);

  return { job, cost, paperCost, reports };
}

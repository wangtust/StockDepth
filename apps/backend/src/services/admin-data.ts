import net from 'node:net';
import { and, desc, eq, ilike, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from '@core/db/drizzle';
import {
  adminAuditLogs,
  analysisJobs,
  analysisModelCalls,
  analysisReports,
  billingAccounts,
  paperAnalysisRuns,
  paperModelCalls,
  users
} from '@core/db/schema';
import { jobModelFields } from '@core/analysis/job-models';
import { getModelConfigsForAdmin, maskApiKey } from '@core/server/model-configs-server';
import { getAnalysisPricingRows } from '@core/analysis/pricing-server';
import { managedWorkerStatus } from '@core/server/service-health';

/**
 * Admin read-model queries (CONTRACTS §6). All SQL for the admin dashboard
 * lives here; routes only guard, parse, and shape responses. Queries are
 * moved verbatim from the former routes/admin-data.ts.
 */

export async function getOverview() {
  const [userCount, activeUserCount, accountCount, jobStatusRows, creditRows, recentFailures, recentAuditLogs] =
    await Promise.all([
      (async () => {
        const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(users);
        return row?.count ?? 0;
      })(),
      db.select({ count: sql<number>`count(*)::int` }).from(users).where(eq(users.status, 'active')),
      // Additive (W1-approved): billing-account count alongside user counts.
      (async () => {
        const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(billingAccounts);
        return row?.count ?? 0;
      })(),
      db.select({ status: analysisJobs.status, count: sql<number>`count(*)::int` })
        .from(analysisJobs).groupBy(analysisJobs.status).orderBy(analysisJobs.status),
      db.select({ totalCredits: sql<number>`coalesce(sum(${billingAccounts.analysisCredits}), 0)::int` }).from(billingAccounts),
      db.select({
        id: analysisJobs.id,
        ticker: analysisJobs.ticker,
        status: analysisJobs.status,
        errorMessage: analysisJobs.errorMessage,
        completedAt: analysisJobs.completedAt,
        userEmail: users.email
      })
        .from(analysisJobs)
        .leftJoin(users, eq(analysisJobs.userId, users.id))
        .where(eq(analysisJobs.status, 'failed'))
        .orderBy(desc(analysisJobs.completedAt))
        .limit(5),
      db.select({
        id: adminAuditLogs.id,
        action: adminAuditLogs.action,
        targetType: adminAuditLogs.targetType,
        targetId: adminAuditLogs.targetId,
        createdAt: adminAuditLogs.createdAt,
        adminEmail: users.email
      })
        .from(adminAuditLogs)
        .leftJoin(users, eq(adminAuditLogs.adminUserId, users.id))
        .orderBy(desc(adminAuditLogs.createdAt))
        .limit(8)
    ]);

  return { userCount, activeUserCount, accountCount, jobStatusRows, creditRows, recentFailures, recentAuditLogs };
}

export async function listUsers(query: string) {
  const q = query.trim();
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      status: users.status,
      createdAt: users.createdAt,
      analysisCredits: billingAccounts.analysisCredits,
      inviteCode: users.inviteCode
    })
    .from(users)
    .leftJoin(billingAccounts, eq(users.id, billingAccounts.userId))
    .where(q ? or(ilike(users.email, `%${q}%`), ilike(users.name, `%${q}%`)) : undefined)
    .orderBy(desc(users.createdAt))
    .limit(100);
}

export async function listAccounts(query: string) {
  const q = query.trim();
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      inviteCode: users.inviteCode,
      analysisCredits: billingAccounts.analysisCredits,
      planName: billingAccounts.planName,
      subscriptionStatus: billingAccounts.subscriptionStatus,
      createdAt: users.createdAt,
      jobCount: sql<number>`count(distinct ${analysisJobs.id})::int`
    })
    .from(users)
    .leftJoin(billingAccounts, eq(users.id, billingAccounts.userId))
    .leftJoin(analysisJobs, eq(users.id, analysisJobs.userId))
    .where(q
      ? or(
          ilike(users.email, `%${q}%`),
          ilike(users.name, `%${q}%`),
          ilike(users.inviteCode, `%${q.toUpperCase()}%`),
          sql`${users.id}::text ilike ${`%${q}%`}`
        )
      : undefined)
    .groupBy(users.id, billingAccounts.userId)
    .orderBy(desc(users.createdAt))
    .limit(100);
}

export interface AdminJobsQuery {
  status?: string;
  q?: string;
  before?: string;
}

export async function listJobs(params: AdminJobsQuery) {
  // Frozen fallback semantics: an unrecognized status defaults to 'all' and an
  // invalid cursor is ignored (undefined) — neither is a 400.
  const statusOptions = ['all', 'queued', 'running', 'complete', 'failed'];
  const status = params.status || 'all';
  const statusFilter = statusOptions.includes(status) ? status : 'all';
  const query = (params.q || '').trim();
  const before = params.before;

  const cursor = before && /^[1-9]\d*$/.test(before) && Number.isSafeInteger(Number(before))
    && Number(before) <= 2147483647 ? Number(before) : undefined;
  const pageSize = 50;
  const whereParts = [];
  if (cursor) whereParts.push(lt(analysisJobs.id, cursor));
  if (statusFilter !== 'all') whereParts.push(eq(analysisJobs.status, statusFilter));
  if (query) whereParts.push(or(ilike(analysisJobs.ticker, `%${query}%`), ilike(users.email, `%${query}%`)));

  const pageRows = await db
    .select({
      costTotal: sql<string | null>`costs.cost_total`,
      costComplete: sql<boolean>`coalesce(costs.cost_complete, false)`,
      id: analysisJobs.id,
      ticker: analysisJobs.ticker,
      tradeDate: analysisJobs.tradeDate,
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
      userEmail: users.email
    })
    .from(analysisJobs)
    .leftJoin(users, eq(analysisJobs.userId, users.id))
    .leftJoin(sql`lateral (
      select sum(estimated_cost)::text as cost_total, bool_and(cost_complete) as cost_complete
      from analysis_model_calls where job_id = ${analysisJobs.id}
    ) costs`, sql`true`)
    .where(whereParts.length ? and(...whereParts) : undefined)
    .orderBy(desc(analysisJobs.id))
    .limit(pageSize + 1);
  const rows = pageRows.slice(0, pageSize);
  const nextCursor = pageRows.length > pageSize ? rows.at(-1)?.id : undefined;
  return { rows, nextCursor: nextCursor ?? null };
}

export async function getJobDetail(jobId: number) {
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

  if (!job) return null;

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

export async function listModels() {
  const configs = await getModelConfigsForAdmin();
  return configs.map((config) => ({ ...config, apiKey: undefined, apiKeyMasked: maskApiKey(config.apiKey) }));
}

function tcpStatus(host: string, port: number) {
  return new Promise<'healthy' | 'offline'>((resolve) => {
    const socket = net.createConnection({ host, port, timeout: 1200 });
    socket.once('connect', () => {
      socket.destroy();
      resolve('healthy');
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve('offline');
    });
    socket.once('error', () => resolve('offline'));
  });
}

export async function getSystem() {
  const apiUrl = new URL(process.env.STOCKDEPTH_API_URL || 'http://127.0.0.1:8008');
  const apiPort = Number(apiUrl.port || (apiUrl.protocol === 'https:' ? 443 : 80));
  const webPort = Number(process.env.PORT || 3000);

  const [jobStatusRows, recentRunningJobs, serviceStatuses] = await Promise.all([
    db.select({ status: analysisJobs.status, count: sql<number>`count(*)::int` })
      .from(analysisJobs).groupBy(analysisJobs.status).orderBy(analysisJobs.status),
    db.select({
      id: analysisJobs.id,
      ticker: analysisJobs.ticker,
      status: analysisJobs.status,
      externalStatus: analysisJobs.externalStatus,
      externalPid: analysisJobs.externalPid,
      startedAt: analysisJobs.startedAt,
      updatedAt: analysisJobs.updatedAt
    })
      .from(analysisJobs)
      .where(eq(analysisJobs.status, 'running'))
      .orderBy(desc(analysisJobs.updatedAt))
      .limit(10),
    Promise.all([
      tcpStatus('127.0.0.1', webPort),
      managedWorkerStatus('analysis'),
      tcpStatus(apiUrl.hostname, apiPort),
      managedWorkerStatus('paper')
    ])
  ]);

  const { getAnalysisConcurrencySettings } = await import('@core/analysis/concurrency-settings');
  const concurrencySettings = await getAnalysisConcurrencySettings();

  return { jobStatusRows, recentRunningJobs, serviceStatuses, concurrencySettings, apiPort, webPort };
}

export async function listPricing() {
  return getAnalysisPricingRows();
}

export async function getJobsActivity() {
  const [activity] = await db.execute(sql`
    select count(*)::int as total, max(updated_at) as updated_at,
      count(*) filter (where status in ('queued', 'running'))::int as active from analysis_jobs
  `);
  return activity;
}

export async function getJobCallDetails(jobId: number) {
  const calls = await db.select({
    callId: analysisModelCalls.callId, agent: analysisModelCalls.agent, model: analysisModelCalls.model,
    role: analysisModelCalls.role, provider: analysisModelCalls.provider, modelConfigId: analysisModelCalls.modelConfigId,
    modelVersionId: analysisModelCalls.modelVersionId, costCurrency: analysisModelCalls.costCurrency,
    inputTokens: analysisModelCalls.inputTokens, outputTokens: analysisModelCalls.outputTokens,
    cachedInputTokens: analysisModelCalls.cachedInputTokens, pricingSnapshot: analysisModelCalls.pricingSnapshot,
    estimatedCost: analysisModelCalls.estimatedCost, costComplete: analysisModelCalls.costComplete,
    isRetry: analysisModelCalls.isRetry
  }).from(analysisModelCalls).where(eq(analysisModelCalls.jobId, jobId)).orderBy(analysisModelCalls.startedAt);
  const paperCalls = await db.select({
    callId: paperModelCalls.callId, model: paperModelCalls.model, provider: paperModelCalls.provider,
    modelConfigId: paperModelCalls.modelConfigId, status: paperModelCalls.status,
    modelVersionId: paperModelCalls.modelVersionId, costCurrency: paperModelCalls.costCurrency,
    inputTokens: paperModelCalls.inputTokens, outputTokens: paperModelCalls.outputTokens,
    cachedInputTokens: paperModelCalls.cachedInputTokens, pricingSnapshot: paperModelCalls.pricingSnapshot,
    estimatedCost: paperModelCalls.estimatedCost, costComplete: paperModelCalls.costComplete
  }).from(paperModelCalls).innerJoin(paperAnalysisRuns, eq(paperAnalysisRuns.id, paperModelCalls.paperRunId))
    .where(eq(paperAnalysisRuns.analysisJobId, jobId)).orderBy(paperModelCalls.createdAt);
  return { calls, paperCalls };
}

export async function getJobReport(jobId: number, reportKey: string) {
  const [report] = await db.select({
    id: analysisReports.id, reportKey: analysisReports.reportKey, content: analysisReports.content
  }).from(analysisReports).where(and(eq(analysisReports.jobId, jobId), eq(analysisReports.reportKey, reportKey))).limit(1);
  return report ?? null;
}
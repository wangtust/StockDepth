import net from 'node:net';
import os from 'node:os';
import { and, desc, eq, ilike, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from '@core/db/drizzle';
import {
  activityLogs,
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
import { NextResponse } from '../http';
import { requirePlatformAdmin } from '../services/admin';
import { getUser } from '../auth';

async function guard(): Promise<Response | null> {
  try {
    await requirePlatformAdmin();
    return null;
  } catch {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
}

export async function overview(): Promise<Response> {
  const denied = await guard();
  if (denied) return denied;

  const [userCount, activeUserCount, jobStatusRows, creditRows, recentFailures, recentAuditLogs] =
    await Promise.all([
      (async () => {
        const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(users);
        return row?.count ?? 0;
      })(),
      db.select({ count: sql<number>`count(*)::int` }).from(users).where(eq(users.status, 'active')),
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

  return NextResponse.json({ userCount, activeUserCount, jobStatusRows, creditRows, recentFailures, recentAuditLogs });
}

export async function usersList(request: Request): Promise<Response> {
  const denied = await guard();
  if (denied) return denied;
  const q = new URL(request.url).searchParams.get('q') || '';
  const query = q.trim();
  const rows = await db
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
    .where(query ? or(ilike(users.email, `%${query}%`), ilike(users.name, `%${query}%`)) : undefined)
    .orderBy(desc(users.createdAt))
    .limit(100);
  return NextResponse.json({ rows });
}

export async function accountsList(request: Request): Promise<Response> {
  const denied = await guard();
  if (denied) return denied;
  const q = new URL(request.url).searchParams.get('q') || '';
  const query = q.trim();
  const rows = await db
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
    .where(query
      ? or(
          ilike(users.email, `%${query}%`),
          ilike(users.name, `%${query}%`),
          ilike(users.inviteCode, `%${query.toUpperCase()}%`),
          sql`${users.id}::text ilike ${`%${query}%`}`
        )
      : undefined)
    .groupBy(users.id, billingAccounts.userId)
    .orderBy(desc(users.createdAt))
    .limit(100);
  return NextResponse.json({ rows });
}

export async function jobsList(request: Request): Promise<Response> {
  const denied = await guard();
  if (denied) return denied;
  const search = new URL(request.url).searchParams;
  const status = search.get('status') || 'all';
  const q = search.get('q') || '';
  const before = search.get('before') || undefined;
  const statusOptions = ['all', 'queued', 'running', 'complete', 'failed'];
  const statusFilter = statusOptions.includes(status) ? status : 'all';
  const query = q.trim();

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
  return NextResponse.json({ rows, nextCursor: nextCursor ?? null });
}

export async function modelsList(): Promise<Response> {
  const denied = await guard();
  if (denied) return denied;
  const configs = await getModelConfigsForAdmin();
  return NextResponse.json({
    configs: configs.map((config) => ({ ...config, apiKey: undefined, apiKeyMasked: maskApiKey(config.apiKey) }))
  });
}

export async function system(): Promise<Response> {
  const denied = await guard();
  if (denied) return denied;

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

  return NextResponse.json({
    jobStatusRows,
    recentRunningJobs,
    serviceStatuses,
    concurrencySettings,
    apiPort,
    webPort
  });
}

export async function pricingList(): Promise<Response> {
  const denied = await guard();
  if (denied) return denied;
  const rows = await getAnalysisPricingRows();
  return NextResponse.json({ rows });
}

export async function myActivity(): Promise<Response> {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const logs = await db
    .select({
      id: activityLogs.id,
      action: activityLogs.action,
      timestamp: activityLogs.timestamp,
      ipAddress: activityLogs.ipAddress,
      userName: users.name
    })
    .from(activityLogs)
    .leftJoin(users, eq(activityLogs.userId, users.id))
    .where(eq(activityLogs.userId, user.id))
    .orderBy(desc(activityLogs.timestamp))
    .limit(100);
  return NextResponse.json({ logs });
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

void os;

export async function jobDetail(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId) || jobId <= 0) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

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
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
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

  return NextResponse.json({ job, cost, paperCost, reports });
}

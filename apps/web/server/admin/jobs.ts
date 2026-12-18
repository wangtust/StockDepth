import 'server-only';
import { and, desc, eq, ilike, lt, or, sql } from 'drizzle-orm';
import { db } from '@stockdepth/core/db/drizzle';
import { analysisJobs, users } from '@stockdepth/core/db/schema';

export async function getAdminJobs(query: string, statusFilter: string, cursor?: number) {
  const pageSize = 50;
  const whereParts = [];
  if (cursor) whereParts.push(lt(analysisJobs.id, cursor));
  if (statusFilter !== 'all') {
    whereParts.push(eq(analysisJobs.status, statusFilter));
  }
  if (query) {
    whereParts.push(
      or(
        ilike(analysisJobs.ticker, `%${query}%`),
        ilike(users.email, `%${query}%`)
      )
    );
  }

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

  return { rows, nextCursor };
}

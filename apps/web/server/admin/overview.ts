import 'server-only';
import { desc, eq, sql } from 'drizzle-orm';
import { db } from '@stockdepth/core/db/drizzle';
import {
  adminAuditLogs,
  analysisJobs,
  billingAccounts,
  users
} from '@stockdepth/core/db/schema';

async function scalarCount(table: typeof users) {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(table);
  return row?.count ?? 0;
}

export async function getAdminOverview() {
  const [
    userCount,
    activeUserCount,
    jobStatusRows,
    creditRows,
    recentFailures,
    recentAuditLogs
  ] = await Promise.all([
    scalarCount(users),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.status, 'active')),
    db
      .select({
        status: analysisJobs.status,
        count: sql<number>`count(*)::int`
      })
      .from(analysisJobs)
      .groupBy(analysisJobs.status)
      .orderBy(analysisJobs.status),
    db
      .select({
        totalCredits: sql<number>`coalesce(sum(${billingAccounts.analysisCredits}), 0)::int`
      })
      .from(billingAccounts),
    db
      .select({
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
    db
      .select({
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

  const jobCounts = Object.fromEntries(
    jobStatusRows.map((row) => [row.status, row.count])
  );

  return { userCount, activeUserCount, jobCounts, creditRows, recentFailures, recentAuditLogs };
}

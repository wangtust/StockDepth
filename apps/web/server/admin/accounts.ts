import 'server-only';
import { desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '@stockdepth/core/db/drizzle';
import { analysisJobs, billingAccounts, users } from '@stockdepth/core/db/schema';

export async function getAdminAccounts(query: string) {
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
    .leftJoin(billingAccounts, eq(users.id,billingAccounts.userId))
    .leftJoin(analysisJobs, eq(users.id, analysisJobs.userId))
    .where(
      query
        ? or(
            ilike(users.email, `%${query}%`),
            ilike(users.name, `%${query}%`),
            ilike(users.inviteCode, `%${query.toUpperCase()}%`),
            sql`${users.id}::text ilike ${`%${query}%`}`
          )
        : undefined
    )
    .groupBy(users.id,billingAccounts.userId)
    .orderBy(desc(users.createdAt))
    .limit(100);

  return rows;
}

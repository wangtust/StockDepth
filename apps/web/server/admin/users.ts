import 'server-only';
import { eq, desc, ilike, or } from 'drizzle-orm';
import { db } from '@stockdepth/core/db/drizzle';
import { billingAccounts, users } from '@stockdepth/core/db/schema';

export async function getAdminUsers(query: string) {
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
    .leftJoin(billingAccounts, eq(users.id,billingAccounts.userId))
    .where(
      query
        ? or(ilike(users.email, `%${query}%`), ilike(users.name, `%${query}%`))
        : undefined
    )
    .orderBy(desc(users.createdAt))
    .limit(100);

  return rows;
}

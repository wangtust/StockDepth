import { cache } from 'react';
import { desc, and, eq, isNull } from 'drizzle-orm';
import { db } from '@stockdepth/core/db/drizzle';
import { activityLogs, analysisJobs, billingAccounts, users } from '@stockdepth/core/db/schema';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/auth/session';
import { ensureUserInviteCode } from '@/lib/referrals/invite-codes';

export const getUser = cache(async function getUser() {
  const sessionCookie = (await cookies()).get('session');
  if (!sessionCookie || !sessionCookie.value) {
    return null;
  }

  let sessionData;
  try {
    sessionData = await verifyToken(sessionCookie.value);
  } catch {
    // Expired or pre-cutover signatures are unauthenticated, not server errors.
    return null;
  }
  if (
    !sessionData ||
    !sessionData.user ||
    typeof sessionData.user.id !== 'number'
  ) {
    return null;
  }

  if (new Date(sessionData.expires) < new Date()) {
    return null;
  }

  const user = await db
    .select({ user: users, billing: billingAccounts })
    .from(users)
    .leftJoin(billingAccounts, eq(users.id, billingAccounts.userId))
    .where(
      and(
        eq(users.id, sessionData.user.id),
        eq(users.status, 'active'),
        isNull(users.deletedAt)
      )
    )
    .limit(1);

  if (user.length === 0) {
    return null;
  }

  return billingUser(user[0]);
});

export async function getPublicUser() {
  const user = await getUser();
  if (!user) {
    return null;
  }
  const inviteCode = user.inviteCode || (await ensureUserInviteCode(user.id));
  const { passwordHash, ...publicUser } = user;
  return {
    ...publicUser,
    inviteCode
  };
}

export async function getUserWithBilling(userId: number) {
  const [row] = await db.select({user: users, billing: billingAccounts}).from(users)
    .leftJoin(billingAccounts, eq(users.id, billingAccounts.userId))
    .where(and(eq(users.id, userId), eq(users.status, 'active'), isNull(users.deletedAt))).limit(1);
  return row ? billingUser(row) : null;
}

export async function getUserByStripeCustomerId(customerId: string) {
  const result = await db
    .select({ user: users, billing: billingAccounts })
    .from(users)
    .leftJoin(billingAccounts, eq(users.id, billingAccounts.userId))
    .where(eq(billingAccounts.stripeCustomerId, customerId))
    .limit(1);

  return result.length > 0 ? billingUser(result[0]) : null;
}

export async function updateUserSubscription(
  userId: number,
  subscriptionData: {
    stripeSubscriptionId: string | null;
    stripeProductId: string | null;
    planName: string | null;
    subscriptionStatus: string;
  }
) {
  await db.transaction(async tx => {
    await tx.update(billingAccounts).set({...subscriptionData, updatedAt:new Date()}).where(eq(billingAccounts.userId,userId));
  });
}

export async function getActivityLogs() {
  const user = await getUser();
  if (!user) {
    throw new Error('User not authenticated');
  }

  return await db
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
    .limit(10);
}

export async function getAnalysisJobsForUser() {
  const user = await getUser();
  if (!user) {
    throw new Error('User not authenticated');
  }

  return await db
    .select()
    .from(analysisJobs)
    .where(and(eq(analysisJobs.userId, user.id), isNull(analysisJobs.hiddenAt)))
    .orderBy(desc(analysisJobs.createdAt))
    .limit(50);
}

export async function getAccountForUser() {
  const user = await getUser();
  if (!user) {
    return null;
  }

  const { passwordHash, ...account } = user;
  return account;
}

function billingUser(row: {user: typeof users.$inferSelect; billing: typeof billingAccounts.$inferSelect | null}) {
  if (!row.billing) throw new Error('Billing account not initialized.');
  const {analysisCredits,stripeCustomerId,stripeSubscriptionId,stripeProductId,planName,subscriptionStatus} = row.billing;
  return {...row.user,analysisCredits,stripeCustomerId,stripeSubscriptionId,stripeProductId,planName,subscriptionStatus};
}

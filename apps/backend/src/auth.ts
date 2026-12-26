import { SignJWT, jwtVerify } from 'jose';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@core/db/drizzle';
import { billingAccounts, users } from '@core/db/schema';
import { readCookies, setCookie, deleteCookie } from './cookies';

const key = new TextEncoder().encode(process.env.AUTH_SECRET || '');

export function shouldUseSecureCookies() {
  return process.env.BASE_URL?.startsWith('https://') || false;
}

type SessionData = {
  user: { id: number; role?: string };
  expires: string;
};

export async function signToken(payload: SessionData) {
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('1 day from now')
    .sign(key);
}

export async function verifyToken(input: string) {
  const { payload } = await jwtVerify(input, key, {
    algorithms: ['HS256']
  });
  return payload as SessionData;
}

function billingUser(row: { user: typeof users.$inferSelect; billing: typeof billingAccounts.$inferSelect | null }) {
  if (!row.billing) throw new Error('Billing account not initialized.');
  const { analysisCredits, stripeCustomerId, stripeSubscriptionId, stripeProductId, planName, subscriptionStatus } = row.billing;
  return {
    ...row.user,
    analysisCredits,
    stripeCustomerId,
    stripeSubscriptionId,
    stripeProductId,
    planName,
    subscriptionStatus
  };
}

/** Session-backed user lookup mirroring the former Next `getUser`. */
export async function getUser() {
  const sessionCookie = readCookies().get('session');
  if (!sessionCookie) {
    return null;
  }

  let sessionData;
  try {
    sessionData = await verifyToken(sessionCookie);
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
}

export async function setSession(user: { id: number; role?: string }) {
  const expiresInOneDay = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const session: SessionData = {
    user: { id: user.id!, role: user.role },
    expires: expiresInOneDay.toISOString()
  };
  setCookie('session', await signToken(session), {
    expires: expiresInOneDay,
    httpOnly: true,
    secure: shouldUseSecureCookies(),
    sameSite: 'lax'
  });
}

export function clearSession() {
  deleteCookie('session');
}

export async function getUserWithBilling(userId: number) {
  const [row] = await db
    .select({ user: users, billing: billingAccounts })
    .from(users)
    .leftJoin(billingAccounts, eq(users.id, billingAccounts.userId))
    .where(
      and(
        eq(users.id, userId),
        eq(users.status, 'active'),
        isNull(users.deletedAt)
      )
    )
    .limit(1);
  return row ? billingUser(row) : undefined;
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
  await db.transaction(async (tx) => {
    await tx.update(billingAccounts).set({ ...subscriptionData, updatedAt: new Date() }).where(eq(billingAccounts.userId, userId));
  });
}

import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@core/db/drizzle';
import {
  users,
  activityLogs,
  ActivityType,
  type User
} from '@core/db/schema';
import { ensureUserInviteCode, generateUniqueInviteCode, isValidInviteCode, normalizeInviteCode } from '@core/referrals/invite-codes';
import { consumeSignupCode } from '@core/server/signup-email';
import { lockBillingAccounts, mutateCredits } from '@core/server/credits-ledger';
import { recordInitialCreditGrant } from '@core/server/credits-initial-grant';
import { comparePasswords, hashPassword } from '../passwords';
import { log } from '../logger';
import type { SessionUser } from '../guards';

/**
 * Authentication business logic (CONTRACTS §6 layering): user lookup,
 * credential verification, account creation, and public projection live here;
 * routes only decode HTTP, call these functions, and map results to responses.
 */

/** Look up an active, non-deleted user by email; null when absent/inactive. */
export async function findActiveUserByEmail(email: string): Promise<User | null> {
  const [foundUser] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!foundUser || foundUser.status !== 'active' || foundUser.deletedAt) {
    return null;
  }
  return foundUser;
}

/** Verify a password against a user row. */
export async function verifyPassword(user: Pick<User, 'passwordHash'>, password: string): Promise<boolean> {
  return comparePasswords(password, user.passwordHash);
}

/** Full sign-in credential check: active user + matching password, else null. */
export async function authenticate(email: string, password: string): Promise<User | null> {
  const user = await findActiveUserByEmail(email);
  if (!user) return null;
  return (await verifyPassword(user, password)) ? user : null;
}

export interface SignUpInput {
  email: string;
  password: string;
  verificationCode: string;
  inviteCode?: string;
}

export type SignUpResult =
  | { status: 'created'; user: User }
  | { status: 'failed'; message: string };

/**
 * Create an account inside a single transaction (signup-code consumption,
 * user insert, initial credit grant, activity, optional referral reward).
 * Expected business failures come back as `{ status: 'failed' }` (the frozen
 * form-style wire renders them as 200 + { error }); unexpected DB errors are
 * caught here and normalized to the same failed shape so nothing leaks.
 */
export async function signUpAccount(input: SignUpInput): Promise<SignUpResult> {
  const referralCode = normalizeInviteCode(input.inviteCode);

  const existing = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  if (existing.length > 0) {
    return { status: 'failed', message: 'Failed to create user. Please try again.' };
  }

  if (referralCode && !isValidInviteCode(referralCode)) {
    return { status: 'failed', message: 'Invite code must be six letters.' };
  }

  const referrer = referralCode
    ? (
        await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.inviteCode, referralCode), eq(users.status, 'active'), isNull(users.deletedAt)))
          .limit(1)
      )[0]
    : null;

  if (referralCode && !referrer) {
    return { status: 'failed', message: 'Invalid invite code.' };
  }

  const passwordHash = await hashPassword(input.password);
  const inviteCode = await generateUniqueInviteCode();

  let createdUser: User | null;
  let verificationError: string | null;

  try {
    ({ createdUser, verificationError } = await db.transaction(async (tx) => {
      const verificationError = await consumeSignupCode(tx, input.email, input.verificationCode);
      if (verificationError) return { createdUser: null, verificationError };
      const [createdUser] = await tx
        .insert(users)
        .values({
          email: input.email,
          passwordHash,
          inviteCode,
          referredByUserId: referrer?.id ?? null,
          role: 'member'
        })
        .returning();

      if (!createdUser) {
        throw new Error('Failed to create user.');
      }

      await lockBillingAccounts(tx, [createdUser.id, ...(referrer ? [referrer.id] : [])]);
      await recordInitialCreditGrant(tx, createdUser, 'signup_grant');

      await tx.insert(activityLogs).values({
        userId: createdUser.id,
        action: ActivityType.SIGN_UP,
        ipAddress: ''
      });

      if (referrer?.id) {
        await mutateCredits(tx, {
          userId: referrer.id,
          amount: 5,
          reason: 'invite_code_reward',
          operationKey: `referral-reward:${createdUser.id}`,
          metadata: { referredUserId: createdUser.id }
        });

        await tx.insert(activityLogs).values({
          userId: referrer.id,
          action: ActivityType.INVITE_CODE_REWARD,
          ipAddress: ''
        });
      }

      return { createdUser, verificationError: null };
    }));
  } catch (error) {
    log('error', 'signup_transaction_failed', { error });
    return { status: 'failed', message: 'Failed to create user. Please try again.' };
  }

  if (verificationError || !createdUser) {
    return { status: 'failed', message: verificationError || 'Verification failed.' };
  }
  return { status: 'created', user: createdUser };
}

/**
 * Public projection of a session user: ensures an invite code exists and
 * strips the password hash. Shared by the session and current-user routes.
 */
export async function publicUser(user: SessionUser) {
  const inviteCode = user.inviteCode || (await ensureUserInviteCode(user.id));
  const { passwordHash, ...publicFields } = user;
  return { ...publicFields, inviteCode };
}
import { desc, eq, sql } from 'drizzle-orm';
import { db } from '@core/db/drizzle';
import { activityLogs, users, ActivityType } from '@core/db/schema';
import { comparePasswords, hashPassword } from '../passwords';
import { logActivity } from './activity';
import { AppError, pgErrorCode } from '../errors';
import type { SessionUser } from '../guards';

/**
 * Account management business logic (CONTRACTS §6): profile/password/delete
 * mutations and the activity feed. Routes decode HTTP and map results; the
 * frozen form-style wire (200 + { error } for expected failures) is surfaced
 * via result unions, while genuine conflicts/infrastructure errors throw.
 */

export type AccountResult = { ok: true } | { ok: false; message: string };

/** Update profile; duplicate email surfaces as a 409 conflict (frozen). */
export async function updateProfile(userId: number, input: { name: string; email: string }): Promise<void> {
  try {
    await db.update(users).set({ name: input.name, email: input.email }).where(eq(users.id, userId));
  } catch (error) {
    // pgErrorCode unwraps drizzle's query wrapper (the PostgresError.code lives
    // on .cause); a plain `.code` check never matched and made this 409 dead.
    if (pgErrorCode(error) === '23505') {
      throw AppError.conflict('That email is already registered.');
    }
    throw error;
  }
  // Activity recorded only after a successful update (P-12 fix).
  await logActivity(userId, ActivityType.UPDATE_ACCOUNT);
}

/** Change password; expected failures come back as { ok:false } (200 + error). */
export async function changePassword(
  userId: number,
  currentPasswordHash: string,
  input: { currentPassword: string; newPassword: string; confirmPassword: string }
): Promise<AccountResult> {
  if (!(await comparePasswords(input.currentPassword, currentPasswordHash))) {
    return { ok: false, message: 'Current password is incorrect.' };
  }
  if (input.currentPassword === input.newPassword) {
    return { ok: false, message: 'New password must be different from the current password.' };
  }
  if (input.confirmPassword !== input.newPassword) {
    return { ok: false, message: 'New password and confirmation password do not match.' };
  }
  const newPasswordHash = await hashPassword(input.newPassword);
  await db.update(users).set({ passwordHash: newPasswordHash }).where(eq(users.id, userId));
  await logActivity(userId, ActivityType.UPDATE_PASSWORD);
  return { ok: true };
}

/** Soft-delete an account (activity logged, then row tombstoned). */
export async function deleteAccount(userId: number, passwordHash: string, password: string): Promise<AccountResult> {
  if (!(await comparePasswords(password, passwordHash))) {
    return { ok: false, message: 'Incorrect password. Account deletion failed.' };
  }
  await logActivity(userId, ActivityType.DELETE_ACCOUNT);
  // Soft delete: tombstone the row and free the email for reuse.
  await db
    .update(users)
    .set({
      deletedAt: sql`CURRENT_TIMESTAMP`,
      email: sql`CONCAT(email, '-', id, '-deleted')`
    })
    .where(eq(users.id, userId));
  return { ok: true };
}

/** Recent activity feed for the current user (most recent 100). */
export async function listActivity(userId: number): Promise<{ logs: unknown[] }> {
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
    .where(eq(activityLogs.userId, userId))
    .orderBy(desc(activityLogs.timestamp))
    .limit(100);
  return { logs };
}

/**
 * Account projection for GET /api/account: strips the password hash but does
 * NOT ensure an invite code (differs from publicUser used by /api/user and
 * /api/auth/session — frozen distinction preserved).
 */
export function publicAccount(user: SessionUser) {
  const { passwordHash, ...account } = user;
  return account;
}
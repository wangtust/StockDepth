import { eq, sql } from 'drizzle-orm';
import { db } from '@core/db/drizzle';
import { users } from '@core/db/schema';
import { NextResponse } from '../http';
import { getUser, clearSession } from '../auth';
import { comparePasswords, hashPassword } from '../passwords';
import { logActivity } from '../services/activity';
import { publicUser } from './auth';
import { ActivityType } from '@core/db/schema';
import { z } from 'zod';

export async function currentUser(): Promise<Response> {
  const user = await getUser();
  if (!user) return NextResponse.json(null);
  return NextResponse.json(await publicUser(user));
}

export async function currentAccount(): Promise<Response> {
  const user = await getUser();
  if (!user) {
    return NextResponse.json(null);
  }
  const { passwordHash, ...account } = user;
  return NextResponse.json(account);
}

const updateAccountSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  email: z.string().email('Invalid email address')
});

export async function updateAccount(request: Request): Promise<Response> {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = updateAccountSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message });
  }
  const { name, email } = parsed.data;

  try {
    await db.update(users).set({ name, email }).where(eq(users.id, user.id));
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      return NextResponse.json({ error: 'That email is already registered.' }, { status: 409 });
    }
    throw error;
  }
  // Only record the activity once the update actually succeeded (P-12 fix:
  // previously Promise.all logged the activity even on duplicate-email failure).
  await logActivity(user.id, ActivityType.UPDATE_ACCOUNT);

  return NextResponse.json({ name, success: 'Account updated successfully.' });
}

const updatePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(100),
  newPassword: z.string().min(8).max(100),
  confirmPassword: z.string().min(8).max(100)
});

export async function updatePassword(request: Request): Promise<Response> {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = updatePasswordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message });
  }
  const { currentPassword, newPassword, confirmPassword } = parsed.data;

  const isPasswordValid = await comparePasswords(currentPassword, user.passwordHash);
  if (!isPasswordValid) {
    return NextResponse.json({ error: 'Current password is incorrect.' });
  }
  if (currentPassword === newPassword) {
    return NextResponse.json({ error: 'New password must be different from the current password.' });
  }
  if (confirmPassword !== newPassword) {
    return NextResponse.json({ error: 'New password and confirmation password do not match.' });
  }

  const newPasswordHash = await hashPassword(newPassword);
  await Promise.all([
    db.update(users).set({ passwordHash: newPasswordHash }).where(eq(users.id, user.id)),
    logActivity(user.id, ActivityType.UPDATE_PASSWORD)
  ]);

  return NextResponse.json({ success: 'Password updated successfully.' });
}

const deleteAccountSchema = z.object({
  password: z.string().min(8).max(100)
});

export async function deleteAccount(request: Request): Promise<Response> {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = deleteAccountSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message });
  }
  const { password } = parsed.data;

  const isPasswordValid = await comparePasswords(password, user.passwordHash);
  if (!isPasswordValid) {
    return NextResponse.json({ error: 'Incorrect password. Account deletion failed.' });
  }

  await logActivity(user.id, ActivityType.DELETE_ACCOUNT);

  // Soft delete
  await db
    .update(users)
    .set({
      deletedAt: sql`CURRENT_TIMESTAMP`,
      email: sql`CONCAT(email, '-', id, '-deleted')` // Ensure email uniqueness
    })
    .where(eq(users.id, user.id));

  clearSession();
  return NextResponse.json({ redirect: '/sign-in' });
}

import { adjustCreditBalance } from '@core/server/admin-adjustment';
import { writeAdminAuditLog } from '@core/server/admin';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@core/db/drizzle';
import { users } from '@core/db/schema';
import type { SessionUser } from '../guards';
import { userIdSchema } from './admin-shared';

/**
 * Admin user-management mutations. Form-style wire ({ success } / { error });
 * unexpected throws bubble to the route's runAdmin → 500.
 */

export async function setUserStatus(admin: SessionUser, formData: FormData) {
  const userId = userIdSchema.parse(formData.get('userId'));
  const status = z.enum(['active', 'disabled']).parse(formData.get('status'));

  if (userId === admin.id) {
    return { error: 'You cannot change your own account status.' };
  }

  const [target] = await db
    .select({ id: users.id, role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!target) {
    return { error: 'User not found.' };
  }

  if (target.role === 'super_admin' && admin.role !== 'super_admin') {
    return { error: 'Only a super admin can change another super admin.' };
  }

  await db
    .update(users)
    .set({ status, updatedAt: new Date() })
    .where(eq(users.id, userId));

  await writeAdminAuditLog({
    adminUserId: admin.id,
    action: 'user.status.update',
    targetType: 'user',
    targetId: userId,
    metadata: { from: target.status, to: status }
  });
  return { success: 'User status updated.' };
}

export async function setUserRole(admin: SessionUser, formData: FormData) {
  const userId = userIdSchema.parse(formData.get('userId'));
  const role = z.enum(['member', 'admin', 'super_admin']).parse(formData.get('role'));

  const [target] = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!target) {
    return { error: 'User not found.' };
  }

  if (target.role === 'super_admin' && role !== 'super_admin') {
    const superAdmins = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'super_admin'), eq(users.status, 'active')));

    if (superAdmins.length <= 1) {
      return { error: 'At least one active super admin is required.' };
    }
  }

  await db
    .update(users)
    .set({ role, updatedAt: new Date() })
    .where(eq(users.id, userId));

  await writeAdminAuditLog({
    adminUserId: admin.id,
    action: 'user.role.update',
    targetType: 'user',
    targetId: userId,
    metadata: { from: target.role, to: role }
  });
  return { success: 'User role updated.' };
}

export async function adjustUserCredits(admin: SessionUser, formData: FormData) {
  const targetUserId = userIdSchema.parse(formData.get('userId'));
  const amount = z.coerce.number().int().min(-100000).max(100000).parse(formData.get('amount'));
  const note = z.string().trim().max(200).optional().parse(formData.get('note') || undefined);

  try {
    const result = await adjustCreditBalance(admin.id, targetUserId, amount, note);
    if (result.error) return result;
    return result;
  } catch { return { error: 'Credit adjustment failed. The balance and ledger are unchanged. Try again later.' }; }
}
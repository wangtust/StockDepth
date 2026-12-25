import { db } from '@core/db/drizzle';
import { adminAuditLogs, User } from '@core/db/schema';

export const PLATFORM_ADMIN_ROLES = ['admin', 'super_admin'] as const;

export function isPlatformAdmin(user: User | null): user is User {
  return (
    !!user &&
    user.status === 'active' &&
    PLATFORM_ADMIN_ROLES.includes(user.role as (typeof PLATFORM_ADMIN_ROLES)[number])
  );
}

export function isSuperAdmin(user: User | null): user is User {
  return !!user && user.status === 'active' && user.role === 'super_admin';
}

export async function writeAdminAuditLog({
  adminUserId,
  action,
  targetType,
  targetId,
  metadata
}: {
  adminUserId: number;
  action: string;
  targetType: string;
  targetId?: number | null;
  metadata?: Record<string, unknown>;
}) {
  await db.insert(adminAuditLogs).values({
    adminUserId,
    action,
    targetType,
    targetId: targetId ?? null,
    metadata: metadata ? JSON.stringify(metadata) : null
  });
}

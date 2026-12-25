import { redirect } from 'next/navigation';
import { backendSessionUser } from '@/lib/backend/server-api';
import {
  isPlatformAdmin as isCorePlatformAdmin,
  writeAdminAuditLog as writeCoreAuditLog
} from '@core/server/admin';

export const requirePlatformAdmin = requirePlatformAdminWeb;

async function requirePlatformAdminWeb() {
  const user = await backendSessionUser();
  if (!user || !['admin', 'super_admin'].includes(user.role)) {
    redirect('/dashboard');
  }
  return user;
}

export async function requireSuperAdmin() {
  const user = await backendSessionUser();
  if (!user || user.role !== 'super_admin') {
    redirect('/dashboard');
  }
  return user;
}

export const isPlatformAdmin = isCorePlatformAdmin;

// Transitional: admin server actions still write audit rows directly until
// they delegate to the backend, which records audits itself.
export const writeAdminAuditLog = writeCoreAuditLog;

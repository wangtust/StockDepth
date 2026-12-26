import { redirect } from 'next/navigation';
import { backendSessionUser } from '@/lib/backend/server-api';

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

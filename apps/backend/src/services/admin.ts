import { getUser } from '../auth';
import { ApiError, NextResponse } from '../http';
import { isPlatformAdmin, isSuperAdmin } from '@core/server/admin';
import { type User } from '@core/db/schema';

export { isPlatformAdmin, isSuperAdmin, writeAdminAuditLog } from '@core/server/admin';

export async function requirePlatformAdmin(): Promise<User> {
  const user = await getUser();
  if (!isPlatformAdmin(user)) {
    throw new ApiError(403, 'Forbidden');
  }
  return user;
}

export async function requireSuperAdmin(): Promise<User> {
  const user = await getUser();
  if (!isSuperAdmin(user)) {
    throw new ApiError(403, 'Forbidden');
  }
  return user;
}

export async function requirePlatformAdminForApi() {
  const user = await getUser();
  if (!isPlatformAdmin(user)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  return user;
}

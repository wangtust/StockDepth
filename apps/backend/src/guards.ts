import { getUser } from './auth';
import { isPlatformAdmin, isSuperAdmin } from '@core/server/admin';
import { setRequestUserId } from './context';
import { AppError } from './errors';
import { ensureTrustedOrigin } from './http';

/** Session-backed user with billing fields (what getUser() resolves to). */
export type SessionUser = NonNullable<Awaited<ReturnType<typeof getUser>>>;

function track(user: SessionUser): SessionUser {
  setRequestUserId(user.id);
  return user;
}

/**
 * Session guard for endpoints that reject anonymous callers with 401
 * (the majority of session-level routes).
 */
export async function requireUser(): Promise<SessionUser> {
  const user = await getUser();
  if (!user) throw AppError.unauthorized();
  return track(user);
}

/**
 * Session guard for endpoints whose frozen behavior is `200 + null` when
 * anonymous (GET /api/user, GET /api/account, GET /api/auth/session).
 */
export async function optionalUser(): Promise<SessionUser | null> {
  const user = await getUser();
  return user ? track(user) : null;
}

/**
 * Admin guard (admin/super_admin). Anonymous callers also receive 403 —
 * this matches the existing frozen behavior of every /api/admin/* route
 * (audit D-03); do not "fix" to 401 without supervisor sign-off.
 */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await getUser();
  if (!isPlatformAdmin(user)) throw AppError.forbidden();
  return track(user);
}

/** Super-admin guard (super_admin only), 403 for anonymous too (frozen). */
export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await getUser();
  if (!isSuperAdmin(user)) throw AppError.forbidden();
  return track(user);
}

/**
 * CSRF origin guard for mutating endpoints (CONTRACTS §1.2). Server-to-server
 * proxies send no Origin and pass through, matching ensureTrustedOrigin.
 */
export function ensureTrustedOriginOrThrow(request: Request): void {
  const blocked = ensureTrustedOrigin(request);
  if (blocked) throw AppError.forbidden('Invalid origin');
}
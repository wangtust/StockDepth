import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

/** Base URL of the standalone StockDepth backend service. */
export const BACKEND_URL = (process.env.STOCKDEPTH_BACKEND_URL || 'http://127.0.0.1:8009').replace(/\/$/, '');

/**
 * Server-side fetch toward the backend, forwarding the caller's session
 * cookie so backend auth applies unchanged.
 */
export async function backendFetch(path: string, init?: RequestInit): Promise<Response> {
  const headerList = await headers();
  const cookie = headerList.get('cookie');
  // Forward the client identity so backend per-IP limits (public endpoints)
  // do not collapse every server-rendered visitor into one anonymous bucket.
  const forwardedFor = headerList.get('x-forwarded-for');
  const headersInit = new Headers(init?.headers);
  if (cookie && !headersInit.has('cookie')) headersInit.set('cookie', cookie);
  if (forwardedFor && !headersInit.has('x-forwarded-for')) headersInit.set('x-forwarded-for', forwardedFor);
  return fetch(`${BACKEND_URL}${path}`, {
    ...init,
    headers: headersInit,
    cache: 'no-store'
  });
}

export type BackendUser = {
  id: number;
  email: string;
  name: string | null;
  role: string;
  status: string;
  analysisCredits: number;
  inviteCode?: string | null;
};

/** Current session user via the backend, or null. */
export async function backendSessionUser(): Promise<BackendUser | null> {
  try {
    const response = await backendFetch('/api/auth/session');
    if (!response.ok) return null;
    const user = await response.json();
    return user ?? null;
  } catch {
    return null;
  }
}

/** JSON fetch toward the backend; null on network failure or non-2xx. */
export async function backendJson<T = Record<string, unknown>>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const response = await backendFetch(path, init);
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

const ADMIN_ROLES = ['admin', 'super_admin'];

/** Copy backend Set-Cookie headers (session) onto the Next response cookie jar. */
export async function copyBackendCookies(response: Response) {
  const { cookies } = await import('next/headers');
  const jar = await cookies();
  const secure = (process.env.BASE_URL || '').startsWith('https://');
  for (const raw of response.headers.getSetCookie?.() ?? []) {
    const [pair] = raw.split(';');
    const index = pair.indexOf('=');
    if (index < 0) continue;
    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    if (!name) continue;
    if (value === '') jar.delete(name);
    else jar.set(name, value, { httpOnly: true, secure, sameSite: 'lax' });
  }
}

export type ProxyResult = {
  status: number;
  data: Record<string, unknown> | null;
};

/** Forward a server-action payload to the backend, carrying the session cookie. */
export async function proxyToBackend(
  path: string,
  body: FormData | Record<string, unknown>,
  method: string = 'POST'
): Promise<ProxyResult> {
  const headerList = await headers();
  const cookie = headerList.get('cookie');
  const isForm = body instanceof FormData;
  const response = await fetch(`${BACKEND_URL}${path}`, {
    method,
    body: isForm ? body : JSON.stringify(body),
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { cookie } : {})
    },
    cache: 'no-store'
  });
  await copyBackendCookies(response);
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

/** Platform-admin guard for server components, enforced by the backend role. */
export async function requirePlatformAdminWeb() {
  const user = await backendSessionUser();
  if (!user || !ADMIN_ROLES.includes(user.role)) {
    redirect('/dashboard');
  }
  return user;
}

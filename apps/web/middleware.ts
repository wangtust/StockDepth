import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtVerify, SignJWT } from 'jose';
import { shouldUseSecureCookies } from '@/lib/auth/session';

const protectedRoutes = ['/dashboard', '/admin'];
const adminRoles = ['admin', 'super_admin'];
const BACKEND_URL = (process.env.STOCKDEPTH_BACKEND_URL || 'http://127.0.0.1:8009').replace(/\/$/, '');

const key = new TextEncoder().encode(process.env.AUTH_SECRET || '');

type SessionPayload = {
  user: { id: number; role?: string };
  expires: string;
};

/**
 * Session gate without direct database access: tokens carry the role claim
 * issued by the backend. Tokens minted before the split (no role claim) fall
 * back to a single backend session lookup; the backend remains the authority
 * on user status for every API call.
 */
async function resolveRole(payload: SessionPayload, sessionValue: string, requireFresh = false): Promise<string | null> {
  // Admin and auth routes re-check the backend so promotions, demotions and
  // disabled accounts take effect immediately; dashboard routes keep the
  // cheap role-claim fast path (the backend stays authoritative for data).
  if (!requireFresh && payload.user?.role) return payload.user.role;
  try {
    const response = await fetch(`${BACKEND_URL}/api/auth/session`, {
      headers: { cookie: `session=${sessionValue}` },
      cache: 'no-store'
    });
    if (!response.ok) return null;
    const user = await response.json();
    return user?.role ?? null;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionCookie = request.cookies.get('session');
  const isProtectedRoute = protectedRoutes.some((route) =>
    pathname.startsWith(route)
  );
  const isAdminRoute = pathname.startsWith('/admin');
  const isDashboardRoute = pathname.startsWith('/dashboard');
  const isAuthRoute = pathname === '/sign-in' || pathname === '/sign-up';

  if (isProtectedRoute && !sessionCookie) {
    return NextResponse.redirect(new URL('/sign-in', request.url));
  }

  const res = NextResponse.next();

  if (sessionCookie && request.method === 'GET') {
    try {
      const { payload } = await jwtVerify(sessionCookie.value, key, {
        algorithms: ['HS256']
      });
      const parsed = payload as unknown as SessionPayload;
      const expiresInOneDay = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const role = await resolveRole(parsed, sessionCookie.value, isAdminRoute || isAuthRoute);

      if (!role) {
        res.cookies.delete('session');
        if (isProtectedRoute) {
          return NextResponse.redirect(new URL('/sign-in', request.url));
        }
        return res;
      }

      const renewedSession = await new SignJWT({
        user: { id: parsed.user.id, role },
        expires: expiresInOneDay.toISOString()
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('1 day from now')
        .sign(key);

      const isAdmin = adminRoles.includes(role);

      if (!isAdmin && isAdminRoute) {
        return redirectWithSessionCookie(request, '/dashboard', renewedSession, expiresInOneDay);
      }

      if (isAuthRoute) {
        return redirectWithSessionCookie(
          request,
          isAdmin ? '/admin' : '/dashboard',
          renewedSession,
          expiresInOneDay
        );
      }

      res.cookies.set({
        name: 'session',
        value: renewedSession,
        httpOnly: true,
        secure: shouldUseSecureCookies(),
        sameSite: 'lax',
        expires: expiresInOneDay
      });
    } catch (error) {
      console.error('Error updating session:', error);
      res.cookies.delete('session');
      if (isProtectedRoute) {
        return NextResponse.redirect(new URL('/sign-in', request.url));
      }
    }
  }

  return res;
}

function redirectWithSessionCookie(
  request: NextRequest,
  url: string,
  sessionValue?: string,
  expires?: Date
) {
  const response = NextResponse.redirect(new URL(url, request.url));
  if (sessionValue && expires) {
    response.cookies.set({
      name: 'session',
      value: sessionValue,
      httpOnly: true,
      secure: shouldUseSecureCookies(),
      sameSite: 'lax',
      expires
    });
  }
  return response;
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
  runtime: 'nodejs'
};

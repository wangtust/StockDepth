import { z } from 'zod';
import { ActivityType, type User } from '@core/db/schema';
import { NextResponse } from '../http';
import { setSession, clearSession } from '../auth';
import { logActivity } from '../services/activity';
import { enforceRateLimit } from '../rate-limit';
import { clientIp } from '../ip';
import { requireUser, optionalUser, ensureTrustedOriginOrThrow } from '../guards';
import { parseBody } from '../validate';
import { authenticate, signUpAccount, publicUser } from '../services/authentication';
import { issueSignupCode } from '@core/server/signup-email';
import { checkoutSessionUrl } from '../services/stripe';

export { clientIp } from '../ip';
export { publicUser } from '../services/authentication';

const signInSchema = z.object({
  email: z.string().email().min(3).max(255),
  password: z.string().min(8).max(100),
  redirect: z.string().max(200).optional(),
  packId: z.string().max(60).optional()
});

const SIGN_IN_LIMIT = { name: 'sign-in', windowMs: 60_000, max: 60, globalMax: 600 } as const;
const SIGN_UP_LIMIT = { name: 'sign-up', windowMs: 60_000, max: 30, globalMax: 300 } as const;

/** Frozen checkout-redirect branch shared by sign-in and sign-up. */
async function checkoutResponse(user: User, packId?: string): Promise<Response> {
  const url = await checkoutSessionUrl(user, String(packId || ''));
  if (!url) return NextResponse.json({ error: 'Checkout is unavailable.' }, { status: 400 });
  return NextResponse.json({ stripeUrl: url });
}

export async function signIn(request: Request): Promise<Response> {
  ensureTrustedOriginOrThrow(request);
  enforceRateLimit(SIGN_IN_LIMIT, clientIp(request));
  const { email, password, redirect, packId } = await parseBody(signInSchema, request, {
    message: 'Invalid sign-in request.'
  });

  const user = await authenticate(email, password);
  if (!user) {
    // Frozen shape: 401 carries the submitted email for form rehydration.
    return NextResponse.json({ error: 'Invalid email or password. Please try again.', email }, { status: 401 });
  }

  await Promise.all([
    setSession(user),
    logActivity(user.id, ActivityType.SIGN_IN, clientIp(request))
  ]);

  if (redirect === 'checkout') {
    return checkoutResponse(user, packId);
  }

  return NextResponse.json({ redirect: user.role === 'admin' || user.role === 'super_admin' ? '/admin' : '/dashboard' });
}

const signUpSchema = z.object({
  email: z.string().trim().email().max(255).transform(value => value.toLowerCase()),
  verificationCode: z.string().regex(/^\d{6}$/, 'Enter the 6-digit email verification code.'),
  password: z.string().min(8).max(100),
  inviteCode: z.string().optional(),
  redirect: z.string().max(200).optional(),
  packId: z.string().max(60).optional()
});

export async function signUp(request: Request): Promise<Response> {
  ensureTrustedOriginOrThrow(request);
  enforceRateLimit(SIGN_UP_LIMIT, clientIp(request));
  // Frozen form-style wire: validation failures render as 200 + { error },
  // not 400, so this route parses explicitly instead of via parseBody.
  const raw = await request.json().catch(() => null);
  const parsed = signUpSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message });
  }
  const { email } = parsed.data;

  const result = await signUpAccount({
    email: parsed.data.email,
    password: parsed.data.password,
    verificationCode: parsed.data.verificationCode,
    inviteCode: parsed.data.inviteCode
  });

  if (result.status === 'failed') {
    return NextResponse.json({ error: result.message, email });
  }

  await setSession(result.user);

  if (parsed.data.redirect === 'checkout') {
    return checkoutResponse(result.user, parsed.data.packId);
  }

  return NextResponse.json({ redirect: '/dashboard' });
}

export async function signOut(request: Request): Promise<Response> {
  const user = await requireUser();
  await logActivity(user.id, ActivityType.SIGN_OUT, clientIp(request));
  clearSession();
  return NextResponse.json({ ok: true });
}

export async function session(): Promise<Response> {
  const user = await optionalUser();
  if (!user) return NextResponse.json(null);
  return NextResponse.json(await publicUser(user));
}

const signupCodeSchema = z.object({
  email: z.string().trim().email().max(255).transform(value => value.toLowerCase())
});

export async function signupCode(request: Request): Promise<Response> {
  // Stricter origin policy for mail-sending endpoint (frozen): the Origin host
  // must be the proxied host, an explicit x-forwarded-host, or BASE_URL.
  const origin = request.headers.get('origin');
  const allowed = new Set<string>();
  const forwardedHost = request.headers.get('x-forwarded-host');
  if (forwardedHost) allowed.add(forwardedHost);
  const host = request.headers.get('host');
  if (host) allowed.add(host);
  if (process.env.BASE_URL) {
    try {
      allowed.add(new URL(process.env.BASE_URL).host);
    } catch {}
  }
  try {
    if (!origin || !allowed.has(new URL(origin).host)) {
      return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }
  const raw = await request.text();
  if (raw.length > 2048) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  let parsed;
  try {
    parsed = signupCodeSchema.safeParse(JSON.parse(raw));
  } catch {
    return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
  }
  if (!parsed.success) return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
  try {
    const result = await issueSignupCode(parsed.data.email, clientIp(request));
    return NextResponse.json(result, {
      status: result.error ? ('rateLimited' in result && result.rateLimited ? 429 : 503) : 200,
      headers: { 'Cache-Control': 'no-store' }
    });
  } catch {
    return NextResponse.json({ error: 'Email verification is temporarily unavailable.' }, { status: 503 });
  }
}
import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@core/db/drizzle';
import {
  users,
  activityLogs,
  ActivityType,
  type User
} from '@core/db/schema';
import { ensureUserInviteCode } from '@core/referrals/invite-codes';
import { NextResponse, ensureTrustedOrigin } from '../http';
import { getUser, setSession, clearSession } from '../auth';
import { comparePasswords, hashPassword } from '../passwords';
import { logActivity } from '../services/activity';
import { enforceRateLimit } from '../rate-limit';
import { clientIp } from '../ip';
import { log } from '../logger';
import { consumeSignupCode } from '@core/server/signup-email';
import { issueSignupCode } from '@core/server/signup-email';
import { lockBillingAccounts, mutateCredits } from '@core/server/credits-ledger';
import { recordInitialCreditGrant } from '@core/server/credits-initial-grant';
import { checkoutSessionUrl } from '../services/stripe';
import {
  generateUniqueInviteCode,
  isValidInviteCode,
  normalizeInviteCode
} from '@core/referrals/invite-codes';

const signInSchema = z.object({
  email: z.string().email().min(3).max(255),
  password: z.string().min(8).max(100),
  redirect: z.string().max(200).optional(),
  packId: z.string().max(60).optional()
});

export async function signIn(request: Request): Promise<Response> {
  const originBlocked = ensureTrustedOrigin(request);
  if (originBlocked) return originBlocked;
  // Brute-force foundation: per-IP sliding window plus a process-wide cap so
  // spoofed forwarding headers cannot reset the per-key bucket.
  enforceRateLimit({ name: 'sign-in', windowMs: 60_000, max: 60, globalMax: 600 }, clientIp(request));
  const raw = await request.json().catch(() => null);
  const parsed = signInSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid sign-in request.' }, { status: 400 });
  }
  const { email, password } = parsed.data;

  const [foundUser] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (!foundUser || foundUser.status !== 'active' || foundUser.deletedAt) {
    return NextResponse.json({ error: 'Invalid email or password. Please try again.', email }, { status: 401 });
  }

  const isPasswordValid = await comparePasswords(password, foundUser.passwordHash);
  if (!isPasswordValid) {
    return NextResponse.json({ error: 'Invalid email or password. Please try again.', email }, { status: 401 });
  }

  await Promise.all([
    setSession(foundUser),
    logActivity(foundUser.id, ActivityType.SIGN_IN, clientIp(request))
  ]);

  if (parsed.data.redirect === 'checkout') {
    const url = await checkoutSessionUrl(foundUser, String(parsed.data.packId || ''));
    if (!url) return NextResponse.json({ error: 'Checkout is unavailable.' }, { status: 400 });
    return NextResponse.json({ stripeUrl: url });
  }

  return NextResponse.json({ redirect: foundUser.role === 'admin' || foundUser.role === 'super_admin' ? '/admin' : '/dashboard' });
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
  const originBlocked = ensureTrustedOrigin(request);
  if (originBlocked) return originBlocked;
  // Account-creation abuse foundation. Email verification codes are already
  // throttled per address in core; this adds an IP-level cap on top.
  enforceRateLimit({ name: 'sign-up', windowMs: 60_000, max: 30, globalMax: 300 }, clientIp(request));
  const raw = await request.json().catch(() => null);
  const parsed = signUpSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message });
  }
  const { email, password } = parsed.data;
  const referralCode = normalizeInviteCode(parsed.data.inviteCode);

  const existingUser = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existingUser.length > 0) {
    return NextResponse.json({ error: 'Failed to create user. Please try again.', email });
  }

  if (referralCode && !isValidInviteCode(referralCode)) {
    return NextResponse.json({ error: 'Invite code must be six letters.', email });
  }

  const referrer = referralCode
    ? (
        await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.inviteCode, referralCode), eq(users.status, 'active'), isNull(users.deletedAt)))
          .limit(1)
      )[0]
    : null;

  if (referralCode && !referrer) {
    return NextResponse.json({ error: 'Invalid invite code.', email });
  }

  const passwordHash = await hashPassword(password);
  const inviteCode = await generateUniqueInviteCode();

  const newUser = {
    email,
    passwordHash,
    inviteCode,
    referredByUserId: referrer?.id ?? null,
    role: 'member'
  };

  let createdUser: User | null;
  let verificationError: string | null;

  try {
    ({ createdUser, verificationError } = await db.transaction(async (tx) => {
      const verificationError = await consumeSignupCode(tx, email, parsed.data.verificationCode);
      if (verificationError) return { createdUser: null, verificationError };
      const [createdUser] = await tx.insert(users).values(newUser).returning();

      if (!createdUser) {
        throw new Error('Failed to create user.');
      }

      await lockBillingAccounts(tx, [createdUser.id, ...(referrer ? [referrer.id] : [])]);
      await recordInitialCreditGrant(tx, createdUser, 'signup_grant');

      await tx.insert(activityLogs).values({
        userId: createdUser.id,
        action: ActivityType.SIGN_UP,
        ipAddress: ''
      });

      if (referrer?.id) {
        await mutateCredits(tx, { userId: referrer.id, amount: 5, reason: 'invite_code_reward', operationKey: `referral-reward:${createdUser.id}`, metadata: { referredUserId: createdUser.id } });

        await tx.insert(activityLogs).values({
          userId: referrer.id,
          action: ActivityType.INVITE_CODE_REWARD,
          ipAddress: ''
        });
      }

      return { createdUser, verificationError: null };
    }));
  } catch (error) {
    log('error', 'signup_transaction_failed', { error });
    return NextResponse.json({ error: 'Failed to create user. Please try again.', email });
  }

  if (verificationError || !createdUser) {
    return NextResponse.json({ error: verificationError || 'Verification failed.', email });
  }
  await setSession(createdUser);

  if (parsed.data.redirect === 'checkout') {
    const url = await checkoutSessionUrl(createdUser, String(parsed.data.packId || ''));
    if (!url) return NextResponse.json({ error: 'Checkout is unavailable.' }, { status: 400 });
    return NextResponse.json({ stripeUrl: url });
  }

  return NextResponse.json({ redirect: '/dashboard' });
}

export async function signOut(request: Request): Promise<Response> {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  await logActivity(user.id, ActivityType.SIGN_OUT, clientIp(request));
  clearSession();
  return NextResponse.json({ ok: true });
}

export async function session(request: Request): Promise<Response> {
  const user = await getUser();
  if (!user) return NextResponse.json(null);
  return NextResponse.json(await publicUser(user));
}

export async function publicUser(user: NonNullable<Awaited<ReturnType<typeof getUser>>>) {
  const inviteCode = user.inviteCode || (await ensureUserInviteCode(user.id));
  const { passwordHash, ...publicFields } = user;
  return { ...publicFields, inviteCode };
}

const signupCodeSchema = z.object({
  email: z.string().trim().email().max(255).transform(value => value.toLowerCase())
});

export async function signupCode(request: Request): Promise<Response> {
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

export { clientIp } from '../ip';

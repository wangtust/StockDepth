import { getUser, setSession } from '@/auth';
import { NextResponse } from '@/http';
import {
  applyCreditPurchaseFromCheckoutSession,
  getStripe,
  getAppBaseUrl,
  isStripeConfigured
} from '@/services/stripe';
import { log } from '@/logger';
import { db } from '@core/db/drizzle';
import { users } from '@core/db/schema';
import { eq } from 'drizzle-orm';

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const sessionId = searchParams.get('session_id');

  if (!sessionId) {
    return NextResponse.redirect(new URL('/pricing', getAppBaseUrl()));
  }

  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId, {
      expand: ['customer'],
    });

    await applyCreditPurchaseFromCheckoutSession(session);

    const userId = session.client_reference_id;
    if (!userId) {
      throw new Error("No user ID found in session's client_reference_id.");
    }

    const user = await db
      .select()
      .from(users)
      .where(eq(users.id, Number(userId)))
      .limit(1);

    if (user.length === 0) {
      throw new Error('User not found in database.');
    }

    await setSession(user[0]);
    return NextResponse.redirect(new URL('/dashboard/analysis?credits=added', getAppBaseUrl()));
  } catch (error) {
    log('error', 'stripe_checkout_success_handler_failed', { error });
    return NextResponse.redirect(new URL('/pricing?checkout=error', getAppBaseUrl()));
  }
}

export async function POST(request: Request): Promise<Response> {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  // Degraded mode: without payment configuration return a clear 503 instead
  // of attempting provider calls (the backend must boot and serve everything
  // else without Stripe keys).
  if (!isStripeConfigured()) {
    return NextResponse.json({ error: 'Payments are not configured.' }, { status: 503 });
  }
  const body = await request.json().catch(() => null) as { packId?: string } | null;
  const packId = String(body?.packId || '');
  const { checkoutSessionUrl } = await import('@/services/stripe');
  const url = await checkoutSessionUrl(user, packId);
  if (!url) return NextResponse.json({ error: 'Checkout is unavailable.' }, { status: 400 });
  return NextResponse.json({ url });
}

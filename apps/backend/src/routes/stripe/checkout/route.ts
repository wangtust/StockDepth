import { getUser, setSession } from '@/auth';
import { NextResponse } from '@/http';
import {
  applyCreditPurchaseFromCheckoutSession,
  getAppBaseUrl,
  stripe
} from '@/services/stripe';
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
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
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
    console.error('Error handling successful checkout:', error);
    return NextResponse.redirect(new URL('/pricing?checkout=error', getAppBaseUrl()));
  }
}

export async function POST(request: Request): Promise<Response> {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => null) as { packId?: string } | null;
  const packId = String(body?.packId || '');
  const { checkoutSessionUrl } = await import('@/services/stripe');
  const url = await checkoutSessionUrl(user, packId);
  if (!url) return NextResponse.json({ error: 'Checkout is unavailable.' }, { status: 400 });
  return NextResponse.json({ url });
}

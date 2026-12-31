import Stripe from 'stripe';
import {
  applyCreditPurchaseFromCheckoutSession,
  getStripe,
  handleSubscriptionChange,
  isStripeConfigured
} from '@/services/stripe';
import { NextResponse } from '@/http';
import { log } from '@/logger';

export async function POST(request: Request) {
  // Degraded mode: unconfigured payments answer 503 (Stripe retries later)
  // instead of failing signature verification with a misleading 400.
  if (!isStripeConfigured() || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Payments are not configured.' }, { status: 503 });
  }
  const payload = await request.text();
  const signature = request.headers.get('stripe-signature') as string;

  let event: Stripe.Event;

  try {
    event = getStripe().webhooks.constructEvent(payload, signature, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    log('warn', 'stripe_webhook_signature_failed', { error: err });
    return NextResponse.json(
      { error: 'Webhook signature verification failed.' },
      { status: 400 }
    );
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      await applyCreditPurchaseFromCheckoutSession(session);
      break;
    }
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      const subscription = event.data.object as Stripe.Subscription;
      await handleSubscriptionChange(subscription);
      break;
    default:
      log('info', 'stripe_webhook_event_unhandled', { type: event.type });
  }

  return NextResponse.json({ received: true });
}

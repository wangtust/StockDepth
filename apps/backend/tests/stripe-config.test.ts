import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getStripe, isStripeConfigured } from '../src/services/stripe';

const ORIGINAL_KEY = process.env.STRIPE_SECRET_KEY;

function withKey(key: string | undefined, fn: () => void): void {
  if (key === undefined) delete process.env.STRIPE_SECRET_KEY;
  else process.env.STRIPE_SECRET_KEY = key;
  try {
    fn();
  } finally {
    if (ORIGINAL_KEY === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = ORIGINAL_KEY;
  }
}

// Importing this module must not throw when Stripe is unconfigured — the
// client is lazy (the old top-level `new Stripe(undefined)` crashed backend
// startup in environments without payment keys).
test('module loads and reports unconfigured state without a key', () => {
  withKey(undefined, () => {
    assert.equal(isStripeConfigured(), false);
    assert.throws(() => getStripe(), /Stripe is not configured/);
  });
});

test('placeholder and non-secret keys count as unconfigured', () => {
  withKey('sk_live_placeholder', () => assert.equal(isStripeConfigured(), false));
  withKey('not-a-stripe-key', () => assert.equal(isStripeConfigured(), false));
  withKey('', () => assert.equal(isStripeConfigured(), false));
});

test('a real-shaped key configures the client lazily without network access', () => {
  withKey('sk_test_synthetic000', () => {
    assert.equal(isStripeConfigured(), true);
    const client = getStripe();
    assert.ok(client);
    // Same instance on repeat calls (lazy singleton).
    assert.equal(getStripe(), client);
  });
});
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enforceRateLimit, resetRateLimits } from '../src/rate-limit';
import { AppError } from '../src/errors';

const policy = { name: 'test', windowMs: 1000, max: 3 };

test('allows up to max hits then rate limits', () => {
  resetRateLimits();
  for (let i = 0; i < 3; i++) {
    const verdict = enforceRateLimit(policy, 'ip-a');
    assert.equal(verdict.allowed, true);
  }
  assert.throws(
    () => enforceRateLimit(policy, 'ip-a'),
    (error: unknown) => error instanceof AppError && error.status === 429
  );
  resetRateLimits();
});

test('keys are isolated per client', () => {
  resetRateLimits();
  enforceRateLimit(policy, 'ip-a');
  enforceRateLimit(policy, 'ip-a');
  enforceRateLimit(policy, 'ip-a');
  // ip-b has its own budget.
  assert.equal(enforceRateLimit(policy, 'ip-b').allowed, true);
  assert.throws(() => enforceRateLimit(policy, 'ip-a'), AppError);
  resetRateLimits();
});

test('policies have independent per-key and global budgets', () => {
  resetRateLimits();
  const a = { name: 'a', windowMs: 1000, max: 2 };
  const b = { name: 'b', windowMs: 1000, max: 2, globalMax: 2 };
  enforceRateLimit(a, 'shared');
  enforceRateLimit(a, 'shared');
  // Policy a exhausted; policy b unaffected by a's per-key budget.
  assert.throws(() => enforceRateLimit(a, 'shared'), AppError);
  assert.equal(enforceRateLimit(b, 'shared').allowed, true);
  // b's global cap is now reached (1 of 2 used by the call above).
  assert.equal(enforceRateLimit(b, 'other').allowed, true);
  assert.throws(() => enforceRateLimit(b, 'third'), AppError);
  resetRateLimits();
});

test('rate limited error carries Retry-After header and frozen body message', () => {
  resetRateLimits();
  const short = { name: 'short-ra', windowMs: 1000, max: 1 };
  enforceRateLimit(short, 'ip-x');
  try {
    enforceRateLimit(short, 'ip-x');
    assert.fail('expected throw');
  } catch (error) {
    assert.ok(error instanceof AppError);
    assert.equal(error.status, 429);
    assert.equal(error.message, 'Too many requests');
    // 1000ms window → Retry-After rounds up to 1s.
    assert.equal(error.headers?.['Retry-After'], '1');
    assert.equal(error.headers?.['Cache-Control'], 'no-store');
  }
  resetRateLimits();
});

test('window rolls over after windowMs', async () => {
  resetRateLimits();
  const short = { name: 'short', windowMs: 60, max: 1 };
  enforceRateLimit(short, 'ip');
  assert.throws(() => enforceRateLimit(short, 'ip'), AppError);
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(enforceRateLimit(short, 'ip').allowed, true);
  resetRateLimits();
});
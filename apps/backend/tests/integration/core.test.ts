import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestBackend, type TestBackend } from './harness';

// Characterization of the cross-cutting foundation: health, error shape,
// request-id, body limit, security headers, and rate limiting. These assertions
// pin the frozen wire behavior so the Phase 2 refactor cannot silently change it.

let be: TestBackend;
before(async () => { be = await startTestBackend(); });
after(async () => { await be.cleanup(); });

test('GET /api/health returns { ok:true } with request-id and nosniff headers', async () => {
  const res = await be.req('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.match(res.headers.get('x-request-id') ?? '', /^[0-9a-f-]{36}$/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('GET /api/health/ready pings the database', async () => {
  const res = await be.req('/api/health/ready');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('unknown route returns JSON 404 { error }', async () => {
  const res = await be.req('/api/definitely-not-a-route');
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Not found' });
});

test('safe inbound x-request-id is echoed; unsafe value is replaced', async () => {
  const echoed = await be.req('/api/health', { headers: { 'x-request-id': 'trace_abc-123.x' } });
  assert.equal(echoed.headers.get('x-request-id'), 'trace_abc-123.x');
  const replaced = await be.req('/api/health', { headers: { 'x-request-id': 'x'.repeat(200) } });
  assert.match(replaced.headers.get('x-request-id') ?? '', /^[0-9a-f-]{36}$/);
});

test('oversized body is rejected with 413 { error }', async () => {
  // Exceeds the 1MB STOCKDEPTH_MAX_BODY_BYTES limit set in the harness env.
  const res = await be.req('/api/auth/sign-in', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'a'.repeat(1_100_000), password: 'wrongwrong12' })
  });
  assert.equal(res.status, 413);
  assert.deepEqual(await res.json(), { error: 'Request body too large' });
});

test('rate limited sign-in returns 429 with Retry-After and frozen body', async () => {
  // Exhaust the 60/min per-IP sign-in budget using nonexistent emails (fast 401s).
  let last: Response | undefined;
  for (let i = 0; i < 61; i++) {
    last = await be.req('/api/auth/sign-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `nobody-${i}@example.com`, password: 'wrongwrong12' })
    });
  }
  assert.ok(last);
  assert.equal(last.status, 429);
  assert.equal(last.headers.get('retry-after'), '60');
  assert.deepEqual(await last.json(), { error: 'Too many requests' });
});
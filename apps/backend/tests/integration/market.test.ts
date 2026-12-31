import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestBackend, seedInstrument, seedPriceSnapshot, type TestBackend } from './harness';

// Characterization of the market domain: catalogue list/detail, the decisions
// chart query, and the admin-only sync toggle. Instruments are seeded via SQL.

let be: TestBackend;
let memberClient: Awaited<ReturnType<TestBackend['login']>>;
let adminClient: Awaited<ReturnType<TestBackend['login']>>;
before(async () => {
  be = await startTestBackend();
  memberClient = await be.login(be.member.email, be.member.password);
  adminClient = await be.login(be.admin.email, be.admin.password);
});
after(async () => { await be.cleanup(); });

test('anonymous market access is rejected with 401', async () => {
  assert.equal((await be.req('/api/market/instruments')).status, 401);
  assert.equal((await be.req('/api/market/instruments/1')).status, 401);
  assert.equal((await be.req('/api/market/instruments/1/decisions')).status, 401);
});

test('GET /api/market/instruments lists seeded instruments', async () => {
  const id = await seedInstrument(be.sql, { symbol: 'MSFT', exchange: 'NASDAQ' });
  const res = await memberClient.req('/api/market/instruments?q=MSFT');
  assert.equal(res.status, 200);
  const body = await res.json() as { instruments: { id: number; symbol: string }[]; nextCursor: unknown };
  assert.ok(Array.isArray(body.instruments));
  assert.ok(body.instruments.some((i) => i.id === id && i.symbol === 'MSFT'));
  // Default (no include) must NOT carry latestQuote — frozen baseline shape.
  assert.ok(!('latestQuote' in body.instruments.find((i) => i.id === id)!));
});

test('GET /api/market/instruments?include=quote attaches latestQuote (additive, batched)', async () => {
  const id = await seedInstrument(be.sql, { symbol: 'QUOTED', exchange: 'NASDAQ' });
  await seedPriceSnapshot(be.sql, id, '123.45', 'USD', 'yahoo');
  const res = await memberClient.req('/api/market/instruments?q=QUOTED&include=quote');
  assert.equal(res.status, 200);
  const body = await res.json() as { instruments: { id: number; latestQuote?: { source: string; currency: string; price: string } | null }[] };
  const item = body.instruments.find((i) => i.id === id);
  assert.ok(item);
  assert.ok(item.latestQuote, 'latestQuote must be present with include=quote');
  assert.equal(item.latestQuote!.source, 'yahoo');
  assert.equal(item.latestQuote!.currency, 'USD');
  assert.ok('price' in item.latestQuote!);
});

test('GET /api/market/instruments?include=quote leaves quote-less instruments with null latestQuote', async () => {
  const id = await seedInstrument(be.sql, { symbol: 'NOQUOTE', exchange: 'NASDAQ' });
  const res = await memberClient.req('/api/market/instruments?q=NOQUOTE&include=quote');
  assert.equal(res.status, 200);
  const body = await res.json() as { instruments: { id: number; latestQuote?: unknown }[] };
  const item = body.instruments.find((i) => i.id === id);
  assert.ok(item);
  assert.equal(item.latestQuote, null);
});

test('GET instruments detail: 404 for missing, 200 shape for seeded', async () => {
  assert.equal((await memberClient.req('/api/market/instruments/999999')).status, 404);
  const id = await seedInstrument(be.sql, { symbol: 'GOOG', exchange: 'NASDAQ', currency: 'USD' });
  const res = await memberClient.req(`/api/market/instruments/${id}`);
  assert.equal(res.status, 200);
  const body = await res.json() as { instrument: { id: number }; latestQuote: unknown; dailyPrices: unknown[]; sync: unknown[] };
  assert.equal(body.instrument.id, id);
  assert.ok('latestQuote' in body);
  assert.ok(Array.isArray(body.dailyPrices));
  assert.ok(Array.isArray(body.sync));
});

test('GET instruments detail rejects invalid query with 400 Invalid query', async () => {
  const badLimit = await memberClient.req('/api/market/instruments/1?limit=999');
  assert.equal(badLimit.status, 400);
  assert.deepEqual(await badLimit.json(), { error: 'Invalid query' });
  const badId = await memberClient.req('/api/market/instruments/abc');
  assert.equal(badId.status, 400);
});

test('GET decisions: 404 missing, 200 shape for seeded, validation errors', async () => {
  assert.equal((await memberClient.req('/api/market/instruments/999999/decisions')).status, 404);

  const id = await seedInstrument(be.sql, { symbol: 'TSLA', exchange: 'NASDAQ', currency: 'USD', timezone: 'America/New_York' });
  const res = await memberClient.req(`/api/market/instruments/${id}/decisions`);
  assert.equal(res.status, 200);
  const body = await res.json() as { prices: unknown[]; decisions: unknown[]; source: unknown; adjusted: boolean; currency: string; timezone: string; from: string; to: string };
  assert.ok(Array.isArray(body.prices));
  assert.ok(Array.isArray(body.decisions));
  assert.equal(body.adjusted, false);
  assert.equal(body.currency, 'USD');
  assert.equal(res.headers.get('cache-control'), 'private, no-store');

  const badBasis = await memberClient.req(`/api/market/instruments/${id}/decisions?basis=sideways`);
  assert.equal(badBasis.status, 400);
  assert.deepEqual(await badBasis.json(), { error: 'Invalid date basis' });

  const badRange = await memberClient.req(`/api/market/instruments/${id}/decisions?from=2026-12-31&to=2020-01-01`);
  assert.equal(badRange.status, 400);
  assert.deepEqual(await badRange.json(), { error: 'Invalid range (maximum 10 years)' });
});

test('PATCH sync: anonymous 401, member 403, admin validation/404/success', async () => {
  const anon = await be.req('/api/market/instruments/1/sync', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"enabled":false}' });
  assert.equal(anon.status, 401);

  const member = await memberClient.req('/api/market/instruments/1/sync', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"enabled":false}' });
  assert.equal(member.status, 403);
  assert.deepEqual(await member.json(), { error: 'Forbidden' });

  const id = await seedInstrument(be.sql, { symbol: 'META', exchange: 'NASDAQ' });
  const badBody = await adminClient.req(`/api/market/instruments/${id}/sync`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"enabled":"yes"}' });
  assert.equal(badBody.status, 400);
  assert.deepEqual(await badBody.json(), { error: 'Invalid request' });

  const missing = await adminClient.req('/api/market/instruments/999999/sync', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"enabled":false}' });
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'Not found' });

  const ok = await adminClient.req(`/api/market/instruments/${id}/sync`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"enabled":false}' });
  assert.equal(ok.status, 200);
  const okBody = await ok.json() as { id: number; enabled: boolean };
  assert.equal(okBody.id, id);
  assert.equal(okBody.enabled, false);
});
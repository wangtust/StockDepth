import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestBackend, type TestBackend } from './harness';

// Characterization of the paper domain. Portfolio/watchlist/settings are driven
// through the API (sequential tests share a member portfolio). The trade/decision
// execution happy paths live in @core and are exercised by the core integration
// suites; here we pin the HTTP wire, validation, and error-mapping behavior
// (including P-09 portfolio errors and the trades malformed-body → 400 quirk).

let be: TestBackend;
let memberClient: Awaited<ReturnType<TestBackend['login']>>;
let portfolioId = 0;
before(async () => {
  be = await startTestBackend();
  memberClient = await be.login(be.member.email, be.member.password);
});
after(async () => { await be.cleanup(); });

const json = (res: Response) => res.json();
const post = (path: string, body: unknown) =>
  memberClient.req(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('GET /api/paper anonymous → 401 with cache-control (timing.headers preserved)', async () => {
  const res = await be.req('/api/paper');
  assert.equal(res.status, 401);
  assert.deepEqual(await json(res), { error: 'Unauthorized' });
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
});

test('GET /api/paper with no portfolio → credits + empty collections', async () => {
  const res = await memberClient.req('/api/paper');
  assert.equal(res.status, 200);
  const body = await json(res) as { credits: number; positions: unknown[]; trades: unknown[]; analysisRuns: unknown[] };
  assert.equal(body.credits, 100);
  assert.deepEqual(body.positions, []);
  assert.deepEqual(body.trades, []);
  assert.deepEqual(body.analysisRuns, []);
});

test('POST /api/paper/portfolio creates, then resets an unused portfolio', async () => {
  const created = await post('/api/paper/portfolio', { initialCash: 10000 });
  assert.equal(created.status, 201);
  const createdBody = await json(created) as { portfolio: { id: number; name: string; initialCashCents: number; cashCents: number } };
  assert.equal(createdBody.portfolio.name, 'Paper Portfolio');
  assert.equal(createdBody.portfolio.initialCashCents, 1000000);
  portfolioId = createdBody.portfolio.id;

  // Re-creating with no trading history resets the portfolio (201, not 409).
  const reset = await post('/api/paper/portfolio', { initialCash: 20000 });
  assert.equal(reset.status, 201);
  const resetBody = await json(reset) as { portfolio: { id: number; cashCents: number } };
  assert.equal(resetBody.portfolio.id, portfolioId);
  assert.equal(resetBody.portfolio.cashCents, 2000000);
});

test('GET /api/paper now includes the portfolio', async () => {
  const res = await memberClient.req('/api/paper');
  assert.equal(res.status, 200);
  const body = await json(res) as { portfolio: { id: number } | null };
  assert.ok(body.portfolio);
  assert.equal(body.portfolio!.id, portfolioId);
});

test('POST /api/paper/portfolio invalid input → 400', async () => {
  const res = await post('/api/paper/portfolio', { initialCash: -5 });
  assert.equal(res.status, 400);
  assert.equal(typeof (await json(res) as { error: string }).error, 'string');
});

test('PATCH settings: valid → 200, missing → 404, invalid → 400', async () => {
  const ok = await memberClient.req('/api/paper/portfolio/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ portfolioId, autoTradeEnabled: true }) });
  assert.equal(ok.status, 200);
  const okBody = await json(ok) as { portfolio: { autoTradeEnabled: boolean } };
  assert.equal(okBody.portfolio.autoTradeEnabled, true);

  const missing = await memberClient.req('/api/paper/portfolio/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ portfolioId: 999999, autoTradeEnabled: true }) });
  assert.equal(missing.status, 404);
  assert.deepEqual(await json(missing), { error: 'Portfolio not found.' });

  const invalid = await memberClient.req('/api/paper/portfolio/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(invalid.status, 400);
});

test('watchlist: add → 201, upsert duplicate → 201, invalid → 400', async () => {
  const added = await post('/api/paper/watchlist', { ticker: 'aapl', market: 'NASDAQ' });
  assert.equal(added.status, 201);
  const addedBody = await json(added) as { item: { id: number; ticker: string; isActive: boolean } };
  assert.equal(addedBody.item.ticker, 'AAPL');
  assert.equal(addedBody.item.isActive, true);

  const dup = await post('/api/paper/watchlist', { ticker: 'AAPL' });
  assert.equal(dup.status, 201);

  const invalid = await post('/api/paper/watchlist', {});
  assert.equal(invalid.status, 400);

  // delete invalid id → 400; delete missing → 404; delete owned → 200 (deactivate).
  const badId = await memberClient.req('/api/paper/watchlist?id=abc', { method: 'DELETE' });
  assert.equal(badId.status, 400);
  assert.deepEqual(await json(badId), { error: 'Invalid watchlist item.' });

  const missing = await memberClient.req('/api/paper/watchlist?id=999999', { method: 'DELETE' });
  assert.equal(missing.status, 404);
  assert.deepEqual(await json(missing), { error: 'Not found' });

  const removed = await memberClient.req(`/api/paper/watchlist?id=${addedBody.item.id}`, { method: 'DELETE' });
  assert.equal(removed.status, 200);
  const removedBody = await json(removed) as { item: { isActive: boolean } };
  assert.equal(removedBody.item.isActive, false);
});

test('POST /api/paper/analyze: invalid → 400, no model config → 400', async () => {
  const invalid = await post('/api/paper/analyze', { portfolioId, watchlistItemIds: [1], depth: 2 });
  assert.equal(invalid.status, 400);

  const noModel = await post('/api/paper/analyze', { portfolioId, watchlistItemIds: [1], depth: 1 });
  assert.equal(noModel.status, 400);
  assert.deepEqual(await json(noModel), { error: 'No active model config is available. Please ask an admin to configure a model.' });
});

test('POST /api/paper/trades: invalid → 400, malformed body → 400 Trade failed.', async () => {
  const invalid = await post('/api/paper/trades', {});
  assert.equal(invalid.status, 400);

  const malformed = await memberClient.req('/api/paper/trades', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not valid json' });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await json(malformed), { error: 'Trade failed.' });
});

test('POST /api/paper/decisions/:id/execute: invalid id → 400 Invalid decision.', async () => {
  const res = await memberClient.req('/api/paper/decisions/abc/execute', { method: 'POST' });
  assert.equal(res.status, 400);
  assert.deepEqual(await json(res), { error: 'Invalid decision.' });
});

test('paper mutations reject anonymous with 401', async () => {
  for (const [path, method] of [['/api/paper/portfolio', 'POST'], ['/api/paper/portfolio/settings', 'PATCH'], ['/api/paper/trades', 'POST'], ['/api/paper/watchlist', 'POST'], ['/api/paper/analyze', 'POST']] as const) {
    const res = await be.req(path, { method, headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(res.status, 401, `${method} ${path} should be 401`);
  }
});
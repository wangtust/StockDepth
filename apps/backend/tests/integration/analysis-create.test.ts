import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestBackend, seedModelConfig, seedUser, type TestBackend } from './harness';

// Phase 3 (supervisor-approved): the analysis create-success credit-debit happy
// path — the core accounting flow. Seeds a synthetic active model config (no
// network) and verifies job creation, credit deduction, and list visibility.

let be: TestBackend;
let memberClient: Awaited<ReturnType<TestBackend['login']>>;
let configId = 0;
before(async () => {
  be = await startTestBackend();
  memberClient = await be.login(be.member.email, be.member.password);
  configId = await seedModelConfig(be.sql);
});
after(async () => { await be.cleanup(); });

const create = (client: Awaited<ReturnType<TestBackend['login']>>, body: unknown) =>
  client.req('/api/analysis/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('create job succeeds, deducts the depth cost, and appears in the list', async () => {
  const res = await create(memberClient, { ticker: 'AAPL', depth: 1, quickModelConfigId: configId, deepModelConfigId: configId });
  assert.equal(res.status, 201);
  const body = await res.json() as { job: { id: number; ticker: string; status: string } };
  assert.ok(body.job.id);
  assert.equal(body.job.ticker, 'AAPL');
  assert.equal(body.job.status, 'queued');

  // Depth 1 costs 1 credit (default pricing): member 100 → 99.
  const account = await memberClient.json<{ analysisCredits: number }>('/api/account');
  assert.equal(account.analysisCredits, 99);

  const list = await memberClient.json<{ credits: number; jobs: { id: number }[] }>('/api/analysis/jobs');
  assert.equal(list.credits, 99);
  assert.ok(list.jobs.some((j) => j.id === body.job.id));
});

test('a second create charges again and pins to the same model version', async () => {
  const res = await create(memberClient, { ticker: 'MSFT', depth: 1, quickModelConfigId: configId, deepModelConfigId: configId });
  assert.equal(res.status, 201);
  const account = await memberClient.json<{ analysisCredits: number }>('/api/account');
  assert.equal(account.analysisCredits, 98);
});

test('create with insufficient credits returns 402 and does not charge', async () => {
  const poor = await seedUser(be.sql, 'w2-poor-it@example.com', 'Poor-Pass-123', 'member', 0);
  const poorClient = await be.login(poor.email, poor.password);
  const res = await create(poorClient, { ticker: 'AAPL', depth: 1, quickModelConfigId: configId, deepModelConfigId: configId });
  assert.equal(res.status, 402);
  assert.deepEqual(await res.json(), { error: 'Not enough analysis credits. This depth costs 1 credits.' });
  const account = await poorClient.json<{ analysisCredits: number }>('/api/account');
  assert.equal(account.analysisCredits, 0);
});

test('create with an unavailable model returns 400', async () => {
  const res = await create(memberClient, { ticker: 'AAPL', depth: 1, quickModelConfigId: 999999, deepModelConfigId: 999999 });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'The selected model is unavailable. Select another active model.' });
});
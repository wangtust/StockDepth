import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestBackend, seedJob, seedModelConfig, seedUser, type TestBackend } from './harness';

// Characterization of the admin MUTATION endpoints (sub-batch 2). The admin
// mutation wire is form-style: 200 + { success } or { error } (the frontend
// server actions read result.success/.error). Guard failures are 403; an
// unexpected throw is 500 'The request could not be completed.'. Model-config
// create/update happy paths spawn a Python probe (testModelConnection) and are
// not exercised here — only their pre-probe validation path.

let be: TestBackend;
let superClient: Awaited<ReturnType<TestBackend['login']>>;
before(async () => {
  be = await startTestBackend();
  superClient = await be.login(be.admin.email, be.admin.password);
});
after(async () => { await be.cleanup(); });

const form = (params: Record<string, string>) => {
  const usp = new URLSearchParams(params);
  return { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: usp.toString() };
};
const post = (client: Awaited<ReturnType<TestBackend['login']>>, path: string, params: Record<string, string>, method = 'POST') =>
  client.req(path, { method, ...form(params) });

const MUTATION_PATHS: [string, string][] = [
  ['/api/admin/users/status', 'PATCH'],
  ['/api/admin/users/role', 'PATCH'],
  ['/api/admin/accounts/credits', 'POST'],
  ['/api/admin/jobs/retry', 'POST'],
  ['/api/admin/jobs/cancel', 'POST'],
  ['/api/admin/pricing', 'PUT'],
  ['/api/admin/system/concurrency', 'PUT'],
  ['/api/admin/model-configs', 'POST']
];

test('anonymous admin mutations are rejected with 403', async () => {
  for (const [path, method] of MUTATION_PATHS) {
    const res = await be.req(path, { method, ...form({}) });
    assert.equal(res.status, 403, `${method} ${path} anon should be 403`);
    assert.deepEqual(await res.json(), { error: 'Forbidden' });
  }
});

test('non-admin (member) mutations are rejected with 403, including role change', async () => {
  const memberClient = await be.login(be.member.email, be.member.password);
  for (const [path, method] of MUTATION_PATHS) {
    const res = await memberClient.req(path, { method, ...form({}) });
    assert.equal(res.status, 403, `${method} ${path} member should be 403`);
  }
});

test('a non-super admin is rejected from the role-change endpoint with 403', async () => {
  const adminUser = await seedUser(be.sql, 'w2-admin2-it@example.com', 'Admin-Pass-123', 'admin', 50);
  const adminClient = await be.login(adminUser.email, adminUser.password);
  const res = await post(adminClient, '/api/admin/users/role', { userId: String(be.member.id), role: 'admin' }, 'PATCH');
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: 'Forbidden' });
});

test('createModelConfig with invalid form data → 200 + { error } (validation, pre-probe)', async () => {
  const res = await post(superClient, '/api/admin/model-configs', {});
  assert.equal(res.status, 200);
  const body = await res.json() as { error?: string };
  assert.equal(typeof body.error, 'string');
  assert.ok(body.error!.length > 0);
});

test('setUserStatus with a missing userId → 500 (frozen .parse → run() fallback)', async () => {
  const res = await post(superClient, '/api/admin/users/status', { status: 'disabled' }, 'PATCH');
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: 'The request could not be completed.' });
});

test('updateAnalysisPricing + concurrency settings succeed (200 { success })', async () => {
  const pricing = await post(superClient, '/api/admin/pricing', { depth1: '2', depth3: '4', depth5: '6' }, 'PUT');
  assert.equal(pricing.status, 200);
  assert.deepEqual(await pricing.json(), { success: 'Analysis pricing updated.' });

  const concurrency = await post(superClient, '/api/admin/system/concurrency', { systemConcurrency: '100', userConcurrency: '3' }, 'PUT');
  assert.equal(concurrency.status, 200);
  assert.deepEqual(await concurrency.json(), { success: 'Analysis concurrency settings updated.' });
});

test('setUserStatus: self-disable → 200 { error }; disabling another → 200 { success }', async () => {
  const self = await post(superClient, '/api/admin/users/status', { userId: String(be.admin.id), status: 'disabled' }, 'PATCH');
  assert.equal(self.status, 200);
  assert.deepEqual(await self.json(), { error: 'You cannot change your own account status.' });

  const target = await seedUser(be.sql, 'w2-target-it@example.com', 'Target-Pass-123', 'member', 50);
  const ok = await post(superClient, '/api/admin/users/status', { userId: String(target.id), status: 'disabled' }, 'PATCH');
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { success: 'User status updated.' });
});

test('setUserRole: super promotes a member → 200 { success }', async () => {
  const target = await seedUser(be.sql, 'w2-promote-it@example.com', 'Promote-Pass-123', 'member', 50);
  const res = await post(superClient, '/api/admin/users/role', { userId: String(target.id), role: 'admin' }, 'PATCH');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { success: 'User role updated.' });
});

test('adjustUserCredits succeeds and moves the balance', async () => {
  const target = await seedUser(be.sql, 'w2-credits-it@example.com', 'Credits-Pass-123', 'member', 50);
  const res = await post(superClient, '/api/admin/accounts/credits', { userId: String(target.id), amount: '5', note: 'test grant' });
  assert.equal(res.status, 200);
  const body = await res.json() as Record<string, unknown>;
  assert.ok('success' in body || 'error' in body);
  const [row] = await be.sql`select analysis_credits from billing_accounts where user_id = ${target.id}`;
  assert.equal(row.analysis_credits, 55);
});

test('retryAnalysisJob: failed → 200 { success }; non-failed → 200 { error }', async () => {
  const failed = await seedJob(be.sql, { userId: be.member.id, status: 'failed' });
  const ok = await post(superClient, '/api/admin/jobs/retry', { jobId: String(failed) });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { success: 'Job queued for retry.' });

  const queued = await seedJob(be.sql, { userId: be.member.id, status: 'queued' });
  const bad = await post(superClient, '/api/admin/jobs/retry', { jobId: String(queued) });
  assert.equal(bad.status, 200);
  assert.deepEqual(await bad.json(), { error: 'Only failed jobs can be retried.' });
});

test('cancelAnalysisJob: queued → 200 { success }; complete → 200 { error }', async () => {
  const queued = await seedJob(be.sql, { userId: be.member.id, status: 'queued' });
  const ok = await post(superClient, '/api/admin/jobs/cancel', { jobId: String(queued) });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { success: 'Job cancelled.' });

  const complete = await seedJob(be.sql, { userId: be.member.id, status: 'complete' });
  const bad = await post(superClient, '/api/admin/jobs/cancel', { jobId: String(complete) });
  assert.equal(bad.status, 200);
  assert.deepEqual(await bad.json(), { error: 'Only queued or running jobs can be cancelled.' });
});

test('deleteModelConfig retires a seeded config with no active jobs → 200 { success }', async () => {
  const configId = await seedModelConfig(be.sql);
  const res = await post(superClient, '/api/admin/model-configs', { configId: String(configId) }, 'DELETE');
  assert.equal(res.status, 200);
  const body = await res.json() as { success?: string };
  assert.equal(typeof body.success, 'string');
});
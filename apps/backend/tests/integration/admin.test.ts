import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestBackend, seedJob, type TestBackend } from './harness';

// Characterization of the admin READ-ONLY data endpoints (sub-batch 1). These
// pin the frozen wire (403 for anonymous AND non-admin — the approved D-03
// semantics — plus 200 shapes and 404 job-detail semantics) before the
// admin-data.ts → services refactor. Machine-derived fields (serviceStatuses)
// are not value-asserted.

let be: TestBackend;
let adminClient: Awaited<ReturnType<TestBackend['login']>>;
before(async () => {
  be = await startTestBackend();
  adminClient = await be.login(be.admin.email, be.admin.password);
});
after(async () => { await be.cleanup(); });

const ADMIN_READ_PATHS = [
  '/api/admin/overview',
  '/api/admin/users',
  '/api/admin/accounts',
  '/api/admin/jobs',
  '/api/admin/jobs/activity',
  '/api/admin/models',
  '/api/admin/system',
  '/api/admin/pricing'
];

test('anonymous admin access is rejected with 403 (frozen D-03)', async () => {
  for (const path of ADMIN_READ_PATHS) {
    const res = await be.req(path);
    assert.equal(res.status, 403, `${path} anon should be 403`);
    assert.deepEqual(await res.json(), { error: 'Forbidden' });
  }
});

test('non-admin (member) admin access is rejected with 403', async () => {
  const memberClient = await be.login(be.member.email, be.member.password);
  for (const path of ADMIN_READ_PATHS) {
    const res = await memberClient.req(path);
    assert.equal(res.status, 403, `${path} member should be 403`);
  }
});

test('admin read-only endpoints return 200 with expected top-level shapes', async () => {
  const overview = await adminClient.json<Record<string, unknown>>('/api/admin/overview');
  assert.ok('userCount' in overview && 'activeUserCount' in overview && 'jobStatusRows' in overview && 'creditRows' in overview && 'recentFailures' in overview && 'recentAuditLogs' in overview);
  // Additive (W1-approved): accountCount = billing-account count (admin+member seeded ≥ 2).
  assert.equal(typeof overview.accountCount, 'number');
  assert.ok((overview.accountCount as number) >= 2);

  const users = await adminClient.json<{ rows: unknown[] }>('/api/admin/users');
  assert.ok(Array.isArray(users.rows));

  const accounts = await adminClient.json<{ rows: unknown[] }>('/api/admin/accounts');
  assert.ok(Array.isArray(accounts.rows));

  const jobs = await adminClient.json<{ rows: unknown[]; nextCursor: unknown }>('/api/admin/jobs');
  assert.ok(Array.isArray(jobs.rows));
  assert.ok('nextCursor' in jobs);

  const models = await adminClient.json<{ configs: unknown[] }>('/api/admin/models');
  assert.ok(Array.isArray(models.configs));

  const pricing = await adminClient.json<{ rows: unknown[] }>('/api/admin/pricing');
  assert.ok(Array.isArray(pricing.rows));

  const system = await adminClient.json<Record<string, unknown>>('/api/admin/system');
  assert.ok('jobStatusRows' in system && 'serviceStatuses' in system && 'concurrencySettings' in system && 'apiPort' in system && 'webPort' in system);

  const activity = await adminClient.req('/api/admin/jobs/activity');
  assert.equal(activity.status, 200);
  const activityBody = await activity.json() as Record<string, unknown>;
  assert.ok('total' in activityBody);
});

test('admin users list supports the q filter', async () => {
  const res = await adminClient.json<{ rows: { email: string }[] }>('/api/admin/users?q=w2-admin-it');
  assert.ok(res.rows.some((u) => u.email === be.admin.email));
});

test('admin job detail: 404 for missing/invalid id, 200 shape for a seeded job', async () => {
  assert.equal((await adminClient.req('/api/admin/jobs/999999')).status, 404);
  assert.equal((await adminClient.req('/api/admin/jobs/abc')).status, 404);

  const jobId = await seedJob(be.sql, { userId: be.member.id, status: 'complete' });
  const res = await adminClient.req(`/api/admin/jobs/${jobId}`);
  assert.equal(res.status, 200);
  const body = await res.json() as { job: { id: number }; cost: unknown; paperCost: unknown; reports: unknown[] };
  assert.equal(body.job.id, jobId);
  assert.ok('cost' in body && 'paperCost' in body);
  assert.ok(Array.isArray(body.reports));
});

test('admin job details: 200 { calls, paperCalls } for a seeded job', async () => {
  const jobId = await seedJob(be.sql, { userId: be.member.id });
  const res = await adminClient.req(`/api/admin/jobs/${jobId}/details`);
  assert.equal(res.status, 200);
  const body = await res.json() as { calls: unknown[]; paperCalls: unknown[] };
  assert.ok(Array.isArray(body.calls));
  assert.ok(Array.isArray(body.paperCalls));
});

test('admin job details ?report missing → 404', async () => {
  const jobId = await seedJob(be.sql, { userId: be.member.id });
  const res = await adminClient.req(`/api/admin/jobs/${jobId}/details?report=market`);
  assert.equal(res.status, 404);
});
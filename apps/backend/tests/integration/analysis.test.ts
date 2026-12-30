import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestBackend, seedJob, seedReport, type TestBackend } from './harness';

// Characterization of the analysis/jobs domain. Jobs are seeded directly via SQL
// so the mutation/visibility/report paths can be exercised without model-config
// provisioning; the create-with-model success path is covered by the core
// integration suites (resume-with-models, analysis-retry) plus the wire snapshot.

let be: TestBackend;
let memberClient: Awaited<ReturnType<TestBackend['login']>>;
before(async () => {
  be = await startTestBackend();
  memberClient = await be.login(be.member.email, be.member.password);
});
after(async () => { await be.cleanup(); });

const json = (res: Response) => res.json();

test('anonymous analysis access is rejected with 401', async () => {
  assert.equal((await be.req('/api/analysis/jobs')).status, 401);
  assert.equal((await be.req('/api/analysis/jobs/deleted')).status, 401);
  assert.equal((await be.req('/api/analysis/jobs/1')).status, 401);
  const del = await be.req('/api/analysis/jobs/1', { method: 'DELETE' });
  assert.equal(del.status, 401);
  const vis = await be.req('/api/analysis/jobs/1/visibility', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"visibility":"public"}' });
  assert.equal(vis.status, 401);
});

test('GET list and deleted return 200 for a session user', async () => {
  const list = await memberClient.req('/api/analysis/jobs');
  assert.equal(list.status, 200);
  assert.equal(typeof await json(list), 'object');

  const deleted = await memberClient.req('/api/analysis/jobs/deleted');
  assert.equal(deleted.status, 200);
  assert.deepEqual(await json(deleted), { jobs: [] });
});

test('GET detail of a non-existent or invalid id returns 404 { error: Not found }', async () => {
  assert.equal((await memberClient.req('/api/analysis/jobs/999999')).status, 404);
  assert.equal((await memberClient.req('/api/analysis/jobs/not-a-number')).status, 404);
});

test('GET detail returns job/reports/calls/resumptions for an owned job', async () => {
  const jobId = await seedJob(be.sql, { userId: be.member.id, status: 'complete', completed: true });
  const res = await memberClient.req(`/api/analysis/jobs/${jobId}`);
  assert.equal(res.status, 200);
  const body = await json(res) as { job: { id: number; ticker: string; status: string }; reports: unknown[]; calls: unknown[]; resumptions: unknown[] };
  assert.equal(body.job.id, jobId);
  assert.equal(body.job.ticker, 'AAPL');
  assert.equal(body.job.status, 'complete');
  assert.ok(Array.isArray(body.reports));
  assert.ok(Array.isArray(body.calls));
  assert.ok(Array.isArray(body.resumptions));
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
});

test('GET detail does not leak another user\'s job (404)', async () => {
  const otherJob = await seedJob(be.sql, { userId: be.admin.id });
  const res = await memberClient.req(`/api/analysis/jobs/${otherJob}`);
  assert.equal(res.status, 404);
});

test('GET detail ?report returns the report with ETag and honors 304', async () => {
  const jobId = await seedJob(be.sql, { userId: be.member.id, status: 'complete' });
  await seedReport(be.sql, jobId, be.member.id, 'market');
  const res = await memberClient.req(`/api/analysis/jobs/${jobId}?report=market`);
  assert.equal(res.status, 200);
  const body = await json(res) as { report: { reportKey: string; title: string; content: string } };
  assert.equal(body.report.reportKey, 'market');
  assert.equal(body.report.content, '# report body');
  const etag = res.headers.get('etag');
  assert.ok(etag, 'ETag must be present');

  const conditional = await memberClient.req(`/api/analysis/jobs/${jobId}?report=market`, { headers: { 'if-none-match': etag! } });
  assert.equal(conditional.status, 304);
});

test('GET detail ?report with empty or oversized key returns 400 Invalid report', async () => {
  const jobId = await seedJob(be.sql, { userId: be.member.id });
  const empty = await memberClient.req(`/api/analysis/jobs/${jobId}?report=`);
  assert.equal(empty.status, 400);
  assert.deepEqual(await json(empty), { error: 'Invalid report' });
  const long = await memberClient.req(`/api/analysis/jobs/${jobId}?report=${'x'.repeat(81)}`);
  assert.equal(long.status, 400);
});

test('PATCH visibility: complete job → public; incomplete job → 409', async () => {
  const complete = await seedJob(be.sql, { userId: be.member.id, status: 'complete' });
  const pub = await memberClient.req(`/api/analysis/jobs/${complete}/visibility`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"visibility":"public"}' });
  assert.equal(pub.status, 200);
  const pubBody = await json(pub) as { visibility: string; publicId: string; status: number };
  assert.equal(pubBody.visibility, 'public');
  assert.ok(pubBody.publicId);

  const incomplete = await seedJob(be.sql, { userId: be.member.id, status: 'queued' });
  const bad = await memberClient.req(`/api/analysis/jobs/${incomplete}/visibility`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"visibility":"public"}' });
  assert.equal(bad.status, 409);
  assert.deepEqual(await json(bad), { error: 'Only completed jobs can be public', status: 409 });

  const invalidVisibility = await memberClient.req(`/api/analysis/jobs/${complete}/visibility`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"visibility":"sideways"}' });
  assert.equal(invalidVisibility.status, 400);
  assert.deepEqual(await json(invalidVisibility), { error: 'Invalid visibility' });
});

test('DELETE soft-deletes an owned job; it then appears in the deleted list', async () => {
  const jobId = await seedJob(be.sql, { userId: be.member.id });
  const del = await memberClient.req(`/api/analysis/jobs/${jobId}`, { method: 'DELETE' });
  assert.equal(del.status, 200);
  assert.deepEqual(await json(del), { success: true });

  const detail = await memberClient.req(`/api/analysis/jobs/${jobId}`);
  assert.equal(detail.status, 404, 'hidden job must not be readable');

  const deleted = await json(await memberClient.req('/api/analysis/jobs/deleted')) as { jobs: { id: number }[] };
  assert.ok(deleted.jobs.some((j) => j.id === jobId));
});

test('DELETE of another user\'s job returns 404', async () => {
  const otherJob = await seedJob(be.sql, { userId: be.admin.id });
  const res = await memberClient.req(`/api/analysis/jobs/${otherJob}`, { method: 'DELETE' });
  assert.equal(res.status, 404);
});

test('POST restore brings a hidden job back', async () => {
  const jobId = await seedJob(be.sql, { userId: be.member.id, hidden: true });
  const res = await memberClient.req(`/api/analysis/jobs/${jobId}/restore`, { method: 'POST' });
  assert.equal(res.status, 200);
  assert.deepEqual(await json(res), { success: true });
  const detail = await memberClient.req(`/api/analysis/jobs/${jobId}`);
  assert.equal(detail.status, 200);
});

test('POST retry on a non-failed job returns 409', async () => {
  const jobId = await seedJob(be.sql, { userId: be.member.id, status: 'queued' });
  const res = await memberClient.req(`/api/analysis/jobs/${jobId}/retry`, { method: 'POST' });
  assert.equal(res.status, 409);
  // retry route renders { error } only (status is the HTTP code, not in body).
  assert.deepEqual(await json(res), { error: 'Only failed analysis jobs can be continued' });
});

test('POST create validates input and requires both models', async () => {
  const invalid = await memberClient.req('/api/analysis/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticker: 'AAPL', depth: 2 }) });
  assert.equal(invalid.status, 400);

  const nomodel = await memberClient.req('/api/analysis/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticker: 'AAPL', depth: 1 }) });
  assert.equal(nomodel.status, 400);
  assert.deepEqual(await json(nomodel), { error: 'Select both Quick and Deep models.' });
});
// Domain unit tests: public job projection (credential/owner stripping).
import test from 'node:test';
import assert from 'node:assert/strict';

import { publicAnalysisJob } from '@core/analysis/public-job';

test('publicAnalysisJob strips configuration snapshots and worker ownership', () => {
  const lease = new Date('2026-12-31T00:00:00Z');
  const job = publicAnalysisJob({
    id: 17,
    userId: 3,
    status: 'complete',
    ticker: 'MOCK',
    publicId: '8f1e2d3c-0000-4000-8000-000000000000',
    quickConfigSnapshot: '{"apiKey":"sdkey:v1:x:encrypted"}',
    deepConfigSnapshot: 'encrypted-deep-snapshot',
    workerOwner: 'owner-token-xyz',
    workerLeaseUntil: lease,
  });
  assert.ok(!('quickConfigSnapshot' in job));
  assert.ok(!('deepConfigSnapshot' in job));
  assert.ok(!('workerOwner' in job));
  assert.ok(!('workerLeaseUntil' in job));
  assert.equal(job.id, 17);
  assert.equal(job.status, 'complete');
  assert.equal(job.ticker, 'MOCK');
  assert.equal(job.publicId, '8f1e2d3c-0000-4000-8000-000000000000');
  assert.equal(job.userId, 3);
});

test('publicAnalysisJob keeps unrelated fields untouched and adds nothing', () => {
  const job = publicAnalysisJob({ id: 1, status: 'queued', visibility: 'private' });
  assert.deepEqual(job, { id: 1, status: 'queued', visibility: 'private' });
});

test('publicAnalysisJob output never contains secret-like values', () => {
  const serialized = JSON.stringify(publicAnalysisJob({
    id: 1,
    quickConfigSnapshot: 'SECRET-QUICK',
    deepConfigSnapshot: 'SECRET-DEEP',
    workerOwner: 'SECRET-OWNER',
    visible: 'safe',
  }));
  for (const secret of ['SECRET-QUICK', 'SECRET-DEEP', 'SECRET-OWNER']) {
    assert.ok(!serialized.includes(secret), `${secret} leaked into the public projection`);
  }
  assert.ok(serialized.includes('safe'));
});

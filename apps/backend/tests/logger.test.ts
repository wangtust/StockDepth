import { test } from 'node:test';
import assert from 'node:assert/strict';
import { log } from '../src/logger';

test('log emits one JSON line with ts/level/msg and request fields', () => {
  const writes: string[] = [];
  const original = process.stdout.write;
  process.stdout.write = ((chunk: string | Uint8Array) => {
    writes.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stdout.write;
  try {
    log('info', 'request', { requestId: 'r-1', method: 'GET', path: '/api/health', status: 200, durationMs: 3 });
  } finally {
    process.stdout.write = original;
  }
  assert.equal(writes.length, 1);
  const entry = JSON.parse(writes[0]);
  assert.equal(entry.level, 'info');
  assert.equal(entry.msg, 'request');
  assert.equal(entry.requestId, 'r-1');
  assert.equal(entry.method, 'GET');
  assert.equal(entry.path, '/api/health');
  assert.equal(entry.status, 200);
  assert.equal(entry.durationMs, 3);
  assert.ok(typeof entry.ts === 'string' && entry.ts.includes('T'));
});

test('log redacts sensitive field names and keeps safe ones', () => {
  const writes: string[] = [];
  const original = process.stdout.write;
  process.stdout.write = ((chunk: string | Uint8Array) => {
    writes.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stdout.write;
  try {
    log('info', 'sensitive-check', {
      cookie: 'session=abc',
      authorization: 'Bearer abc',
      token: 't',
      password: 'p',
      apiKey: 'sk-live-xyz',
      keyring: '{"k":1}',
      report: 'REPORT BODY',
      content: 'BODY',
      body: 'BODY',
      payload: 'BODY',
      safeField: 'visible',
      userId: 7
    });
  } finally {
    process.stdout.write = original;
  }
  const entry = JSON.parse(writes[0]);
  for (const key of ['cookie', 'authorization', 'token', 'password', 'apiKey', 'keyring', 'report', 'content', 'body', 'payload']) {
    assert.equal(entry[key], '[redacted]', `${key} should be redacted`);
  }
  assert.equal(entry.safeField, 'visible');
  assert.equal(entry.userId, 7);
});

test('log truncates long strings and serializes Errors without dropping the stack', () => {
  const writes: string[] = [];
  // error/warn level goes to stderr.
  const original = process.stderr.write;
  process.stderr.write = ((chunk: string | Uint8Array) => {
    writes.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stderr.write;
  try {
    log('error', 'failed', { error: new Error('boom'), long: 'x'.repeat(1200) });
  } finally {
    process.stderr.write = original;
  }
  const entry = JSON.parse(writes[0]);
  assert.equal(entry.level, 'error');
  assert.equal(entry.error.name, 'Error');
  assert.equal(entry.error.message, 'boom');
  assert.ok(typeof entry.error.stack === 'string' && entry.error.stack.length > 0);
  assert.ok(entry.long.length <= 501);
  assert.ok(entry.long.endsWith('…'));
});
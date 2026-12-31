import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveRequestId, enforceBodyLimit, maxBodyBytes } from '../src/middleware';

test('resolveRequestId echoes a safe inbound x-request-id', () => {
  const request = new Request('http://localhost/x', { headers: { 'x-request-id': 'trace_1.2-abc' } });
  assert.equal(resolveRequestId(request), 'trace_1.2-abc');
});

test('resolveRequestId mints a UUID when missing or unsafe', () => {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  assert.match(resolveRequestId(new Request('http://localhost/x')), uuidPattern);
  // Oversized and character-invalid values are not echoed (log-injection defense).
  assert.match(resolveRequestId(new Request('http://localhost/x', { headers: { 'x-request-id': 'x'.repeat(200) } })), uuidPattern);
  assert.match(resolveRequestId(new Request('http://localhost/x', { headers: { 'x-request-id': 'has space' } })), uuidPattern);
  assert.match(resolveRequestId(new Request('http://localhost/x', { headers: { 'x-request-id': 'ünïcödé' } })), uuidPattern);
});

test('enforceBodyLimit rejects oversized Content-Length with 413', () => {
  const limit = maxBodyBytes();
  const oversized = new Request('http://localhost/x', { method: 'POST', headers: { 'content-length': String(limit + 1) } });
  const response = enforceBodyLimit(oversized);
  assert.ok(response);
  assert.equal(response.status, 413);
});

test('enforceBodyLimit passes normal and header-less requests', () => {
  const normal = new Request('http://localhost/x', { method: 'POST', headers: { 'content-length': '128' } });
  assert.equal(enforceBodyLimit(normal), null);
  const chunked = new Request('http://localhost/x', { method: 'POST' });
  assert.equal(enforceBodyLimit(chunked), null);
});

test('maxBodyBytes honors STOCKDEPTH_MAX_BODY_BYTES when valid', () => {
  const original = process.env.STOCKDEPTH_MAX_BODY_BYTES;
  try {
    process.env.STOCKDEPTH_MAX_BODY_BYTES = '4096';
    assert.equal(maxBodyBytes(), 4096);
    process.env.STOCKDEPTH_MAX_BODY_BYTES = 'not-a-number';
    assert.equal(maxBodyBytes(), 1_048_576);
  } finally {
    if (original === undefined) delete process.env.STOCKDEPTH_MAX_BODY_BYTES;
    else process.env.STOCKDEPTH_MAX_BODY_BYTES = original;
  }
});
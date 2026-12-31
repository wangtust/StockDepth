// Domain unit tests: market ticker normalization, shared-report redaction and
// quota-failure classification (pure logic; modules import lazily so no
// database connection is opened).
import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeTicker } from '@core/market/tickers';
import { sanitizeSharedReport, sharedReportKeys } from '@core/analysis/shared-jobs';
import { isQuotaExhausted } from '@core/analysis/model-availability';

test('normalizeTicker uppercases and trims', () => {
  assert.equal(normalizeTicker(' aapl '), 'AAPL');
  assert.equal(normalizeTicker('brk-b'), 'BRK-B');
});

test('normalizeTicker maps Shanghai suffix and pads HK codes', () => {
  assert.equal(normalizeTicker('600519.SH'), '600519.SS');
  assert.equal(normalizeTicker('00700.HK'), '0700.HK');
  assert.equal(normalizeTicker('700.hk'), '0700.HK');
  // Five-digit HK codes stay as-is (padStart(4) is a no-op).
  assert.equal(normalizeTicker('12345.HK'), '12345.HK');
  // Non-numeric HK prefixes are untouched.
  assert.equal(normalizeTicker('HSI.HK'), 'HSI.HK');
});

test('sanitizeSharedReport redacts bearer tokens and provider keys', () => {
  assert.equal(sanitizeSharedReport('auth Bearer abc123XYZ._~-=/ done'), 'auth Bearer [redacted] done');
  assert.equal(sanitizeSharedReport('key sk-abcdefghijklmnopqrstuvwxyz123456 end'), 'key [redacted] end');
  // Short sk- tokens below the length threshold are left alone.
  assert.equal(sanitizeSharedReport('sk-abc123'), 'sk-abc123');
});

test('sanitizeSharedReport redacts credential assignments, connection strings and internal paths', () => {
  const credential = sanitizeSharedReport('api_key: "supersecretvalue" next');
  assert.ok(!credential.includes('supersecretvalue'));
  assert.ok(credential.includes('[redacted]'));
  const password = sanitizeSharedReport('password=hunter2token');
  assert.ok(!password.includes('hunter2token'));
  const connection = sanitizeSharedReport('connect postgresql://admin:p%40ss@db.internal:5432/prod now');
  assert.ok(!connection.includes('db.internal'));
  assert.ok(connection.includes('[database connection]'));
  const path = sanitizeSharedReport('file /home/wshuai/.ssh/id_rsa leaked');
  assert.ok(!path.includes('/home/wshuai'));
  assert.ok(path.includes('[internal path]'));
});

test('sanitizeSharedReport leaves ordinary prose intact', () => {
  const prose = 'The stock gained 3.2% on strong volume. Rating: Buy.';
  assert.equal(sanitizeSharedReport(prose), prose);
});

test('sharedReportKeys is a frozen-style allowlist without progress/execution keys', () => {
  assert.ok(sharedReportKeys.includes('decision'));
  assert.ok(sharedReportKeys.includes('market'));
  assert.ok(!sharedReportKeys.includes('progress'));
  assert.ok(!sharedReportKeys.includes('execution'));
});

test('isQuotaExhausted matches explicit billing/quota evidence only', () => {
  for (const message of [
    'insufficient_quota',
    'quota_exhausted',
    '401008',
    'free trial quota exhausted',
    'insufficient balance',
    'credit balance is too low',
    '账户余额不足，请充值',
    '额度耗尽',
    'billing_hard_limit_reached',
  ]) {
    assert.equal(isQuotaExhausted(message), true, `expected quota evidence: ${message}`);
  }
  for (const message of [
    'rate limit exceeded',
    '429 too many requests',
    'network timeout',
    'invalid api key',
    'server error 500',
    '',
  ]) {
    assert.equal(isQuotaExhausted(message), false, `expected no quota evidence: ${message}`);
  }
});

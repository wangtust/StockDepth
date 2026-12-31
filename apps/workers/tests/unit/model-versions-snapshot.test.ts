// Domain unit tests: model version mapping and encrypted configuration
// snapshots (pure logic + crypto; synthetic keyring, no database).
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

import { configFromVersion } from '@core/analysis/model-versions';
import { immutableModelSnapshot, encryptedHistoricalSnapshot } from '@core/analysis/model-snapshot';
import { decryptModelKey, encryptModelKey } from '@core/security/model-key';

// Synthetic keyring for the test process only (never a real credential).
const TEST_KEY_ID = 'w3unittest';
process.env.STOCKDEPTH_MODEL_KEY_ID = TEST_KEY_ID;
process.env.STOCKDEPTH_MODEL_KEYRING = JSON.stringify({ [TEST_KEY_ID]: randomBytes(32).toString('base64url') });

const identity = {
  id: 7, name: 'Fixture', quickEnabled: true, deepEnabled: true, isDefault: false, isActive: true,
  unavailableReason: null, unavailableAt: null, availabilityCheckedAt: null, retiredAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z'), updatedAt: new Date('2026-01-02T00:00:00Z'), currentVersionId: 42,
};
const version = {
  id: 42, configId: 7, version: 3, provider: 'qwen', baseUrl: 'https://example.test/v1', modelName: 'test-model',
  modelOptions: { temperature: 0.1 }, encryptedApiKey: encryptModelKey('sk-synthetic-unit-test'),
  inputPrice: '2', cachePrice: '1', outputPrice: '4', priceCurrency: 'CNY', priceUnitTokens: 1000000,
  provenance: 'configured', createdAt: new Date('2026-01-01T00:00:00Z'),
};

test('configFromVersion maps execution fields onto the identity', () => {
  const config = configFromVersion(identity as never, version as never);
  assert.equal(config.id, 7);
  assert.equal(config.name, 'Fixture');
  assert.equal(config.provider, 'qwen');
  assert.equal(config.baseUrl, 'https://example.test/v1');
  assert.equal(config.modelName, 'test-model');
  assert.deepEqual(config.modelOptions, { temperature: 0.1 });
  assert.equal(config.inputPrice, '2');
  assert.equal(config.cachePrice, '1');
  assert.equal(config.outputPrice, '4');
  // The version's envelope travels as apiKey; the execution identity is the version id.
  assert.equal(config.apiKey, version.encryptedApiKey);
  assert.equal(config.modelVersionId, 42);
});

test('immutableModelSnapshot encrypts plaintext API keys', () => {
  const snapshot = immutableModelSnapshot({
    id: 7, provider: 'qwen', baseUrl: 'https://example.test/v1', modelName: 'test-model',
    modelOptions: { temperature: 0.1 }, apiKey: 'sk-plaintext-secret',
    inputPrice: '2', cachePrice: '1', outputPrice: '4',
  });
  const parsed = JSON.parse(snapshot);
  assert.ok(parsed.apiKey.startsWith(`sdkey:v1:${TEST_KEY_ID}:`), 'envelope format');
  assert.equal(decryptModelKey(parsed.apiKey), 'sk-plaintext-secret');
  assert.equal(parsed.modelName, 'test-model');
  assert.deepEqual(parsed.modelOptions, { temperature: 0.1 });
});

test('immutableModelSnapshot passes existing envelopes through unchanged', () => {
  const envelope = encryptModelKey('sk-already-encrypted');
  const snapshot = immutableModelSnapshot({
    id: 7, provider: 'qwen', baseUrl: 'https://example.test/v1', modelName: 'test-model',
    modelOptions: {}, apiKey: envelope, inputPrice: null, cachePrice: null, outputPrice: null,
  });
  assert.equal(JSON.parse(snapshot).apiKey, envelope);
});

test('immutableModelSnapshot rejects invalid request_concurrency options', () => {
  const base = {
    id: 7, provider: 'qwen', baseUrl: 'https://example.test/v1', modelName: 'test-model',
    apiKey: 'sk-plaintext-secret', inputPrice: null, cachePrice: null, outputPrice: null,
  };
  assert.doesNotThrow(() => immutableModelSnapshot({ ...base, modelOptions: { request_concurrency: 4 } }));
  for (const invalid of [0, -1, 1.5, Number.NaN, 'x']) {
    assert.throws(
      () => immutableModelSnapshot({ ...base, modelOptions: { request_concurrency: invalid } }),
      /Model key encryption is unavailable/,
      `expected rejection for request_concurrency=${String(invalid)}`,
    );
  }
});

test('immutableModelSnapshot fails closed without usable key material', () => {
  const previousId = process.env.STOCKDEPTH_MODEL_KEY_ID;
  const previousRing = process.env.STOCKDEPTH_MODEL_KEYRING;
  try {
    process.env.STOCKDEPTH_MODEL_KEYRING = '{}';
    assert.throws(
      () => immutableModelSnapshot({
        id: 7, provider: 'qwen', baseUrl: 'https://example.test/v1', modelName: 'test-model',
        modelOptions: {}, apiKey: 'sk-plaintext-secret', inputPrice: null, cachePrice: null, outputPrice: null,
      }),
      /Model key encryption is unavailable/,
    );
    // Empty plaintext is never encryptable.
    process.env.STOCKDEPTH_MODEL_KEYRING = previousRing;
    assert.throws(
      () => immutableModelSnapshot({
        id: 7, provider: 'qwen', baseUrl: 'https://example.test/v1', modelName: 'test-model',
        modelOptions: {}, apiKey: '', inputPrice: null, cachePrice: null, outputPrice: null,
      }),
      /Model key encryption is unavailable/,
    );
  } finally {
    process.env.STOCKDEPTH_MODEL_KEY_ID = previousId;
    process.env.STOCKDEPTH_MODEL_KEYRING = previousRing;
  }
});

test('encryptedHistoricalSnapshot re-encrypts stored snapshots and passes nulls through', () => {
  assert.equal(encryptedHistoricalSnapshot(null), null);
  assert.equal(encryptedHistoricalSnapshot(undefined), null);
  const stored = JSON.stringify({
    id: 3, provider: 'legacy', baseUrl: 'https://legacy.test', modelName: 'old-model',
    modelOptions: {}, apiKey: 'sk-legacy-plaintext', inputPrice: null, cachePrice: null, outputPrice: null,
  });
  const reEncrypted = encryptedHistoricalSnapshot(stored)!;
  const parsed = JSON.parse(reEncrypted);
  assert.ok(parsed.apiKey.startsWith(`sdkey:v1:${TEST_KEY_ID}:`));
  assert.equal(decryptModelKey(parsed.apiKey), 'sk-legacy-plaintext');
  assert.equal(parsed.modelName, 'old-model');
});

test('encryptModelKey/decryptModelKey round-trip and guard malformed inputs', () => {
  const envelope = encryptModelKey('sk-round-trip');
  assert.equal(decryptModelKey(envelope), 'sk-round-trip');
  // Legacy dual-read: values without the reserved envelope pass through.
  assert.equal(decryptModelKey('legacy-plaintext-key'), 'legacy-plaintext-key');
  // Reserved-prefix inputs can never be (re-)encrypted.
  assert.throws(() => encryptModelKey('sdkey:v1:fake:envelope'));
  assert.throws(() => encryptModelKey(''));
  // Tampered ciphertext fails closed.
  const parts = envelope.split(':');
  parts[5] = parts[5].split('').reverse().join('');
  assert.throws(() => decryptModelKey(parts.join(':')), /Model key unavailable or invalid/);
});

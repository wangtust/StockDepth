// Domain unit tests: analysis pricing (quick/deep credit cost boundaries).
// Pure logic — no database. Run: pnpm --dir apps/workers exec tsx --test tests/unit/
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEPTH_CREDIT_COSTS,
  getDepthCreditCost,
  getDepthCreditCostFromConfig,
  getDepthLabel,
  normalizePricingConfig,
} from '@core/analysis/pricing';

test('getDepthCreditCost maps the three supported depths', () => {
  assert.equal(getDepthCreditCost(1), 1);
  assert.equal(getDepthCreditCost(3), 3);
  assert.equal(getDepthCreditCost(5), 5);
});

test('getDepthCreditCost falls back to the shallow price for unknown depths', () => {
  assert.equal(getDepthCreditCost(0), DEPTH_CREDIT_COSTS[1]);
  assert.equal(getDepthCreditCost(2), DEPTH_CREDIT_COSTS[1]);
  assert.equal(getDepthCreditCost(4), DEPTH_CREDIT_COSTS[1]);
  assert.equal(getDepthCreditCost(99), DEPTH_CREDIT_COSTS[1]);
  assert.equal(getDepthCreditCost(-1), DEPTH_CREDIT_COSTS[1]);
  assert.equal(getDepthCreditCost(Number.NaN), DEPTH_CREDIT_COSTS[1]);
});

test('normalizePricingConfig fills only missing depths from defaults', () => {
  assert.deepEqual(normalizePricingConfig(), { 1: 1, 3: 3, 5: 5 });
  assert.deepEqual(normalizePricingConfig({}), { 1: 1, 3: 3, 5: 5 });
  assert.deepEqual(normalizePricingConfig({ 3: 7 }), { 1: 1, 3: 7, 5: 5 });
  assert.deepEqual(normalizePricingConfig({ 1: 2, 5: 9 }), { 1: 2, 3: 3, 5: 9 });
  // Depths outside the supported set are ignored; supported keys always present.
  assert.deepEqual(normalizePricingConfig({ 2: 42 } as never), { 1: 1, 3: 3, 5: 5 });
});

test('getDepthCreditCostFromConfig honors stored admin pricing with shallow fallback', () => {
  const pricing = normalizePricingConfig({ 1: 2, 3: 6, 5: 12 });
  assert.equal(getDepthCreditCostFromConfig(1, pricing), 2);
  assert.equal(getDepthCreditCostFromConfig(3, pricing), 6);
  assert.equal(getDepthCreditCostFromConfig(5, pricing), 12);
  assert.equal(getDepthCreditCostFromConfig(4, pricing), pricing[1]);
  assert.equal(getDepthCreditCostFromConfig(0, pricing), pricing[1]);
});

test('getDepthLabel names the three tiers', () => {
  assert.equal(getDepthLabel(5), 'Deep');
  assert.equal(getDepthLabel(3), 'Medium');
  assert.equal(getDepthLabel(1), 'Shallow');
  assert.equal(getDepthLabel(2), 'Shallow');
  assert.equal(getDepthLabel(0), 'Shallow');
});

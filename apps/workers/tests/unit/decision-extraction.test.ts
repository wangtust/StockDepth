// Domain unit tests: decision extraction from report prose (pure).
import test from 'node:test';
import assert from 'node:assert/strict';

import { extractDecision } from '@core/analysis/decision-extraction';

test('extractDecision reads an English rating line', () => {
  const result = extractDecision('Some analysis.\n\nRating: Buy\n\nMore text.');
  assert.equal(result.action, 'buy');
  assert.equal(result.extractionStatus, 'succeeded');
  assert.equal(result.extractionVersion, 2);
});

test('extractDecision is case-insensitive and strips markdown emphasis', () => {
  assert.equal(extractDecision('RATING: SELL').action, 'sell');
  assert.equal(extractDecision('**Rating**: HOLD').action, 'hold');
  assert.equal(extractDecision('__Rating__: hold').action, 'hold');
});

test('extractDecision reads Chinese rating fields', () => {
  assert.equal(extractDecision('最终评级：买入').action, 'buy');
  assert.equal(extractDecision('评级: 卖出').action, 'sell');
  assert.equal(extractDecision('最终评级：持有').action, 'hold');
  assert.equal(extractDecision('评级：观望').action, 'hold');
});

test('extractDecision maps underweight-style ratings to sell', () => {
  assert.equal(extractDecision('Rating: Underweight').action, 'sell');
  assert.equal(extractDecision('Rating: 减持').action, 'sell');
  assert.equal(extractDecision('Rating: 低配').action, 'sell');
  // Parenthesized repetition form handled by the dedicated pattern.
  assert.equal(extractDecision('Rating: underweight（减持）').action, 'sell');
});

test('extractDecision falls back to transaction proposal lines when no rating exists', () => {
  const result = extractDecision('FINAL TRANSACTION PROPOSAL: HOLD');
  assert.equal(result.action, 'hold');
  assert.equal(result.extractionStatus, 'succeeded');
  assert.equal(extractDecision('最终交易建议：买入').action, 'buy');
  assert.equal(extractDecision('最终交易决策：卖出').action, 'sell');
  assert.equal(extractDecision('Action: buy').action, 'buy');
});

test('extractDecision reads a rating placed under a heading', () => {
  const result = extractDecision('## 最终评级\n\n买入\n\n后续段落。');
  assert.equal(result.action, 'buy');
  assert.equal(result.extractionStatus, 'succeeded');
  const numbered = extractDecision('### 三、Rating\n\nBuy\n');
  assert.equal(numbered.action, 'buy');
});

test('extractDecision refuses conflicting ratings', () => {
  const result = extractDecision('Rating: Buy\n\nRating: Sell');
  assert.equal(result.action, null);
  assert.equal(result.extractionStatus, 'unrecognized');
});

test('extractDecision treats unmappable values as unrecognized', () => {
  const result = extractDecision('Rating: maybe later');
  assert.equal(result.action, null);
  assert.equal(result.extractionStatus, 'unrecognized');
});

test('extractDecision returns nulls for content without any signal', () => {
  const result = extractDecision('The market closed higher today. Volume was unremarkable.');
  assert.equal(result.action, null);
  assert.equal(result.summary, null);
  assert.equal(result.extractionStatus, 'unrecognized');
});

test('extractDecision prefers an executive summary and prefixes the rating line', () => {
  const result = extractDecision('Rating: Buy\nExecutive Summary: Strong bullish momentum with broad participation.');
  assert.equal(result.action, 'buy');
  assert.equal(result.summary, 'Rating: Buy\nStrong bullish momentum with broad participation.');
});

test('extractDecision caps the summary at 1200 characters', () => {
  const result = extractDecision(`Executive Summary: ${'x'.repeat(2000)}`);
  assert.ok(result.summary);
  assert.ok(result.summary.length <= 1200);
});

test('extractDecision combines a hold rating with its executive summary', () => {
  const result = extractDecision('Rating: Hold\nExecutive Summary: Balanced view, wait for confirmation.');
  assert.equal(result.action, 'hold');
  assert.equal(result.summary, 'Rating: Hold\nBalanced view, wait for confirmation.');
});

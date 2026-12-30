// Domain unit tests: analysis date validation (pure).
import test from 'node:test';
import assert from 'node:assert/strict';

import { isAnalysisDate, analysisDateSchema } from '@core/analysis/date-validation';

test('isAnalysisDate accepts real calendar dates', () => {
  assert.equal(isAnalysisDate('2026-12-31'), true);
  assert.equal(isAnalysisDate('2026-01-01'), true);
  assert.equal(isAnalysisDate('2024-02-29'), true, 'leap day');
  assert.equal(isAnalysisDate('1999-12-31'), true);
});

test('isAnalysisDate rejects year zero and malformed shapes', () => {
  assert.equal(isAnalysisDate('0000-01-01'), false, 'year 0000 excluded');
  assert.equal(isAnalysisDate('2026-1-01'), false, 'unpadded month');
  assert.equal(isAnalysisDate('2026-12-1'), false, 'unpadded day');
  assert.equal(isAnalysisDate('26-12-31'), false, 'short year');
  assert.equal(isAnalysisDate('2026-12-31T00:00:00Z'), false, 'time component');
  assert.equal(isAnalysisDate('2026-12-31 '), false, 'trailing space');
  assert.equal(isAnalysisDate(''), false);
  assert.equal(isAnalysisDate('not-a-date'), false);
  assert.equal(isAnalysisDate('2026/12/31'), false, 'wrong separator');
});

test('isAnalysisDate rejects impossible calendar dates', () => {
  assert.equal(isAnalysisDate('2026-02-30'), false, 'Feb 30 never exists');
  assert.equal(isAnalysisDate('2026-13-01'), false, 'month 13');
  assert.equal(isAnalysisDate('2026-00-10'), false, 'month 00');
  assert.equal(isAnalysisDate('2026-04-31'), false, 'April 31');
  // A non-leap year Feb 29 must fail while the 2024 one passes.
  assert.equal(isAnalysisDate('2023-02-29'), false);
});

test('analysisDateSchema trims input and rejects invalid dates with a readable message', () => {
  assert.equal(analysisDateSchema.parse('2026-12-31'), '2026-12-31');
  assert.equal(analysisDateSchema.parse('  2026-12-31  '), '2026-12-31', 'trimmed');
  assert.throws(() => analysisDateSchema.parse('2026-02-30'), (error: unknown) => {
    const message = (error as { issues?: Array<{ message: string }> }).issues?.[0]?.message ?? '';
    assert.match(message, /valid date in YYYY-MM-DD format/);
    return true;
  });
  assert.throws(() => analysisDateSchema.parse('yesterday'), /YYYY-MM-DD/);
});

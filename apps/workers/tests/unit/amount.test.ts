// Domain unit tests: paper amount/cents safety (safe-integer boundaries,
// AmountRangeError, decimal parsing). Pure logic — no database.
import test from 'node:test';
import assert from 'node:assert/strict';

import { AmountRangeError, MAX_CENTS, safeCents, centsFromDecimal } from '@core/paper/amount';

test('AmountRangeError is a RangeError', () => {
  const error = new AmountRangeError('boom');
  assert.ok(error instanceof RangeError);
  assert.equal(error.message, 'boom');
});

test('MAX_CENTS is the exact Number safe-integer limit', () => {
  assert.equal(MAX_CENTS, 9007199254740991n);
  assert.equal(Number.MAX_SAFE_INTEGER, 9007199254740991);
});

test('safeCents accepts the exact boundary values', () => {
  assert.equal(safeCents(MAX_CENTS), 9007199254740991);
  assert.equal(safeCents(-MAX_CENTS), -9007199254740991);
  assert.equal(safeCents(0n), 0);
  assert.equal(safeCents(12345n), 12345);
});

test('safeCents rejects one unit beyond the boundary with a labeled error', () => {
  assert.throws(() => safeCents(MAX_CENTS + 1n), (error: unknown) => {
    assert.ok(error instanceof AmountRangeError);
    assert.match((error as Error).message, /^Amount is outside the supported safe integer range\.$/);
    return true;
  });
  assert.throws(() => safeCents(-MAX_CENTS - 1n), AmountRangeError);
  assert.throws(() => safeCents(MAX_CENTS + 1n, 'Portfolio cash'), /Portfolio cash is outside/);
});

test('centsFromDecimal parses whole numbers, tenths and hundredths exactly', () => {
  assert.equal(centsFromDecimal('0'), 0);
  assert.equal(centsFromDecimal('1'), 100);
  assert.equal(centsFromDecimal('12'), 1200);
  assert.equal(centsFromDecimal('1.5'), 150);
  assert.equal(centsFromDecimal('1.50'), 150);
  assert.equal(centsFromDecimal('0.01'), 1);
  assert.equal(centsFromDecimal('0.99'), 99);
  assert.equal(centsFromDecimal('12345.67'), 1234567);
  // Leading zeros in the integer part are tolerated.
  assert.equal(centsFromDecimal('007.50'), 750);
});

test('centsFromDecimal rounds sub-cent fractions half-up', () => {
  // Exactly half a cent rounds up.
  assert.equal(centsFromDecimal('0.005'), 1);
  assert.equal(centsFromDecimal('1.555'), 156);
  assert.equal(centsFromDecimal('2.675'), 268);
  // Below half truncates.
  assert.equal(centsFromDecimal('0.004'), 0);
  assert.equal(centsFromDecimal('1.554'), 155);
  assert.equal(centsFromDecimal('0.001'), 0);
  assert.equal(centsFromDecimal('0.000'), 0);
});

test('centsFromDecimal honors scientific notation', () => {
  assert.equal(centsFromDecimal('1e2'), 10000);
  assert.equal(centsFromDecimal('1.5E+1'), 1500); // 15 units
  assert.equal(centsFromDecimal('1e-1'), 10);
  assert.equal(centsFromDecimal('1.25e0'), 125);
  assert.equal(centsFromDecimal('1e-3'), 0); // 0.001 rounds to 0 cents
});

test('centsFromDecimal rejects malformed input', () => {
  for (const value of ['', 'abc', '1.2.3', '-5', '+5', '1,000', '1.', '.5', '1e', '0x10', ' 1', '1 ', 'NaN', 'Infinity']) {
    assert.throws(() => centsFromDecimal(value), AmountRangeError, `expected throw for ${JSON.stringify(value)}`);
  }
});

test('centsFromDecimal rejects out-of-range magnitudes', () => {
  // One cent above the safe boundary.
  assert.throws(() => centsFromDecimal('90071992547409.92'), AmountRangeError);
  // The exact boundary parses.
  assert.equal(centsFromDecimal('90071992547409.91'), 9007199254740991);
  // 400-digit numerals overflow the safe range.
  assert.throws(() => centsFromDecimal('9'.repeat(400)), AmountRangeError);
  // Exponents beyond the guarded window are rejected before BigInt explosion.
  // power = exponent + 2 - fraction.length; |power| > 800 throws.
  assert.throws(() => centsFromDecimal('1e800'), /Invalid monetary exponent/); // power 802
  assert.throws(() => centsFromDecimal('1e-803'), /Invalid monetary exponent/); // power -801
  assert.equal(centsFromDecimal('1e-802'), 0); // power -800: inside the window, rounds to 0
});

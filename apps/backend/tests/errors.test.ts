import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { AppError, toErrorHttpResponse } from '../src/errors';
import { PaperTradeError } from '@core/paper/trading';
import { ModelSelectionError } from '@core/analysis/model-versions';
import { AmountRangeError } from '@core/paper/amount';

test('AppError factories map to frozen status and { error } body', () => {
  assert.deepEqual(toErrorHttpResponse(AppError.badRequest('Bad input')), { status: 400, body: { error: 'Bad input' } });
  assert.deepEqual(toErrorHttpResponse(AppError.unauthorized()), { status: 401, body: { error: 'Unauthorized' } });
  assert.deepEqual(toErrorHttpResponse(AppError.forbidden()), { status: 403, body: { error: 'Forbidden' } });
  assert.deepEqual(toErrorHttpResponse(AppError.notFound()), { status: 404, body: { error: 'Not found' } });
  assert.deepEqual(toErrorHttpResponse(AppError.conflict('Dup')), { status: 409, body: { error: 'Dup' } });
  assert.deepEqual(toErrorHttpResponse(AppError.paymentRequired('Need credits')), { status: 402, body: { error: 'Need credits' } });
  assert.deepEqual(toErrorHttpResponse(AppError.unprocessable('Out of range')), { status: 422, body: { error: 'Out of range' } });
  assert.deepEqual(toErrorHttpResponse(AppError.unavailable()), { status: 503, body: { error: 'Service temporarily unavailable' } });
});

test('rate limited carries Retry-After and Cache-Control headers', () => {
  const mapped = toErrorHttpResponse(AppError.rateLimited('Slow down', 30));
  assert.equal(mapped.status, 429);
  assert.deepEqual(mapped.body, { error: 'Slow down' });
  assert.equal(mapped.headers?.['Retry-After'], '30');
  assert.equal(mapped.headers?.['Cache-Control'], 'no-store');
});

test('ZodError becomes 400 with the first readable issue message', () => {
  const schema = z.object({ email: z.string().email() });
  const result = schema.safeParse({ email: 'nope' });
  assert.ok(result.success === false);
  const mapped = toErrorHttpResponse(result.error);
  assert.equal(mapped.status, 400);
  assert.equal(typeof mapped.body.error, 'string');
  assert.ok((mapped.body.error as string).length > 0);
});

test('@core domain errors keep their frozen wire semantics', () => {
  assert.deepEqual(toErrorHttpResponse(new PaperTradeError('Portfolio not found.', 404)), { status: 404, body: { error: 'Portfolio not found.' } });
  assert.deepEqual(toErrorHttpResponse(new PaperTradeError('Trade failed.')), { status: 400, body: { error: 'Trade failed.' } });
  assert.deepEqual(toErrorHttpResponse(new ModelSelectionError('Pick models.')), { status: 400, body: { error: 'Pick models.' } });
  const amount = toErrorHttpResponse(new AmountRangeError('boom'));
  assert.equal(amount.status, 422);
  assert.equal(amount.body.error, 'Stored monetary amount exceeds the supported safe integer range.');
});

test('unique-violation (23505) becomes 409 Conflict', () => {
  const error = Object.assign(new Error('duplicate key'), { code: '23505' });
  assert.deepEqual(toErrorHttpResponse(error), { status: 409, body: { error: 'Conflict' } });
});

test('unexpected errors become a generic 500 without leaking internals', () => {
  const leaky = toErrorHttpResponse(new Error('connect ECONNREFUSED at secret internal path SQL=...'));
  assert.deepEqual(leaky, { status: 500, body: { error: 'Internal server error.' } });
  assert.deepEqual(toErrorHttpResponse('a string throw'), { status: 500, body: { error: 'Internal server error.' } });
  assert.deepEqual(toErrorHttpResponse(null), { status: 500, body: { error: 'Internal server error.' } });
});
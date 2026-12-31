import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { parseBody, parseQuery, parseParams } from '../src/validate';
import { AppError } from '../src/errors';

const schema = z.object({ name: z.string().min(2), age: z.coerce.number().int().min(0) });

test('parseBody returns parsed data on success', async () => {
  const request = new Request('http://localhost/x', {
    method: 'POST',
    body: JSON.stringify({ name: 'Ada', age: '36' })
  });
  assert.deepEqual(await parseBody(schema, request), { name: 'Ada', age: 36 });
});

test('parseBody throws 400 with the first readable issue message', async () => {
  const request = new Request('http://localhost/x', {
    method: 'POST',
    body: JSON.stringify({ name: 'A', age: 5 })
  });
  await assert.rejects(
    () => parseBody(schema, request),
    (error: unknown) => error instanceof AppError && error.status === 400 && error.message.length > 0
  );
});

test('parseBody treats malformed JSON as null input (existing behavior)', async () => {
  const request = new Request('http://localhost/x', { method: 'POST', body: '{not json' });
  await assert.rejects(() => parseBody(schema, request), (error: unknown) => error instanceof AppError && error.status === 400);
});

test('parseBody honors frozen custom messages', async () => {
  const request = new Request('http://localhost/x', { method: 'POST', body: '{}' });
  await assert.rejects(
    () => parseBody(schema, request, { message: 'Invalid filters' }),
    (error: unknown) => error instanceof AppError && error.status === 400 && error.message === 'Invalid filters'
  );
});

test('parseQuery reads search params', () => {
  const url = new URL('http://localhost/x?name=Ada&age=36');
  assert.deepEqual(parseQuery(schema, url), { name: 'Ada', age: 36 });
  const bad = new URL('http://localhost/x?name=A');
  assert.throws(() => parseQuery(schema, bad), (error: unknown) => error instanceof AppError && error.status === 400);
});

test('parseParams validates route params', () => {
  assert.deepEqual(parseParams(z.object({ id: z.string().regex(/^\d+$/) }), { id: '42' }), { id: '42' });
  assert.throws(
    () => parseParams(z.object({ id: z.string().regex(/^\d+$/) }), { id: 'abc' }),
    (error: unknown) => error instanceof AppError && error.status === 400
  );
});
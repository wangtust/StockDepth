import { z } from 'zod';
import { NextResponse } from '@/http';
import { requireUser } from '@/guards';
import { parseQuery } from '@/validate';
import * as market from '@/services/market';

const idPattern = /^\d+$/;
const inRange = (n: number, max: number) => n >= 1 && n <= max;

const listQuerySchema = z.object({
  q: z.string().max(80).default(''),
  before: z.string().regex(idPattern).transform(Number).refine((n) => inRange(n, 2147483647)).optional(),
  limit: z.string().regex(idPattern).transform(Number).refine((n) => inRange(n, 100)).optional(),
  // Additive opt-in: include=quote attaches a latestQuote summary per item.
  // Any other value is ignored (unknown query params stay lenient, as before).
  include: z.string().optional()
});

export async function GET(request: Request) {
  const user = await requireUser();
  const query = parseQuery(listQuerySchema, new URL(request.url), { message: 'Invalid query' });
  return NextResponse.json(await market.listInstruments(
    { q: query.q, before: query.before, limit: query.limit ?? 30 },
    { includeQuote: query.include === 'quote' }
  ));
}
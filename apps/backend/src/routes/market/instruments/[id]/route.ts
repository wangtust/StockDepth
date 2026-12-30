import { z } from 'zod';
import { NextResponse } from '@/http';
import { requireUser } from '@/guards';
import { parseQuery, parseWith } from '@/validate';
import * as market from '@/services/market';

const instrumentIdSchema = z.string().regex(/^\d+$/).transform(Number).refine((n) => n >= 1 && n <= 2147483647);

const detailQuerySchema = z.object({
  before: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((v) => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v)
    .optional(),
  limit: z.string().regex(/^\d+$/).transform(Number).refine((n) => n >= 1 && n <= 370).optional()
});

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const instrumentId = parseWith(instrumentIdSchema, id, { message: 'Invalid query' });
  const query = parseQuery(detailQuerySchema, new URL(request.url), { message: 'Invalid query' });
  const result = await market.getInstrumentDetail(instrumentId, { before: query.before, limit: query.limit ?? 260 });
  return result ? NextResponse.json(result) : NextResponse.json({ error: 'Not found' }, { status: 404 });
}
import { z } from 'zod';
import { NextResponse } from '@/http';
import { requireUser } from '@/guards';
import * as market from '@/services/market';

const basisSchema = z.enum(['analysis', 'generated']);

function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

// id + date window are one frozen validation unit → a single error message.
const rangeSchema = z
  .object({ id: z.string(), from: z.string(), to: z.string() })
  .refine(
    (v) =>
      /^\d+$/.test(v.id) &&
      Number.isSafeInteger(Number(v.id)) &&
      Number(v.id) >= 1 &&
      Number(v.id) <= 2147483647 &&
      validDate(v.from) &&
      validDate(v.to) &&
      v.from <= v.to &&
      Date.parse(v.to) - Date.parse(v.from) <= 3660 * 86400000,
    { message: 'Invalid range (maximum 10 years)' }
  );

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const query = new URL(request.url).searchParams;

  const basisResult = basisSchema.safeParse(query.get('basis') || 'analysis');
  if (!basisResult.success) return NextResponse.json({ error: 'Invalid date basis' }, { status: 400 });
  const basis = basisResult.data;

  const to = query.get('to') || new Date().toISOString().slice(0, 10);
  const from = query.get('from') || new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);

  if (!rangeSchema.safeParse({ id, from, to }).success) {
    return NextResponse.json({ error: 'Invalid range (maximum 10 years)' }, { status: 400 });
  }

  const result = await market.getInstrumentDecisions(user.id, Number(id), { basis, from, to });
  if (!result) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
}
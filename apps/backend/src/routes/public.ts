import { publicRateLimited } from '@core/http/public-rate-limit';
import { NextResponse } from '../http';
import { listSharedJobs, sharedCursorPattern } from '@core/analysis/shared-jobs';
import { getSharedJob } from '@core/analysis/shared-jobs';
import { z } from 'zod';

const schema = z.object({
  ticker: z.string().trim().min(1).max(40).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  language: z.string().max(40).optional(),
  before: z.string().regex(sharedCursorPattern).refine((v) => {
    const t = v.split('_')[0];
    const n = Date.parse(t);
    return Number.isFinite(n) && new Date(n).toISOString() === t;
  }).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export async function listPublicJobs(request: Request): Promise<Response> {
  if (publicRateLimited(request)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
  }
  const url = new URL(request.url);
  const parsed = schema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid filters' }, { status: 400 });
  return NextResponse.json(await listSharedJobs(parsed.data), { headers: { 'Cache-Control': 'no-store' } });
}

export async function getPublicJob(request: Request, ctx: { params: Promise<Record<string, string>> }): Promise<Response> {
  if (publicRateLimited(request)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
  }
  const { publicId } = await ctx.params;
  const result = z.string().uuid().safeParse(publicId).success ? await getSharedJob(publicId) : null;
  return NextResponse.json(result || { error: 'Not found' }, { status: result ? 200 : 404, headers: { 'Cache-Control': 'no-store' } });
}

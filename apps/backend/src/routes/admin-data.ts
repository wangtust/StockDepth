import { z } from 'zod';
import { NextResponse } from '../http';
import { requireAdmin } from '../guards';
import { parseQuery } from '../validate';
import * as adminData from '../services/admin-data';

// Admin read-only dashboard endpoints (sub-batch 1). Guards, zod query parsing,
// and response shaping only — all SQL lives in services/admin-data.ts. The
// path-id → 404 checks stay manual because an invalid id is a frozen 404
// (not a zod 400), and serviceStatuses-style machine-derived values are the
// service's concern.

const qSchema = z.object({ q: z.string().default('') });
const jobsQuerySchema = z.object({
  status: z.string().optional(),
  q: z.string().optional(),
  before: z.string().optional()
});

export async function overview(): Promise<Response> {
  await requireAdmin();
  return NextResponse.json(await adminData.getOverview());
}

export async function usersList(request: Request): Promise<Response> {
  await requireAdmin();
  const { q } = parseQuery(qSchema, new URL(request.url));
  return NextResponse.json({ rows: await adminData.listUsers(q) });
}

export async function accountsList(request: Request): Promise<Response> {
  await requireAdmin();
  const { q } = parseQuery(qSchema, new URL(request.url));
  return NextResponse.json({ rows: await adminData.listAccounts(q) });
}

export async function jobsList(request: Request): Promise<Response> {
  await requireAdmin();
  const params = parseQuery(jobsQuerySchema, new URL(request.url));
  return NextResponse.json(await adminData.listJobs(params));
}

export async function modelsList(): Promise<Response> {
  await requireAdmin();
  return NextResponse.json({ configs: await adminData.listModels() });
}

export async function system(): Promise<Response> {
  await requireAdmin();
  return NextResponse.json(await adminData.getSystem());
}

export async function pricingList(): Promise<Response> {
  await requireAdmin();
  return NextResponse.json({ rows: await adminData.listPricing() });
}

export async function jobDetail(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  await requireAdmin();
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId) || jobId <= 0) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  const detail = await adminData.getJobDetail(jobId);
  if (!detail) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  return NextResponse.json(detail);
}
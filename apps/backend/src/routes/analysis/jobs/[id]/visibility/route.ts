import { NextResponse } from '@/http';
import { requireUser, ensureTrustedOriginOrThrow } from '@/guards';
import * as analysisJobs from '@/services/analysis-jobs';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  ensureTrustedOriginOrThrow(request);
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const body = await request.json().catch(() => null);
  if (!body || !['public', 'private'].includes(body.visibility)) return NextResponse.json({ error: 'Invalid visibility' }, { status: 400 });
  const result = await analysisJobs.setVisibility(user.id, id, body.visibility);
  return NextResponse.json(result, { status: result.status, headers: { 'Cache-Control': 'no-store' } });
}
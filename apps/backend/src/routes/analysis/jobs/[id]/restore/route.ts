import { NextResponse } from '@/http';
import { requireUser } from '@/guards';
import * as analysisJobs from '@/services/analysis-jobs';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireUser();
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const restored = await analysisJobs.restoreJob(user.id, id);
  if (!restored) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
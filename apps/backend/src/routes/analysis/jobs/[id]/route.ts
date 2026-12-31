import { createHash } from 'node:crypto';
import { RequestTiming } from '@core/http/request-timing';
import { NextResponse } from '@/http';
import { requireUser } from '@/guards';
import * as analysisJobs from '@/services/analysis-jobs';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const timing = new RequestTiming();
  const user = await timing.measure('auth', () => requireUser());

  const id = Number((await params).id);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const reportKey = new URL(request.url).searchParams.get('report');
  if (reportKey !== null) {
    if (!reportKey || reportKey.length > 80) return NextResponse.json({ error: 'Invalid report' }, { status: 400 });
    const report = await timing.measure('report', () => analysisJobs.findJobReport(user.id, id, reportKey));
    if (!report) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    // Authorize every read, including conditional reads. Hash the complete public
    // representation so title/content changes cannot reuse an old response.
    const body = JSON.stringify({ report });
    const etag = `"${createHash('sha256').update(body).digest('base64url')}"`;
    const headers = { ...timing.headers(), ETag: etag };
    if (request.headers.get('if-none-match') === etag) {
      return new NextResponse(null, { status: 304, headers });
    }
    return new NextResponse(body, { headers: { ...headers, 'Content-Type': 'application/json' } });
  }

  const job = await timing.measure('job', () => analysisJobs.findJobDetail(user.id, id));
  if (!job) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const { reports, calls, resumptions, ...summary } = job;
  return NextResponse.json({ job: summary, reports, calls, resumptions }, { headers: { ...timing.headers(), 'Cache-Control': 'private, no-store' } });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireUser();
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  const deleted = await analysisJobs.deleteJob(user.id, id);
  if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
import { NextResponse } from '@/http';
import { requireAdmin } from '@/guards';
import { RequestTiming } from '@core/http/request-timing';
import * as adminData from '@/services/admin-data';

// Keeps RequestTiming (frozen 200 carries timing.headers()) and the manual
// id → 404 check (an invalid id is a frozen 404, not a zod 400). The call /
// report queries moved to the service.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const timing = new RequestTiming();
  await timing.measure('auth', () => requireAdmin());
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const reportKey = new URL(request.url).searchParams.get('report');
  if (reportKey !== null) {
    const report = await timing.measure('report', () => adminData.getJobReport(id, reportKey));
    return report ? NextResponse.json({ report }, { headers: timing.headers() })
      : NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  const { calls, paperCalls } = await timing.measure('calls', () => adminData.getJobCallDetails(id));
  return NextResponse.json({ calls, paperCalls }, { headers: timing.headers() });
}
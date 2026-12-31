import { NextResponse } from '@/http';
import { requireAdmin } from '@/guards';
import { RequestTiming } from '@core/http/request-timing';
import * as adminData from '@/services/admin-data';

// Keeps RequestTiming because the frozen 200 carries timing.headers()
// (Cache-Control: private, no-store); the activity aggregate moved to the service.
export async function GET() {
  const timing = new RequestTiming();
  await timing.measure('auth', () => requireAdmin());
  const activity = await timing.measure('activity', () => adminData.getJobsActivity());
  return NextResponse.json(activity, { headers: timing.headers() });
}
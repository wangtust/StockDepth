import { RequestTiming } from '@core/http/request-timing';
import { AmountRangeError } from '@core/paper/amount';
import { NextResponse } from '@/http';
import { getUser } from '@/auth';
import * as paper from '@/services/paper';

// Special case: this route's frozen wire attaches timing.headers()
// (Cache-Control: private, no-store + Server-Timing) to its 401/422/200
// responses, which the global error handler cannot reproduce. So auth stays
// explicit here; the data access still lives in the paper service.
export async function GET() {
  const timing = new RequestTiming();
  const currentUser = await timing.measure('auth', () => getUser());
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: timing.headers() });
  }
  try {
    const overview = await timing.measure('overview', () => paper.readOverview(currentUser.id));
    const [positions, trades, analysisRuns] = overview.portfolio
      ? await timing.measure('details', () => paper.readDetails(overview.portfolio!))
      : [[], [], []];
    return NextResponse.json({
      credits: currentUser.analysisCredits ?? 0,
      ...overview,
      positions,
      trades,
      analysisRuns
    }, { headers: timing.headers() });
  } catch (error) {
    if (error instanceof AmountRangeError) return NextResponse.json(
      { error: 'Stored monetary amount exceeds the supported safe integer range.' },
      { status: 422, headers: timing.headers() }
    );
    throw error;
  }
}
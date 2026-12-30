import { redirect } from 'next/navigation';
import { backendJson, backendSessionUser } from '@/lib/backend/server-api';
import { DashboardOverview } from '@/features/account/components/dashboard-overview';
import type { JobsPayload } from '@/features/analysis/types';

export const dynamic = 'force-dynamic';

/**
 * Dashboard overview shell: session gate + SSR queue payload, then the
 * feature component. Credit balance and user come from the root layout's
 * SWR fallbacks; the queue list seeds from this initial payload.
 */
export default async function DashboardPage() {
  const user = await backendSessionUser();
  if (!user) redirect('/sign-in');
  const initialJobs = await backendJson<JobsPayload>('/api/analysis/jobs');
  return <DashboardOverview initialJobs={initialJobs} />;
}

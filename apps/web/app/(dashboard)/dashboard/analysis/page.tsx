import { redirect } from 'next/navigation';
import { backendJson, backendSessionUser } from '@/lib/backend/server-api';
import AnalysisClient, { type JobsPayload } from './analysis-client';

export const dynamic = 'force-dynamic';

export default async function AnalysisPage() {
  const user = await backendSessionUser();
  if (!user) redirect('/sign-in');
  const initialPayload = await backendJson<JobsPayload>('/api/analysis/jobs');
  if (!initialPayload) redirect('/sign-in');
  return <AnalysisClient initialPayload={initialPayload as unknown as JobsPayload} />;
}

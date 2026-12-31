import { NextResponse } from '@/http';
import { requireUser } from '@/guards';
import * as analysisJobs from '@/services/analysis-jobs';

export async function GET() {
  const user = await requireUser();
  const jobs = await analysisJobs.listDeletedJobs(user.id);
  return NextResponse.json({ jobs });
}
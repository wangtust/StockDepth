import { getAdminJobs } from '@/server/admin/jobs';
import { ErrorPresentation } from '@/components/error-presentation';
import { LiveAnalysisRefresh } from '@/components/live-analysis-refresh';
import { AnalysisUsage } from '@/components/analysis-usage';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { requirePlatformAdmin } from '@/lib/auth/admin';
import { cancelAnalysisJob, retryAnalysisJob } from '@/app/admin/actions';
import {
  formatAdminDate,
  formatAdminDateTime,
  StatusBadge
} from '@/app/admin/_components/admin-ui';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ status?: string; q?: string; before?: string }>;
};

const statusOptions = ['all', 'queued', 'running', 'complete', 'failed'];

async function retryAnalysisJobAction(formData: FormData) {
  'use server';
  await retryAnalysisJob(formData);
}

async function cancelAnalysisJobAction(formData: FormData) {
  'use server';
  await cancelAnalysisJob(formData);
}

export default async function AdminJobsPage({ searchParams }: PageProps) {
  await requirePlatformAdmin();
  const { status = 'all', q = '', before } = await searchParams;
  const statusFilter = statusOptions.includes(status) ? status : 'all';
  const query = q.trim();

  const cursor = before && /^[1-9]\d*$/.test(before) && Number.isSafeInteger(Number(before))
    && Number(before) <= 2147483647 ? Number(before) : undefined;
  const { rows, nextCursor } = await getAdminJobs(query, statusFilter, cursor);
  function pageHref(next?: number) {
    const params = new URLSearchParams({ status: statusFilter, q: query });
    if (next) params.set('before', String(next));
    return `/admin/jobs?${params.toString()}`;
  }

  return (
    <div className="space-y-6">
      <LiveAnalysisRefresh enabled={rows.some(job => ['running', 'queued'].includes(job.status))} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-950">Analysis Jobs</h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect queue state, retry failures, and cancel queued or running jobs.
          </p>
        </div>
        <form className="flex flex-wrap gap-2" action="/admin/jobs">
          <select
            name="status"
            defaultValue={statusFilter}
            className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm"
          >
            {statusOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <Input name="q" placeholder="Ticker or user" defaultValue={query} />
          <Button type="submit" variant="outline">
            Filter
          </Button>
        </form>
      </div>

      <div className="flex gap-2">
        {cursor && <Button asChild variant="outline"><Link href={pageHref()}>Newest</Link></Button>}
        {nextCursor && <Button asChild variant="outline"><Link href={pageHref(nextCursor)}>Older jobs</Link></Button>}
      </div>
      <Card className="rounded-md">
        <CardHeader>
          <CardTitle>Jobs</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 pr-4">Job</th>
                  <th className="py-3 pr-4">Owner</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Timing</th>
                  <th className="py-3 pr-4">Error</th>
                  <th className="py-3 pr-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((job) => (
                  <tr key={job.id}>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-950">
                        #{job.id} {job.ticker}
                      </div>
                      <div className="text-xs text-slate-500">{job.tradeDate}</div>
                      <Button asChild size="sm" variant="outline" className="mt-2">
                        <Link href={`/admin/jobs/${job.id}`}>View Report</Link>
                      </Button>
                    </td>
                    <td className="py-3 pr-4">
                      <div>{job.userEmail || 'Unknown user'}</div>
                    </td>
                    <td className="py-3 pr-4">
                        <StatusBadge status={job.status} />
                        {job.hiddenAt && <span className="ml-2 text-xs text-slate-500">Deleted by user</span>}
                      <div className="text-xs text-slate-500">
                        {job.externalStatus || 'no external status'}
                        {job.externalPid ? ` · pid ${job.externalPid}` : ''}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      <div>Created {formatAdminDateTime(job.createdAt)}</div>
                      {job.startedAt && <div>Started {formatAdminDate(job.startedAt)}</div>}
                      {job.completedAt && (
                        <div>Completed {formatAdminDate(job.completedAt)}</div>
                      )}
                      <AnalysisUsage showDiagnostics job={job} compact />
                      <div className="mt-1">Cost {job.costTotal != null ? `¥${job.costTotal}` : 'Unknown'}{(!job.costComplete || !job.tokenUsageComplete) && ' · Incomplete statistics'}</div>
                    </td>
                    <td className="max-w-[320px] py-3 pr-4">
                      {(job.status === 'failed' || job.errorMessage) && (
                        <ErrorPresentation error={job.errorMessage} jobId={job.id} compact />
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-2">
                        {job.status === 'failed' && (
                          <form action={retryAnalysisJobAction}>
                            <input type="hidden" name="jobId" value={job.id} />
                            <Button type="submit" size="sm" variant="outline">
                              Retry
                            </Button>
                          </form>
                        )}
                        {['queued', 'running'].includes(job.status) && (
                          <form action={cancelAnalysisJobAction}>
                            <input type="hidden" name="jobId" value={job.id} />
                            <Button type="submit" size="sm" variant="destructive">
                              Cancel
                            </Button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

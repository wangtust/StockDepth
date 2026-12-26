import { ErrorPresentation } from '@/components/error-presentation';
import { LiveAnalysisRefresh } from '@/components/live-analysis-refresh';
import { AnalysisUsage, type UsageJob } from '@/components/analysis-usage';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/page-header';
import { Search } from 'lucide-react';
import { requirePlatformAdmin } from '@/lib/auth/admin';
import { backendJson } from '@/lib/backend/server-api';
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
  const pageSize = 50;

  type AdminJobRow = {
    costTotal: string | null; costComplete: boolean; id: number; ticker: string; tradeDate: string;
    status: string; hiddenAt: string | null; externalStatus: string | null; externalPid: number | null;
    errorMessage: string | null; createdAt: Date; inputTokens: number | null; outputTokens: number | null;
    totalTokens: number | null; tokenUsageComplete: boolean; startedAt: string | null; completedAt: string | null;
    userEmail: string | null;
  };
  const jobsParams = new URLSearchParams();
  if (statusFilter !== 'all') jobsParams.set('status', statusFilter);
  if (query) jobsParams.set('q', query);
  if (cursor) jobsParams.set('before', String(cursor));
  const jobsData = await backendJson<{ rows: AdminJobRow[]; nextCursor: number | null }>(`/api/admin/jobs?${jobsParams}`);
  const rows = jobsData?.rows ?? [];
  const nextCursor = jobsData?.nextCursor ?? undefined;
  function pageHref(next?: number) {
    const params = new URLSearchParams({ status: statusFilter, q: query });
    if (next) params.set('before', String(next));
    return `/admin/jobs?${params.toString()}`;
  }

  return (
    <div className="space-y-6">
      <LiveAnalysisRefresh enabled={rows.some(job => ['running', 'queued'].includes(job.status))} />
      <PageHeader
        title="Analysis Jobs"
        description="Inspect queue state, retry failures, and cancel queued or running jobs."
      >
        <form className="flex flex-wrap gap-2" action="/admin/jobs">
          <Select
            name="status"
            defaultValue={statusFilter}
            className="h-9 w-auto min-w-[120px]"
          >
            {statusOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input name="q" placeholder="Ticker or user" defaultValue={query} className="w-52 pl-9" />
          </div>
          <Button type="submit" variant="outline" className="rounded-lg">
            Filter
          </Button>
        </form>
      </PageHeader>

      <div className="flex gap-2">
        {cursor && <Button asChild variant="outline" className="rounded-lg"><Link href={pageHref()}>Newest</Link></Button>}
        {nextCursor && <Button asChild variant="outline" className="rounded-lg"><Link href={pageHref(nextCursor)}>Older jobs</Link></Button>}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Jobs</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-3 pr-4 font-medium">Job</th>
                  <th className="py-3 pr-4 font-medium">Owner</th>
                  <th className="py-3 pr-4 font-medium">Status</th>
                  <th className="py-3 pr-4 font-medium">Timing</th>
                  <th className="py-3 pr-4 font-medium">Error</th>
                  <th className="py-3 pr-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((job) => (
                  <tr key={job.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-950 tabular">
                        #{job.id} {job.ticker}
                      </div>
                      <div className="text-xs text-slate-500 tabular">{job.tradeDate}</div>
                      <Button asChild size="sm" variant="outline" className="mt-2 rounded-lg">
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
                    <td className="py-3 pr-4 text-xs text-slate-600 tabular">
                      <div>Created {formatAdminDateTime(job.createdAt)}</div>
                      {job.startedAt && <div>Started {formatAdminDate(job.startedAt)}</div>}
                      {job.completedAt && (
                        <div>Completed {formatAdminDate(job.completedAt)}</div>
                      )}
                      <AnalysisUsage showDiagnostics job={job as unknown as UsageJob} compact />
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
                            <Button type="submit" size="sm" variant="outline" className="rounded-lg">
                              Retry
                            </Button>
                          </form>
                        )}
                        {['queued', 'running'].includes(job.status) && (
                          <form action={cancelAnalysisJobAction}>
                            <input type="hidden" name="jobId" value={job.id} />
                            <Button type="submit" size="sm" variant="destructive" className="rounded-lg">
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

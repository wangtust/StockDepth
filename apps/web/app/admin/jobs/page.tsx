import { ErrorPresentation } from '@/components/error-presentation';
import { LiveAnalysisRefresh } from '@/components/live-analysis-refresh';
import { AnalysisUsage, type UsageJob } from '@/components/analysis-usage';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/page-header';
import { Search } from 'lucide-react';
import { Select } from '@/components/ui/select';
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

type AdminJobRow = {
  costTotal: string | null; costComplete: boolean; id: number; ticker: string; tradeDate: string;
  status: string; hiddenAt: string | null; externalStatus: string | null; externalPid: number | null;
  errorMessage: string | null; createdAt: Date; inputTokens: number | null; outputTokens: number | null;
  totalTokens: number | null; tokenUsageComplete: boolean; startedAt: string | null; completedAt: string | null;
  userEmail: string | null;
};

export default async function AdminJobsPage({ searchParams }: PageProps) {
  await requirePlatformAdmin();
  const { status = 'all', q = '', before } = await searchParams;
  const statusFilter = statusOptions.includes(status) ? status : 'all';
  const query = q.trim();

  const cursor = before && /^[1-9]\d*$/.test(before) && Number.isSafeInteger(Number(before))
    && Number(before) <= 2147483647 ? Number(before) : undefined;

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

  const columns: DataTableColumn<AdminJobRow>[] = [
    {
      id: 'job',
      header: 'Job',
      sortable: true,
      sortValue: (row) => row.id,
      cell: (job) => (
        <div className="min-w-[180px]">
          <div className="font-medium text-foreground tabular">
            #{job.id} {job.ticker}
          </div>
          <div className="text-xs text-muted-foreground tabular">{job.tradeDate}</div>
          <Button asChild size="sm" variant="outline" className="mt-2 rounded-lg">
            <Link href={`/admin/jobs/${job.id}`}>View Report</Link>
          </Button>
        </div>
      )
    },
    {
      id: 'owner',
      header: 'Owner',
      sortable: true,
      sortValue: (row) => row.userEmail ?? '',
      cell: (job) => <div className="max-w-[200px] truncate">{job.userEmail || 'Unknown user'}</div>
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (row) => row.status,
      cell: (job) => (
        <div>
          <StatusBadge status={job.status} />
          {job.hiddenAt && <span className="ml-2 text-xs text-muted-foreground">Deleted by user</span>}
          <div className="mt-1 text-xs text-muted-foreground">
            {job.externalStatus || 'no external status'}
            {job.externalPid ? ` · pid ${job.externalPid}` : ''}
          </div>
        </div>
      )
    },
    {
      id: 'timing',
      header: 'Timing',
      cell: (job) => (
        <div className="min-w-[220px] text-xs text-muted-foreground tabular">
          <div>Created {formatAdminDateTime(job.createdAt)}</div>
          {job.startedAt && <div>Started {formatAdminDate(job.startedAt)}</div>}
          {job.completedAt && <div>Completed {formatAdminDate(job.completedAt)}</div>}
          <AnalysisUsage showDiagnostics job={job as unknown as UsageJob} compact />
          <div className="mt-1">
            Cost {job.costTotal != null ? `¥${job.costTotal}` : 'Unknown'}
            {(!job.costComplete || !job.tokenUsageComplete) && ' · Incomplete statistics'}
          </div>
        </div>
      )
    },
    {
      id: 'error',
      header: 'Error',
      cell: (job) =>
        job.status === 'failed' || job.errorMessage ? (
          <div className="max-w-[320px]">
            <ErrorPresentation error={job.errorMessage} jobId={job.id} compact />
          </div>
        ) : null
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: (job) => (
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
      )
    }
  ];

  return (
    <div className="space-y-6">
      <LiveAnalysisRefresh enabled={rows.some((job) => ['running', 'queued'].includes(job.status))} />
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
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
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
      <Card className="py-5">
        <CardContent className="px-6">
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(job) => job.id}
            caption="Analysis jobs with queue state, usage, and administrative actions"
            minWidth={1050}
            empty={
              <p className="py-10 text-center text-sm text-muted-foreground">
                No jobs match these filters.
              </p>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}

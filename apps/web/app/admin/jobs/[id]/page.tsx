import { ErrorPresentation } from '@/components/error-presentation';
import { LiveAnalysisRefresh } from '@/components/live-analysis-refresh';
import { ModelCosts } from '@/app/admin/_components/model-costs';
import { AnalysisUsage, AnalysisTimer } from '@/components/analysis-usage';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, RefreshCcw, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { requirePlatformAdmin } from '@/lib/auth/admin';
import { backendJson } from '@/lib/backend/server-api';
import { cancelAnalysisJob, retryAnalysisJob } from '@/app/admin/actions';
import {
  formatAdminDateTime,
  StatusBadge
} from '@/app/admin/_components/admin-ui';
import { AdminReportViewer } from '@/app/admin/jobs/[id]/admin-report-viewer';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ report?: string }>;
};

async function retryAnalysisJobAction(formData: FormData) {
  'use server';
  await retryAnalysisJob(formData);
}

async function cancelAnalysisJobAction(formData: FormData) {
  'use server';
  await cancelAnalysisJob(formData);
}

function parseAnalysts(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.join(', ') : value;
  } catch {
    return value;
  }
}

type AdminJobCost = { count: number; knownCount: number; total: string; complete: boolean };
type AdminJobReportRow = {
  id: number;
  reportKey: string;
  title: string;
  relativePath: string | null;
  content: string;
  updatedAt: string | null;
};
type AdminJobDetailRow = {
  id: number;
  ticker: string;
  tradeDate: string;
  status: string;
  hiddenAt: string | null;
  errorMessage: string | null;
  userEmail: string | null;
  userId: number | null;
  language: string;
  depth: number;
  analysts: string;
  provider: string | null;
  quickModel: string | null;
  deepModel: string | null;
  externalStatus: string | null;
  externalPid: number | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
  tokenUsageComplete: boolean;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
};

export default async function AdminJobDetailPage({ params, searchParams }: PageProps) {
  await requirePlatformAdmin();

  const { id } = await params;
  const { report: selectedReportParam } = await searchParams;
  const jobId = Number(id);

  if (!Number.isInteger(jobId) || jobId <= 0) {
    notFound();
  }

  const data = await backendJson<{
    job?: AdminJobDetailRow;
    cost?: AdminJobCost;
    paperCost?: AdminJobCost | null;
    reports?: AdminJobReportRow[];
  }>(`/api/admin/jobs/${jobId}`);
  const job = data?.job;
  const cost = data?.cost;
  const paperCost = data?.paperCost;
  const reports = data?.reports ?? [];

  if (!job) {
    notFound();
  }

  const selectedReport =
    reports.find((report) => report.reportKey === selectedReportParam) || reports[0];
  const facts: Array<[string, string]> = [
    ['Owner', job.userEmail || `User #${job.userId || '-'}`],
    ['Language', job.language],
    ['Depth', String(job.depth)],
    ['Analysts', parseAnalysts(job.analysts)],
    ['Provider', job.provider || 'not set'],
    ['Quick', job.quickModel || 'not set'],
    ['Deep', job.deepModel || 'not set'],
    ['External', job.externalStatus || 'no external status'],
    ['PID', job.externalPid ? String(job.externalPid) : 'no pid']
  ];

  return (
    <div className="space-y-4">
      <LiveAnalysisRefresh enabled={['running', 'queued'].includes(job.status)} />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <Button asChild variant="ghost" className="-ml-3 mb-2 rounded-lg">
            <Link href="/admin/jobs">
              <ArrowLeft className="h-4 w-4" />
              Jobs
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Trading Analysis Report: {job.ticker}
            </h1>
            <StatusBadge status={job.status} />
            {job.hiddenAt && <span className="text-sm text-muted-foreground">Deleted by user (hidden from user lists only)</span>}
          </div>
          <p className="mt-1 text-sm text-muted-foreground tabular">
            Job #{job.id} · {job.tradeDate} · {reports.length} sections · <AnalysisTimer job={job} />
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {job.status === 'failed' && (
            <form action={retryAnalysisJobAction}>
              <input type="hidden" name="jobId" value={job.id} />
              <Button type="submit" variant="outline" className="rounded-lg">
                <RefreshCcw className="h-4 w-4" />
                Retry
              </Button>
            </form>
          )}
          {['queued', 'running'].includes(job.status) && (
            <form action={cancelAnalysisJobAction}>
              <input type="hidden" name="jobId" value={job.id} />
              <Button type="submit" variant="destructive" className="rounded-lg">
                <XCircle className="h-4 w-4" />
                Cancel
              </Button>
            </form>
          )}
        </div>
      </div>

      <ModelCosts
        jobId={jobId}
        count={cost?.count ?? 0}
        knownCount={cost?.knownCount ?? 0}
        total={cost?.total ?? '0'}
        complete={job.tokenUsageComplete && (cost?.count ?? 0) > 0 && (cost?.complete ?? false)}
        version={String(job.updatedAt)}
        paper={paperCost ?? undefined}
      />
      <AnalysisUsage showDiagnostics job={job} />
      <AdminReportViewer
        jobId={jobId}
        version={String(job.updatedAt)}
        reports={reports.map((report) => ({
          id: report.id,
          reportKey: report.reportKey,
          title: report.title,
          relativePath: report.relativePath,
          content: report.content,
          updatedAtLabel: formatAdminDateTime(report.updatedAt)
        }))}
        initialReportKey={selectedReport?.reportKey}
        title={`Trading Analysis Report: ${job.ticker}`}
        subtitle="Waiting for the worker to sync report content."
        facts={[
          ...facts,
          ['Created', formatAdminDateTime(job.createdAt)],
          ['Started', formatAdminDateTime(job.startedAt)],
          ['Completed', formatAdminDateTime(job.completedAt)]
        ]}
      />

      {(job.status === 'failed' || job.errorMessage) && (
        <ErrorPresentation error={job.errorMessage} jobId={job.id} />
      )}
    </div>
  );
}

import { formatAnalysisDate } from '../date';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorPresentation } from '@/components/error-presentation';
import { analysisStatusMessage } from '@/features/analysis/client-status-message';
import { cn } from '@/lib/utils';
import { MoreHorizontal, Trash2 } from 'lucide-react';
import { getDepthLabel } from '@stockdepth/core/shared/analysis/pricing';

import { AnalysisUsage } from '@/components/analysis-usage';
import { warmAnalysisRead, StatusLabel } from '@/features/analysis/components/display';
import type { AnalysisState } from '../use-analysis';

export function JobList({ state }: { state: AnalysisState }) {
  const {
    jobsLoadError, handleVisibility, handleDeleteJob, before, setBefore, selectedJobId,
    setSelectedJobId, setSelectedReportKey, submitting, deletingJobId,
    changingVisibilityJobId, retryingJobId, error, setNotice, payload, loading, loadJobs
  } = state;

  return (
    <Card className="rounded-lg border-slate-200 py-5 shadow-sm">
      <CardHeader className="px-5">
        <div className="flex items-center justify-between gap-1">
          <CardTitle className="text-base">Jobs</CardTitle>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            {payload.jobs.length}
          </span>
        </div>
      </CardHeader>
      <CardContent className="px-5">
        <div className="mb-3 flex gap-2 empty:hidden">
          {before !== null && <Button variant="outline" size="sm" onClick={() => { setBefore(null); }}>First page</Button>}
          {payload.nextCursor && <Button variant="outline" size="sm" onClick={() => setBefore(payload.nextCursor!)}>Next page</Button>}
        </div>
        <div className="job-items space-y-2 overflow-auto pr-1">
          {loading && <p role="status" className="py-3 text-sm text-slate-500">Loading jobs…</p>}
          {jobsLoadError && (
            <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">
              <ErrorPresentation error={jobsLoadError} context="request" compact />
              <Button type="button" variant="outline" className="mt-2" onClick={() => loadJobs()}>Retry loading</Button>
            </div>
          )}
          {!loading && !jobsLoadError && payload.jobs.length === 0 && <p className="py-3 text-sm text-slate-500">No jobs yet.</p>}
          {payload.jobs.map((job) => (
            <div key={job.id} className="relative">
            <button
              className={`w-full rounded-xl border py-3 pl-3 pr-9 text-left transition ${
                selectedJobId === job.id
                  ? 'border-blue-200 bg-[#eff6ff]'
                  : 'border-transparent bg-slate-50 hover:border-slate-200 hover:bg-white'
              }`}
              aria-pressed={selectedJobId === job.id}
              onPointerEnter={() => {
                if (selectedJobId === job.id) return;
                warmAnalysisRead(`/api/analysis/jobs/${job.id}`);
                if (job.defaultReportKey && job.defaultReportKey !== 'execution') {
                  warmAnalysisRead(`/api/analysis/jobs/${job.id}?report=${encodeURIComponent(job.defaultReportKey)}`);
                }
              }}
              onClick={() => {
                setSelectedReportKey('');
                setSelectedJobId(job.id);
                if (window.matchMedia('(max-width: 1160px)').matches) {
                  state.reportPanelRef.current?.scrollIntoView({ block: 'start' });
                }
              }}
              type="button"
            >
              <div className="flex min-w-0 items-center justify-between gap-1">
                <span className="truncate font-medium text-slate-950">
                  {job.ticker}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <span className={cn('rounded-full border px-2 py-0.5 text-xs', job.visibility === 'public' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-600')}>
                    {job.visibility === 'public' ? 'Public' : 'Private'}
                  </span>
                  <StatusLabel status={job.status} />
                </div>
              </div>
              <div className="mt-1 truncate text-sm text-muted-foreground">
                {job.realtimeData ? 'Realtime' : job.tradeDate} · {getDepthLabel(job.depth)} · {job.reportCount || 0} reports
              </div>
              <div className="job-metadata mt-1 text-xs text-muted-foreground">
                Models: {job.quickModel && job.deepModel && job.quickModel !== job.deepModel
                  ? `Quick ${job.quickModel} · Deep ${job.deepModel}`
                  : job.deepModel || job.quickModel || 'Not recorded'}
              </div>
              <div className="job-metadata mt-1 text-xs text-muted-foreground">
                Created <time dateTime={job.createdAt}>{formatAnalysisDate(new Date(job.createdAt))}</time>
              </div>
              {analysisStatusMessage(job) && <p className="mt-2 text-xs text-slate-600">{analysisStatusMessage(job)}</p>}
              {(job.status === 'failed' || job.errorMessage) && <ErrorPresentation error={job.errorMessage} jobId={job.id} compact />}
              <div className="job-metadata"><AnalysisUsage job={job} compact /></div>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild id={`job-menu-trigger-${job.id}`} aria-controls={`job-menu-content-${job.id}`}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0.5 top-2 h-8 w-8"
                  aria-label={`${job.ticker} job actions`}
                  disabled={deletingJobId !== null || submitting || retryingJobId !== null || changingVisibilityJobId !== null}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" id={`job-menu-content-${job.id}`} aria-labelledby={`job-menu-trigger-${job.id}`}>
                <DropdownMenuItem
                  disabled={job.status !== 'complete' || changingVisibilityJobId !== null}
                  onSelect={() => handleVisibility(job)}
                >
                  {job.visibility === 'public' ? 'Make private' : 'Make public'}
                </DropdownMenuItem>
                {job.visibility === 'public' && job.publicId && <>
                  <DropdownMenuItem asChild>
                    <a href={`/public/jobs/${job.publicId}`} target="_blank" rel="noreferrer">View public page</a>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => {
                    if (!navigator.clipboard?.writeText) {
                      setNotice('Clipboard unavailable. Use View public page to open and copy the sharing URL.');
                      return;
                    }
                    navigator.clipboard.writeText(`${location.origin}/public/jobs/${job.publicId}`)
                      .then(() => setNotice('Link copied.'))
                      .catch(() => setNotice('Unable to copy link. Use View public page to open the sharing URL.'));
                  }}>Copy link</DropdownMenuItem>
                </>}
                <DropdownMenuItem
                  className="text-red-600 focus:bg-red-50 focus:text-red-600"
                  disabled={deletingJobId !== null || submitting || retryingJobId !== null || changingVisibilityJobId !== null}
                  onSelect={() => handleDeleteJob(job.id)}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            </div>
          ))}

        </div>
      </CardContent>
    </Card>
  );
}

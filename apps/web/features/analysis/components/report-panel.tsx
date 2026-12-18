import { ReportNavigation, useReadingSize } from '@/components/report-navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorPresentation } from '@/components/error-presentation';
import { analysisStatusMessage } from '@/features/analysis/client-status-message';
import { AnalysisProgress } from '@/components/analysis-progress';
import { MarkdownRenderer } from '@/components/markdown-renderer';
import { cn } from '@/lib/utils';
import { FileText, Loader2, Maximize2, Minimize2, RefreshCcw } from 'lucide-react';

import { ResumeWithModels } from '@/components/resume-with-models';
import { AnalysisUsage } from '@/components/analysis-usage';
import { StatusLabel, warmAnalysisRead } from './display';
import type { AnalysisState } from '../use-analysis';

export function ReportPanel({ state }: { state: AnalysisState }) {
  const reading = useReadingSize();
  const {
    reportPanelRef, reportScrollRef, selectedJob, selectedReports, usageJob, calls,
    statusJob, effectiveReportKey, selectedReport, models, handleRetryJob, selectedJobId,
    selectedReportKey, setSelectedReportKey, submitting, deletingJobId, retryingJobId,
    isReportFullscreen, setIsReportFullscreen, detail, detailError, detailLoading,
    reportLoading
  } = state;

  return (
    <Card
      ref={reportPanelRef}
      role={isReportFullscreen ? "dialog" : undefined}
      aria-modal={isReportFullscreen ? true : undefined}
      aria-label={isReportFullscreen ? "Analysis report" : undefined}
      className={cn(
        'reader-card min-w-0 gap-0 overflow-hidden bg-white py-0',
        isReportFullscreen &&
          'fixed inset-3 z-50 rounded-xl border-slate-300 shadow-2xl sm:inset-5 lg:inset-6'
      )}
    >
      <CardHeader className="reader-header border-b">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <CardTitle className="max-w-full truncate text-xl">{selectedJob?.ticker || 'Report'}</CardTitle>
            {selectedJob && <span className="text-sm text-muted-foreground">
              {selectedJob.realtimeData ? 'Realtime' : selectedJob.tradeDate}
            </span>}
            {statusJob && <StatusLabel status={statusJob.status} />}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {statusJob?.status === 'failed' && (
              <Button
                className="rounded-md"
                disabled={retryingJobId !== null || submitting || deletingJobId !== null}
                onClick={() => handleRetryJob(statusJob.id)}
                size="sm"
                type="button"
                variant="outline"
              >
                {retryingJobId === statusJob.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCcw className="h-4 w-4" />
                )}
                {retryingJobId === statusJob.id ? 'Continuing…' : 'Continue'}
              </Button>
            )}
            <button
              aria-label={
                isReportFullscreen
                  ? 'Exit report fullscreen'
                  : 'Enter report fullscreen'
              }
              className="reader-expand"
              onClick={() => setIsReportFullscreen(!isReportFullscreen)}
              title={
                isReportFullscreen
                  ? 'Exit report fullscreen'
                  : 'Enter report fullscreen'
              }
              type="button"
            >
              {isReportFullscreen ? (
                <Minimize2 className="size-4" />
              ) : (
                <Maximize2 className="size-4" />
              )}
            </button>
          </div>
        </div>
        {selectedJob && !isReportFullscreen && (
          <details className="reader-usage">
            <summary className="w-fit cursor-pointer text-xs font-medium text-muted-foreground hover:text-primary">
              Models &amp; usage
            </summary>
            <p className="mt-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
              Quick · {selectedJob.quickModel || '—'}　 Deep · {selectedJob.deepModel || '—'}
            </p>
            <AnalysisUsage job={usageJob?.id === selectedJob.id ? usageJob : selectedJob}
              calls={usageJob?.id === selectedJob.id ? calls : []} />
          </details>
        )}
        {statusJob?.status === 'failed' && <ResumeWithModels key={statusJob.id} jobId={statusJob.id} models={models} quickId={statusJob.quickModelConfigId} deepId={statusJob.deepModelConfigId} disabled={retryingJobId !== null || submitting || deletingJobId !== null} onResume={handleRetryJob} />}
        {detail?.job?.id === selectedJobId && !!detail?.resumptions?.length && <details className="mt-3 rounded-md border p-3 text-xs"><summary className="cursor-pointer">Model replacement history ({detail.resumptions.length})</summary><ul className="mt-2 space-y-2">{detail.resumptions.map((entry: {id:number;previousQuickModel:string|null;previousDeepModel:string|null;nextQuickModel:string;nextDeepModel:string;createdAt:string})=><li key={entry.id}>{new Date(entry.createdAt).toLocaleString('en-US')} · Quick: {entry.previousQuickModel||'—'} → {entry.nextQuickModel} · Deep: {entry.previousDeepModel||'—'} → {entry.nextDeepModel}</li>)}</ul></details>}

        {statusJob && analysisStatusMessage(statusJob) && <p role="status" className="text-sm text-slate-600">{analysisStatusMessage(statusJob)}</p>}
        {statusJob && (statusJob.status === 'failed' || statusJob.errorMessage) && <ErrorPresentation error={statusJob.errorMessage} jobId={statusJob.id} />}
        <ReportNavigation reports={selectedReports} active={effectiveReportKey}
          select={setSelectedReportKey} reading={reading}
          preload={key => warmAnalysisRead(`/api/analysis/jobs/${selectedJobId}?report=${encodeURIComponent(key)}`)} />
      </CardHeader>
      <CardContent className="min-h-0 flex-1 overflow-hidden p-0">
        {selectedReports.length > 0 ? (
          <article
            ref={reportScrollRef}
            key={`${selectedJobId}-${selectedReport?.reportKey || selectedReportKey}`}
            tabIndex={0}
            aria-label="Report content"
            className="reader-scroll"
            style={{ fontSize: effectiveReportKey === 'progress' ? undefined : reading.size }}
          >
            {!selectedReport ? <p role="status">Loading report…</p> : selectedReport.reportKey === 'progress' ? <AnalysisProgress content={selectedReport.content} running={statusJob?.status === 'running'} /> : <MarkdownRenderer
              content={selectedReport?.content || ''}
              className="min-w-0"
            />}
            {selectedReport && selectedReport.reportKey !== 'progress' && <button type="button"
              className="mx-auto mt-10 block text-sm font-medium text-primary"
              onClick={() => { reportScrollRef.current?.scrollTo(0, 0); reportScrollRef.current?.focus(); }}>
              ↑ Back to top
            </button>}
          </article>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 bg-white px-6 text-center">
            <span className="rounded-full bg-blue-50 p-4 text-primary"><FileText size={26} strokeWidth={1.6} /></span>
            {!selectedJobId && !detailLoading && <h2 className="text-xl font-semibold">Your research starts here</h2>}
            <p className="max-w-sm text-sm text-muted-foreground">
              {detailError ? 'Unable to load reports. Use Retry above.' : detailLoading || reportLoading ? 'Loading reports…' : selectedJobId ? 'No saved reports yet.' : 'Choose a ticker and start a new analysis to see your first report.'}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

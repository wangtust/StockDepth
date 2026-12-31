"use client";

import { useEffect, useRef, useState } from "react";
import { preload } from "swr";
import {
  FileSearch,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCcw
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorPresentation } from "@/components/error-presentation";
import { AnalysisProgress } from "@/components/analysis-progress";
import { AnalysisUsage, type UsageCall, type UsageJob } from "@/components/analysis-usage";
import { ResumeWithModels, type ResumeSelection } from "@/components/resume-with-models";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { analysisFetcher } from "@/lib/http/analysis-fetcher";
import { analysisStatusMessage } from "@/lib/analysis/client-status-message";
import { analysisKeys } from "@/features/analysis/api";
import type {
  AnalysisJob,
  AnalysisModelOption,
  AnalysisReport,
  JobDetailJob,
  JobResumption,
  StatusJobSource
} from "@/features/analysis/types";
import { cn } from "@/lib/utils";

export type AnalysisReportPanelProps = {
  /** Selected job id; drives article remount key and hover prefetch. */
  jobId: number | null;
  selectedJob: AnalysisJob | null;
  /** Gated detail job when it matches the selection, else null. */
  usageJob: JobDetailJob | null;
  /** Gated status source for messages/errors/continue. */
  statusJob: StatusJobSource | null;
  /** Gated, 'execution'-filtered report list. */
  reports: AnalysisReport[];
  selectedReport: AnalysisReport | undefined;
  effectiveReportKey: string;
  calls: UsageCall[];
  resumptions: JobResumption[];
  detailLoading: boolean;
  reportLoading: boolean;
  detailError: string;
  models: AnalysisModelOption[];
  retryingJobId: number | null;
  actionsBusy: boolean;
  onSelectReportKey: (key: string) => void;
  onRetryJob: (id: number) => void;
  onResume: (id: number, selection: ResumeSelection) => Promise<boolean>;
};

function warm(url: string) {
  void preload(url, analysisFetcher).catch(() => {});
}

/** AnalysisJob/JobDetailJob -> UsageJob adapter (API nullables normalized). */
function toUsageJob(job: JobDetailJob): UsageJob {
  return {
    status: job.status ?? "",
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    updatedAt: job.updatedAt ?? "",
    inputTokens: job.inputTokens ?? undefined,
    outputTokens: job.outputTokens ?? undefined,
    totalTokens: job.totalTokens ?? undefined,
    tokenUsageComplete: job.tokenUsageComplete
  };
}

/**
 * Report reading surface: section switcher, run details, live status,
 * failure continuation, and the fullscreen reading mode.
 *
 * Frozen contracts: `Enter/Exit report fullscreen` aria-labels, dialog
 * semantics (role/aria-modal/overflow/Tab trap/ESC/focus + inert restore),
 * article scroll restoration, and the empty/loading state copy.
 */
export function AnalysisReportPanel({
  jobId,
  selectedJob,
  usageJob,
  statusJob,
  reports,
  selectedReport,
  effectiveReportKey,
  calls,
  resumptions,
  detailLoading,
  reportLoading,
  detailError,
  models,
  retryingJobId,
  actionsBusy,
  onSelectReportKey,
  onRetryJob,
  onResume
}: AnalysisReportPanelProps) {
  const [isReportFullscreen, setIsReportFullscreen] = useState(false);
  const reportPanelRef = useRef<HTMLDivElement | null>(null);
  const reportScrollRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isReportFullscreen) {
      return;
    }

    const previousFocus = document.activeElement as HTMLElement | null;
    const previousScroll = reportScrollRef.current?.scrollTop || 0;
    const panel = reportPanelRef.current;
    const siblings: Array<{ element: HTMLElement; inert: boolean }> = [];
    let child: HTMLElement | null = panel;
    while (child?.parentElement) {
      for (const sibling of Array.from(child.parentElement.children)) {
        if (sibling !== child && sibling instanceof HTMLElement) {
          siblings.push({ element: sibling, inert: sibling.inert });
          sibling.inert = true;
        }
      }
      child = child.parentElement;
    }
    panel
      ?.querySelector<HTMLElement>('button[aria-label="Exit report fullscreen"]')
      ?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Tab" && panel) {
        const items = Array.from(
          panel.querySelectorAll<HTMLElement>(
            'button:not(:disabled), select:not(:disabled), input:not(:disabled), a[href], summary, [tabindex="0"]'
          )
        ).filter((el) => el.getClientRects().length > 0);
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
      if (event.key === "Escape") {
        setIsReportFullscreen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      siblings.forEach(({ element, inert }) => {
        element.inert = inert;
      });
      if (reportScrollRef.current) reportScrollRef.current.scrollTop = previousScroll;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [isReportFullscreen]);

  const statusMessage = statusJob
    ? analysisStatusMessage({
        status: statusJob.status ?? "",
        externalStatus: statusJob.externalStatus
      })
    : "";

  return (
    <>
      {isReportFullscreen && (
        <button
          aria-label="Exit report fullscreen"
          className="fixed inset-0 z-40 bg-slate-950/25 backdrop-blur-sm"
          onClick={() => setIsReportFullscreen(false)}
          type="button"
        />
      )}
      <Card
        ref={reportPanelRef}
        role={isReportFullscreen ? "dialog" : undefined}
        aria-modal={isReportFullscreen ? true : undefined}
        aria-label={isReportFullscreen ? "Analysis report" : undefined}
        className={cn(
          "min-w-0 gap-0 overflow-hidden py-0 transition-all duration-300 ease-out",
          isReportFullscreen
            ? "fixed inset-3 z-50 rounded-2xl border-border shadow-2xl sm:inset-5 lg:inset-6"
            : "bg-card shadow-soft"
        )}
      >
        <CardHeader className="gap-3 border-b border-border bg-muted/30 px-5 py-4 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2 text-base text-foreground">
                <span className="flex size-8 items-center justify-center rounded-lg bg-info-soft text-info">
                  <FileSearch className="h-4 w-4" />
                </span>
                Report
              </CardTitle>
              <p className="mt-1.5 truncate text-sm text-muted-foreground">
                {selectedJob
                  ? `${selectedJob.ticker} · ${selectedJob.realtimeData ? "Realtime" : selectedJob.tradeDate}`
                  : "Select a completed or running job to view saved reports."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {statusJob?.status === "failed" && (
                <Button
                  className="rounded-lg"
                  disabled={retryingJobId !== null || actionsBusy}
                  onClick={() => onRetryJob(statusJob.id)}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {retryingJobId === statusJob.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCcw className="h-4 w-4" />
                  )}
                  {retryingJobId === statusJob.id ? "Continuing…" : "Continue"}
                </Button>
              )}
              <button
                aria-label={
                  isReportFullscreen
                    ? "Exit report fullscreen"
                    : "Enter report fullscreen"
                }
                className="flex size-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground shadow-sm transition hover:border-success/40 hover:bg-success-soft hover:text-success focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                onClick={() => setIsReportFullscreen(!isReportFullscreen)}
                title={
                  isReportFullscreen
                    ? "Exit report fullscreen"
                    : "Enter report fullscreen"
                }
                type="button"
              >
                {isReportFullscreen ? (
                  <Minimize2 className="size-4" />
                ) : (
                  <Maximize2 className="size-4" />
                )}
              </button>
              {reports.length > 0 && (
                <span className="w-fit rounded-full bg-success-soft px-3 py-1 text-xs font-medium text-success-soft-foreground ring-1 ring-success/20 tabular">
                  {reports.length} sections
                </span>
              )}
            </div>
          </div>

          {(selectedJob || (usageJob && resumptions.length > 0)) && (
            <details className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
              <summary className="cursor-pointer font-medium text-foreground select-none">
                Run details
              </summary>
              <div className="mt-2 space-y-2">
                {selectedJob && (
                  <AnalysisUsage
                    job={toUsageJob(usageJob?.id === selectedJob.id ? usageJob : selectedJob)}
                    calls={usageJob?.id === selectedJob.id ? calls : []}
                  />
                )}
                {usageJob && resumptions.length > 0 && (
                  <div>
                    <p className="font-medium text-foreground">
                      Model replacement history ({resumptions.length})
                    </p>
                    <ul className="mt-1 space-y-1">
                      {resumptions.map((entry) => (
                        <li key={entry.id}>
                          {new Date(entry.createdAt).toLocaleString("en-US")} · Quick:{" "}
                          {entry.previousQuickModel || "—"} → {entry.nextQuickModel} · Deep:{" "}
                          {entry.previousDeepModel || "—"} → {entry.nextDeepModel}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </details>
          )}
          {statusMessage && (
            <p role="status" className="text-sm text-muted-foreground">
              {statusMessage}
            </p>
          )}
          {statusJob && (statusJob.status === "failed" || statusJob.errorMessage) && (
            <ErrorPresentation error={statusJob.errorMessage} jobId={statusJob.id} />
          )}
          {statusJob?.status === "failed" && (
            <ResumeWithModels
              key={statusJob.id}
              jobId={statusJob.id}
              models={models}
              quickId={statusJob.quickModelConfigId}
              deepId={statusJob.deepModelConfigId}
              disabled={retryingJobId !== null || actionsBusy}
              onResume={onResume}
            />
          )}
          {reports.length > 0 && (
            <div
              className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
              aria-label="Report sections"
            >
              {reports.map((report) => (
                <Button
                  aria-pressed={effectiveReportKey === report.reportKey}
                  key={report.id}
                  type="button"
                  size="sm"
                  variant={effectiveReportKey === report.reportKey ? "default" : "outline"}
                  className={cn(
                    "max-w-[240px] shrink-0 overflow-hidden text-ellipsis rounded-lg",
                    effectiveReportKey === report.reportKey &&
                      "bg-foreground text-background hover:bg-foreground/90"
                  )}
                  onPointerEnter={() => {
                    if (effectiveReportKey !== report.reportKey && jobId !== null) {
                      warm(analysisKeys.report(jobId, report.reportKey));
                    }
                  }}
                  onFocus={() => {
                    if (effectiveReportKey !== report.reportKey && jobId !== null) {
                      warm(analysisKeys.report(jobId, report.reportKey));
                    }
                  }}
                  onClick={() => onSelectReportKey(report.reportKey)}
                >
                  {report.reportKey === "progress" ? "Interactions" : report.title}
                </Button>
              ))}
            </div>
          )}
        </CardHeader>
        <CardContent className="min-h-0 flex-1 p-0">
          {reports.length > 0 ? (
            <article
              ref={reportScrollRef}
              key={`${jobId}-${selectedReport?.reportKey || effectiveReportKey}`}
              className={cn(
                "scrollbar-slim min-w-0 overflow-auto bg-card px-4 py-5 sm:px-6 sm:py-6 lg:px-8",
                isReportFullscreen
                  ? "h-full min-h-0"
                  : "min-h-[280px] sm:min-h-[420px] lg:h-[calc(100dvh-280px)] lg:min-h-[640px]"
              )}
            >
              {!selectedReport ? (
                <p role="status">Loading report…</p>
              ) : selectedReport.reportKey === "progress" ? (
                <AnalysisProgress
                  content={selectedReport.content}
                  running={statusJob?.status === "running"}
                />
              ) : (
                <MarkdownRenderer
                  content={selectedReport.content}
                  className="mx-auto w-full max-w-[80ch] min-w-0 [overflow-wrap:anywhere] [&_pre]:max-w-full [&_pre]:[overflow-wrap:normal] [&_figure]:min-w-0 [&_table]:[overflow-wrap:normal]"
                />
              )}
            </article>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 bg-card px-6 py-12 text-center sm:py-14">
              <span className="flex size-11 items-center justify-center rounded-full bg-muted ring-1 ring-border">
                <FileSearch className="size-5 text-muted-foreground" />
              </span>
              <p className="max-w-sm text-sm leading-6 text-muted-foreground">
                {detailError
                  ? "Unable to load reports. Use Retry above."
                  : detailLoading || reportLoading
                    ? "Loading reports…"
                    : jobId
                      ? "No saved reports yet."
                      : "Select a completed or running job to view saved reports."}
              </p>
              {!detailError && !detailLoading && !reportLoading && jobId && (
                <p className="max-w-sm text-xs text-muted-foreground/70">
                  Each section of the run appears here as the agents finish it.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}

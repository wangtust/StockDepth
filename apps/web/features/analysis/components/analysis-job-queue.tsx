"use client";

import { preload } from "swr";
import { MoreHorizontal, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/ui/status-badge";
import { CursorPagination } from "@/components/ui/pagination";
import { SkeletonList } from "@/components/ui/skeleton";
import { ErrorPresentation } from "@/components/error-presentation";
import { analysisStatusMessage } from "@/lib/analysis/client-status-message";
import { analysisFetcher } from "@/lib/http/analysis-fetcher";
import { analysisKeys } from "@/features/analysis/api";
import { formatAnalysisDate } from "@/features/analysis/format";
import type { AnalysisJob } from "@/features/analysis/types";
import { getDepthLabel } from "@core/analysis/pricing";
import { cn } from "@/lib/utils";

export type AnalysisJobQueueProps = {
  jobs: AnalysisJob[];
  selectedJobId: number | null;
  onSelect: (id: number) => void;
  loading: boolean;
  /** List load error message (empty when healthy). */
  error: string;
  onRetryLoad: () => void;
  retrying: boolean;
  before: number | null;
  nextCursor?: number | null;
  onFirstPage: () => void;
  onNextPage: (cursor: number) => void;
  /** Any workspace mutation in flight (menus + triggers disable). */
  actionsBusy: boolean;
  deletingJobId: number | null;
  onToggleVisibility: (job: AnalysisJob) => void;
  onDelete: (id: number) => void;
  onCopyLink: (job: AnalysisJob) => void;
};

function warm(url: string) {
  // Fetch only on user intent; SWR shares the promise with the subsequent click.
  void preload(url, analysisFetcher).catch(() => {});
}

/**
 * Queue list with cursor pagination and per-job actions. The trigger
 * aria-label (`${ticker} job actions`), the Delete menu item, and the
 * window.confirm deletion flow are frozen test contracts.
 */
export function AnalysisJobQueue({
  jobs,
  selectedJobId,
  onSelect,
  loading,
  error,
  onRetryLoad,
  retrying,
  before,
  nextCursor,
  onFirstPage,
  onNextPage,
  actionsBusy,
  deletingJobId,
  onToggleVisibility,
  onDelete,
  onCopyLink
}: AnalysisJobQueueProps) {
  const showSkeleton = loading && jobs.length === 0;
  const hasPagination = before !== null || (nextCursor !== undefined && nextCursor !== null);

  return (
    <Card className="py-5">
      <CardHeader className="px-5">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-base">Jobs</CardTitle>
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground tabular">
            {jobs.length}
          </span>
        </div>
      </CardHeader>
      <CardContent className="px-5">
        {hasPagination && (
          <CursorPagination
            className="mb-3"
            canPrevious={before !== null}
            canNext={nextCursor !== undefined && nextCursor !== null}
            onPrevious={onFirstPage}
            onNext={() => onNextPage(nextCursor!)}
            disabled={loading}
          />
        )}
        <div className="scrollbar-slim max-h-[420px] space-y-2 overflow-auto pr-1">
          {showSkeleton && (
            <>
              <SkeletonList rows={3} />
              <span className="sr-only">Loading jobs…</span>
            </>
          )}
          {error && (
            <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              <ErrorPresentation error={error} context="request" compact />
              <Button
                type="button"
                variant="outline"
                className="mt-2 rounded-lg"
                onClick={onRetryLoad}
                disabled={retrying}
                aria-busy={retrying}
              >
                Retry loading
              </Button>
            </div>
          )}
          {!showSkeleton && !error && jobs.length === 0 && (
            <p className="py-3 text-sm text-muted-foreground">No jobs yet.</p>
          )}
          {jobs.map((job) => (
            <div key={job.id} className="relative">
              <button
                className={cn(
                  "w-full rounded-xl border py-3 pl-3.5 pr-12 text-left transition",
                  selectedJobId === job.id
                    ? "border-success/40 bg-success-soft/60 shadow-sm ring-1 ring-success/20"
                    : "border-border bg-card hover:border-border/70 hover:bg-muted/30"
                )}
                aria-pressed={selectedJobId === job.id}
                onPointerEnter={() => {
                  if (selectedJobId === job.id) return;
                  warm(analysisKeys.job(job.id));
                  if (job.defaultReportKey && job.defaultReportKey !== "execution") {
                    warm(analysisKeys.report(job.id, job.defaultReportKey));
                  }
                }}
                onClick={() => onSelect(job.id)}
                type="button"
              >
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <span className="truncate font-semibold text-foreground">{job.ticker}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-xs",
                        job.visibility === "public"
                          ? "border-success/30 bg-success-soft text-success-soft-foreground"
                          : "border-border bg-muted text-muted-foreground"
                      )}
                    >
                      {job.visibility === "public" ? "Public" : "Private"}
                    </span>
                    <StatusBadge status={job.status} dot />
                  </div>
                </div>
                <div className="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground tabular">
                  <time dateTime={job.createdAt} className="shrink-0">
                    {formatAnalysisDate(new Date(job.createdAt))}
                  </time>
                  <span aria-hidden="true" className="shrink-0">·</span>
                  <span className="shrink-0">
                    {job.realtimeData ? "Realtime" : getDepthLabel(job.depth)}
                  </span>
                  <span aria-hidden="true" className="shrink-0">·</span>
                  <span className="shrink-0">{job.reportCount || 0} reports</span>
                  <span aria-hidden="true" className="shrink-0">·</span>
                  <span className="truncate">{job.deepModel || job.quickModel || "Models not recorded"}</span>
                </div>
                {analysisStatusMessage(job) && (
                  <p className="mt-1.5 truncate text-xs text-muted-foreground">
                    {analysisStatusMessage(job)}
                  </p>
                )}
                {(job.status === "failed" || job.errorMessage) && (
                  <ErrorPresentation error={job.errorMessage} jobId={job.id} compact />
                )}
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  asChild
                  id={`job-menu-trigger-${job.id}`}
                  aria-controls={`job-menu-content-${job.id}`}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-1.5 top-1.5 h-8 w-8 rounded-lg"
                    aria-label={`${job.ticker} job actions`}
                    disabled={actionsBusy || deletingJobId !== null}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  id={`job-menu-content-${job.id}`}
                  aria-labelledby={`job-menu-trigger-${job.id}`}
                >
                  <DropdownMenuItem
                    disabled={job.status !== "complete" || actionsBusy}
                    onSelect={() => onToggleVisibility(job)}
                  >
                    {job.visibility === "public" ? "Make private" : "Make public"}
                  </DropdownMenuItem>
                  {job.visibility === "public" && job.publicId && (
                    <>
                      <DropdownMenuItem asChild>
                        <a href={`/public/jobs/${job.publicId}`} target="_blank" rel="noreferrer">
                          View public page
                        </a>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onCopyLink(job)}>
                        Copy link
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuItem
                    className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                    disabled={actionsBusy || deletingJobId !== null}
                    onSelect={() => onDelete(job.id)}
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

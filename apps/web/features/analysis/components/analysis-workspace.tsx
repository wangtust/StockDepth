"use client";

/**
 * Analysis workbench orchestration.
 *
 * Default export name `AnalysisClient` and the `initialPayload` prop are
 * frozen test contracts (the page shell re-exports this component). All
 * data access goes through features/analysis hooks; mutations go through
 * features/analysis/api and normalize errors via `presentActionError`.
 *
 * Frozen behavior preserved from the pre-refactor single-file client:
 * action locks (double-submit guard), conditional polling, report revision
 * refresh, optimistic visibility mutation, window.confirm deletion (test
 * contract debt), and the exact notice/error copy asserted by CI suites.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { RefreshCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ErrorPresentation } from "@/components/error-presentation";
import { PageHeader } from "@/components/page-header";
import { ApiError } from "@/lib/api/client";
import {
  AnalysisActionError,
  presentActionError
} from "@/lib/analysis/action-error";
import type { PresentedError } from "@/lib/analysis/error-presentation";
import {
  canRetainAnalysisData
} from "@/lib/http/analysis-fetcher";
import { LIVE_JOB_STATUSES } from "@/features/analysis/types";
import {
  createJob,
  deleteJob,
  retryJob,
  setJobVisibility
} from "@/features/analysis/api";
import {
  useJobDetail,
  useJobReport,
  useJobsList
} from "@/features/analysis/hooks";
import { AnalysisComposer } from "./analysis-composer";
import { AnalysisJobQueue } from "./analysis-job-queue";
import { AnalysisReportPanel } from "./analysis-report-panel";
import type { UsageCall } from "@/components/analysis-usage";
import type { ResumeSelection } from "@/components/resume-with-models";
import type {
  AnalysisJob,
  AnalysisReport,
  CreateJobInput,
  JobDetailJob,
  JobResumption,
  JobsPayload,
  StatusJobSource
} from "@/features/analysis/types";
import { cn } from "@/lib/utils";

/** Bridge typed client errors into the frozen action-error classifier. */
function toActionError(error: unknown): unknown {
  if (error instanceof ApiError) {
    return new AnalysisActionError(error.status, error.message);
  }
  return error;
}

export default function AnalysisClient({
  initialPayload
}: {
  initialPayload: JobsPayload;
}) {
  const [before, setBefore] = useState<number | null>(null);
  const {
    data,
    error: listError,
    isLoading: loading,
    mutate: loadJobs
  } = useJobsList({
    before,
    fallbackData: before === null ? initialPayload : undefined
  });
  const payload = data ?? { ...initialPayload, jobs: [] };
  const jobsLoadError = listError?.message || "";

  const [selectedJobId, setSelectedJobId] = useState<number | null>(
    initialPayload.jobs[0]?.id ?? null
  );
  const [selectedReportKey, setSelectedReportKey] = useState<string>("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<PresentedError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingJobId, setDeletingJobId] = useState<number | null>(null);
  const [changingVisibilityJobId, setChangingVisibilityJobId] = useState<number | null>(null);
  const [retryingJobId, setRetryingJobId] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const actionLock = useRef(false);
  const refreshLock = useRef(false);

  const selectedJob = useMemo(
    () => payload.jobs.find((job) => job.id === selectedJobId),
    [payload.jobs, selectedJobId]
  );

  const {
    data: detail,
    error: detailError,
    isLoading: detailLoading,
    mutate: refreshDetail
  } = useJobDetail(selectedJobId);
  const selectedReports: AnalysisReport[] =
    canRetainAnalysisData(detailError) && detail?.job?.id === selectedJobId
      ? (detail?.reports || []).filter((report) => report.reportKey !== "execution")
      : [];
  const usageJob: JobDetailJob | null =
    canRetainAnalysisData(detailError) && detail?.job?.id === selectedJobId
      ? detail?.job || null
      : null;
  const calls: UsageCall[] =
    canRetainAnalysisData(detailError) && detail?.job?.id === selectedJobId
      ? detail?.calls || []
      : [];
  const resumptions: JobResumption[] =
    canRetainAnalysisData(detailError) && detail?.job?.id === selectedJobId
      ? detail?.resumptions || []
      : [];
  const statusJob: StatusJobSource | null =
    usageJob?.id === selectedJobId ? usageJob : selectedJob ?? null;

  const effectiveReportKey = selectedReports.some((report) => report.reportKey === selectedReportKey)
    ? selectedReportKey
    : (selectedReports.find((report) => report.reportKey === "progress") || selectedReports[0])
        ?.reportKey ||
      (selectedJob?.defaultReportKey !== "execution" ? selectedJob?.defaultReportKey : "") ||
      "";

  const reportStatus = usageJob?.status || selectedJob?.status || "";
  const {
    data: reportData,
    error: reportError,
    isLoading: reportLoading,
    mutate: refreshReport
  } = useJobReport(
    selectedJobId,
    effectiveReportKey,
    LIVE_JOB_STATUSES.has(reportStatus)
  );
  const selectedReport: AnalysisReport | undefined =
    canRetainAnalysisData(detailError) &&
    canRetainAnalysisData(reportError) &&
    reportData?.report?.reportKey === effectiveReportKey
      ? reportData?.report
      : undefined;

  // Refresh the open report when its revision changes or a live job finishes.
  const previousDetail = useRef<{
    id: number;
    status: string;
    revision: string;
    key: string;
  } | null>(null);
  useEffect(() => {
    if (!usageJob) return;
    const revision =
      selectedReports.find((report) => report.reportKey === effectiveReportKey)?.updatedAt || "";
    const previous = previousDetail.current;
    if (
      previous?.id === usageJob.id &&
      previous.key === effectiveReportKey &&
      (previous.revision !== revision ||
        (LIVE_JOB_STATUSES.has(previous.status) &&
          !LIVE_JOB_STATUSES.has(usageJob.status ?? "")))
    ) {
      refreshReport();
    }
    previousDetail.current = {
      id: usageJob.id,
      status: usageJob.status ?? "",
      revision,
      key: effectiveReportKey
    };
  }, [usageJob?.id, usageJob?.status, selectedReports, effectiveReportKey, refreshReport]);

  // Follow the queue when the selected job disappears (deleted/paged out).
  useEffect(() => {
    if (
      !loading &&
      !listError &&
      !payload.jobs.some((job) => job.id === selectedJobId)
    ) {
      setSelectedJobId(payload.jobs[0]?.id ?? null);
    }
  }, [payload.jobs, selectedJobId, loading, listError]);

  const requestError = detailError?.message || reportError?.message || "";

  const loadJobDetail = useCallback(async () => {
    await Promise.all([refreshDetail(), refreshReport()]);
  }, [refreshDetail, refreshReport]);

  async function handleRefresh() {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setRefreshing(true);
    setError(null);
    try {
      await Promise.all([loadJobs(), loadJobDetail()]);
    } finally {
      refreshLock.current = false;
      setRefreshing(false);
    }
  }

  async function handleSubmit(input: CreateJobInput) {
    if (actionLock.current) return;
    actionLock.current = true;
    setNotice("");
    setSubmitting(true);
    setError(null);
    try {
      const result = await createJob(input);
      await loadJobs();
      setSelectedReportKey("");
      setSelectedJobId(result.job.id);
      setNotice("Analysis queued.");
    } catch (err) {
      setError(presentActionError(toActionError(err), "queue"));
    } finally {
      actionLock.current = false;
      setSubmitting(false);
    }
  }

  async function handleVisibility(job: AnalysisJob) {
    if (actionLock.current) return;
    actionLock.current = true;
    setChangingVisibilityJobId(job.id);
    setError(null);
    setNotice("");
    const visibility = job.visibility === "public" ? "private" : "public";
    try {
      const result = await setJobVisibility(job.id, visibility);
      // Optimistic list update: the write already succeeded; revalidate lazily.
      await loadJobs(
        (current) =>
          current
            ? {
                ...current,
                jobs: current.jobs.map((item) =>
                  item.id === job.id
                    ? {
                        ...item,
                        visibility: result.visibility,
                        publicId: result.publicId
                      }
                    : item
                )
              }
            : current,
        { revalidate: false }
      );
      setNotice(`Job is now ${visibility}.`);
    } catch (err) {
      setError(presentActionError(toActionError(err), "visibility"));
    } finally {
      actionLock.current = false;
      setChangingVisibilityJobId(null);
    }
  }

  async function handleDeleteJob(id: number) {
    // window.confirm retained: frozen CI suites assert this flow exactly.
    if (
      actionLock.current ||
      !window.confirm("Delete this job from your list? You can restore it from Recently deleted.")
    ) {
      return;
    }
    actionLock.current = true;
    setNotice("");
    setDeletingJobId(id);
    setError(null);
    try {
      await deleteJob(id);
      if (selectedJobId === id) {
        setSelectedReportKey("");
        setSelectedJobId(null);
      }
      await loadJobs();
      setNotice("Job deleted.");
    } catch (err) {
      setError(presentActionError(toActionError(err), "delete"));
    } finally {
      actionLock.current = false;
      setDeletingJobId(null);
    }
  }

  async function handleRetryJob(
    id: number,
    replacement?: ResumeSelection
  ): Promise<boolean> {
    if (actionLock.current) return false;
    actionLock.current = true;
    setNotice("");
    setRetryingJobId(id);
    setError(null);
    try {
      await retryJob(id, replacement);
      await loadJobs();
      await loadJobDetail();
      setNotice(replacement ? "" : "Analysis continuation requested.");
      return true;
    } catch (err) {
      setError(presentActionError(toActionError(err), "continue"));
      return false;
    } finally {
      actionLock.current = false;
      setRetryingJobId(null);
    }
  }

  function handleCopyLink(job: AnalysisJob) {
    if (!navigator.clipboard?.writeText) {
      setNotice("Clipboard unavailable. Use View public page to open and copy the sharing URL.");
      return;
    }
    navigator.clipboard
      .writeText(`${location.origin}/public/jobs/${job.publicId}`)
      .then(() => setNotice("Link copied."))
      .catch(() =>
        setNotice("Unable to copy link. Use View public page to open the sharing URL.")
      );
  }

  const models = payload.models ?? [];
  const actionsBusy =
    submitting ||
    retryingJobId !== null ||
    deletingJobId !== null ||
    changingVisibilityJobId !== null;

  return (
    <section className="min-w-0 flex-1 bg-background p-4 sm:p-6 lg:p-8">
      <div className="mx-auto flex w-full max-w-[2400px] flex-col gap-6">
        <PageHeader
          title="Analysis Queue"
          description={
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Credits:</span>
              <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success-soft-foreground ring-1 ring-success/20 tabular">
                {payload.credits}
              </span>
            </span>
          }
        >
          <Button
            className="w-full rounded-lg sm:w-auto"
            variant="outline"
            onClick={() => void handleRefresh()}
            disabled={loading || refreshing}
            aria-busy={refreshing}
          >
            <RefreshCcw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            {refreshing ? "Refreshing…" : "Refresh"}
          </Button>
        </PageHeader>

        {notice && (
          <p
            role="status"
            className="rounded-lg border border-success/30 bg-success-soft px-4 py-2.5 text-sm text-success-soft-foreground"
          >
            {notice}
          </p>
        )}
        {(error || requestError) && (
          <ErrorPresentation
            error={requestError}
            presentation={error ?? undefined}
            onDismiss={error ? () => setError(null) : undefined}
            context="request"
            onRetry={
              !error && requestError ? () => void handleRefresh() : undefined
            }
            retrying={refreshing}
          />
        )}

        <div className="grid min-h-0 min-w-0 gap-6 xl:grid-cols-[340px_minmax(0,1fr)] 2xl:grid-cols-[380px_minmax(0,1fr)]">
          <div className="min-w-0 space-y-5 xl:sticky xl:top-6 xl:self-start">
            <AnalysisComposer
              models={models}
              pricing={payload.pricing}
              credits={payload.credits}
              actionsBusy={
                retryingJobId !== null ||
                deletingJobId !== null ||
                changingVisibilityJobId !== null
              }
              onSubmit={handleSubmit}
            />
            <AnalysisJobQueue
              jobs={payload.jobs}
              selectedJobId={selectedJobId}
              onSelect={(id) => {
                setSelectedReportKey("");
                setSelectedJobId(id);
              }}
              loading={loading}
              error={jobsLoadError}
              onRetryLoad={() => void loadJobs()}
              retrying={refreshing}
              before={before}
              nextCursor={payload.nextCursor}
              onFirstPage={() => setBefore(null)}
              onNextPage={(cursor) => setBefore(cursor)}
              actionsBusy={actionsBusy}
              deletingJobId={deletingJobId}
              onToggleVisibility={(job) => void handleVisibility(job)}
              onDelete={(id) => void handleDeleteJob(id)}
              onCopyLink={handleCopyLink}
            />
          </div>

          <AnalysisReportPanel
            jobId={selectedJobId}
            selectedJob={selectedJob ?? null}
            usageJob={usageJob}
            statusJob={statusJob ?? null}
            reports={selectedReports}
            selectedReport={selectedReport}
            effectiveReportKey={effectiveReportKey}
            calls={calls}
            resumptions={resumptions}
            detailLoading={detailLoading}
            reportLoading={reportLoading}
            detailError={detailError?.message || ""}
            models={models}
            retryingJobId={retryingJobId}
            actionsBusy={actionsBusy}
            onSelectReportKey={(key) => setSelectedReportKey(key)}
            onRetryJob={(id) => void handleRetryJob(id)}
            onResume={handleRetryJob}
          />
        </div>
      </div>
    </section>
  );
}

"use client";

/**
 * Analysis domain SWR hooks (CONTRACTS §5.2).
 *
 * Conventions for every domain:
 * - Keys come from `analysisKeys` (api.ts); mutations `mutate` those keys.
 * - Live surfaces poll only while work is live (`liveInterval`).
 * - Reads reuse `analysisFetcher` (ETag report cache, bounded transient retry)
 *   and retain stale data on transient failures (`canRetainAnalysisData`).
 */

import useSWR, { type SWRConfiguration } from "swr";

import {
  analysisFetcher,
  canRetainAnalysisData,
  shouldRetryAnalysisRead
} from "@/lib/http/analysis-fetcher";
import { POLL_INTERVALS, liveInterval, pollingDefaults } from "@/lib/http/polling";
import { analysisKeys } from "./api";
import {
  LIVE_JOB_STATUSES,
  type DeletedJobsPayload,
  type JobDetailPayload,
  type JobsPayload
} from "./types";

const readOptions: Pick<
  SWRConfiguration<unknown>,
  "shouldRetryOnError" | "errorRetryCount" | "errorRetryInterval"
> = {
  shouldRetryOnError: shouldRetryAnalysisRead,
  errorRetryCount: pollingDefaults.errorRetryCount,
  errorRetryInterval: pollingDefaults.errorRetryInterval
};

/** Queue list; polls at the live interval while any job is queued/running. */
export function useJobsList(options: {
  before?: number | null;
  fallbackData?: JobsPayload;
} = {}) {
  const { before = null, fallbackData } = options;
  return useSWR<JobsPayload>(analysisKeys.jobs(before), analysisFetcher, {
    ...pollingDefaults,
    ...readOptions,
    fallbackData: before === null ? fallbackData : undefined,
    revalidateOnMount: true,
    refreshInterval: liveInterval<JobsPayload>(
      (data) =>
        (data ?? (before === null ? fallbackData : undefined))?.jobs.some((job) =>
          LIVE_JOB_STATUSES.has(job.status)
        ) ?? false,
      POLL_INTERVALS.analysisQueueLive
    )
  });
}

/** Single job detail (status, reports metadata, calls, resumption history). */
export function useJobDetail(id: number | null) {
  return useSWR<JobDetailPayload>(
    id === null ? null : analysisKeys.job(id),
    analysisFetcher,
    {
      ...pollingDefaults,
      ...readOptions,
      refreshInterval: liveInterval<JobDetailPayload>(
        (data) => LIVE_JOB_STATUSES.has(data?.job?.status ?? ""),
        POLL_INTERVALS.analysisDetailLive
      )
    }
  );
}

/** One report body for a job; polls while the job is live. */
export function useJobReport(id: number | null, reportKey: string, live: boolean) {
  return useSWR<{ report?: JobDetailPayload["report"] }>(
    id !== null && reportKey ? analysisKeys.report(id, reportKey) : null,
    analysisFetcher,
    {
      ...pollingDefaults,
      ...readOptions,
      refreshInterval: live ? POLL_INTERVALS.analysisDetailLive : 0
    }
  );
}

/** Recently deleted jobs (restore source list). */
export function useDeletedJobs() {
  return useSWR<DeletedJobsPayload>(analysisKeys.deleted, analysisFetcher, {
    ...pollingDefaults,
    ...readOptions,
    refreshInterval: POLL_INTERVALS.recentlyDeleted
  });
}

/** True when a read failure may be transient (stale data stays renderable). */
export { canRetainAnalysisData };

/**
 * Analysis domain API surface (CONTRACTS §5.1).
 *
 * - SWR keys are plain strings so they stay compatible with the SSR
 *   `DataCache` fallback map and with existing cached entries.
 * - Reads keep using `analysisFetcher` (ETag report cache + bounded retry)
 *   via the hooks module; writes go through the typed client and normalize
 *   errors into `ApiError`.
 */

import { apiDelete, apiPatch, apiPost } from "@/lib/api/client";
import type {
  CreateJobInput,
  CreateJobResult,
  DeletedJobsPayload,
  JobsPayload,
  JobDetailPayload,
  ResumeSelection,
  VisibilityResult
} from "./types";

/** SWR key builders — one place, shared by hooks and mutations. */
export const analysisKeys = {
  jobs: (before?: number | null) =>
    before ? `/api/analysis/jobs?before=${before}` : "/api/analysis/jobs",
  job: (id: number) => `/api/analysis/jobs/${id}`,
  report: (id: number, reportKey: string) =>
    `/api/analysis/jobs/${id}?report=${encodeURIComponent(reportKey)}`,
  deleted: "/api/analysis/jobs/deleted"
} as const;

/** POST /api/analysis/jobs — queue a new analysis (deducts credits). */
export function createJob(input: CreateJobInput): Promise<CreateJobResult> {
  return apiPost<CreateJobResult>("/api/analysis/jobs", input);
}

/** PATCH /api/analysis/jobs/:id/visibility — only complete jobs can go public. */
export function setJobVisibility(
  id: number,
  visibility: "public" | "private"
): Promise<VisibilityResult> {
  return apiPatch<VisibilityResult>(`/api/analysis/jobs/${id}/visibility`, { visibility });
}

/** DELETE /api/analysis/jobs/:id — owner-only soft delete. */
export function deleteJob(id: number): Promise<unknown> {
  return apiDelete<unknown>(`/api/analysis/jobs/${id}`);
}

/** POST /api/analysis/jobs/:id/retry — resume a failed job, optionally swapping models. */
export function retryJob(id: number, replacement?: ResumeSelection): Promise<unknown> {
  return apiPost<unknown>(`/api/analysis/jobs/${id}/retry`, replacement);
}

/** POST /api/analysis/jobs/:id/restore — recover a recently deleted job. */
export function restoreJob(id: number): Promise<unknown> {
  return apiPost<unknown>(`/api/analysis/jobs/${id}/restore`);
}

/** Client-side type guard for the list payload (defensive against partial SSR data). */
export function isJobsPayload(value: unknown): value is JobsPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    Array.isArray((value as JobsPayload).jobs) &&
    typeof (value as JobsPayload).credits === "number"
  );
}

export type { DeletedJobsPayload };

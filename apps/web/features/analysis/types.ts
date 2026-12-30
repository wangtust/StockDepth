/**
 * Analysis domain types (CONTRACTS §5.1: features/<domain>/types.ts).
 * Shapes mirror the frozen API responses in CONTRACTS §1; additive backend
 * fields land here first.
 */

import type { UsageCall } from "@/components/analysis-usage";

export type { UsageCall };

/** Queue statuses that still produce server-side progress. */
export const LIVE_JOB_STATUSES = new Set(["queued", "running"]);

export type AnalysisJob = {
  id: number;
  ticker: string;
  tradeDate: string;
  realtimeData?: boolean;
  language: string;
  depth: number;
  status: string;
  visibility?: "public" | "private";
  publicId?: string | null;
  externalStatus?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  reportCount?: number;
  defaultReportKey?: string | null;
  quickModelConfigId?: number | null;
  deepModelConfigId?: number | null;
  quickModel?: string | null;
  deepModel?: string | null;
  /** Nullable: missing provider usage is never treated as zero (README). */
  inputTokens?: number | null;
  outputTokens?: number | null;
  totalTokens?: number | null;
  tokenUsageComplete?: boolean;
};

/**
 * Job object embedded in GET /api/analysis/jobs/:id — the backend selects a
 * subset of columns (id/ticker/status plus usage, timestamps, visibility,
 * external state), so every field except `id` is optional here.
 */
export type JobDetailJob = Partial<AnalysisJob> & Pick<AnalysisJob, "id">;

/** Either a full list row or the partial detail job (status/error sources). */
export type StatusJobSource = AnalysisJob | JobDetailJob;

export type AnalysisReport = {
  id: number;
  reportKey: string;
  title: string;
  content: string;
  updatedAt?: string;
};

export type AnalysisModelOption = {
  id: number;
  name: string;
  modelName: string;
  provider: string;
  isDefault: boolean;
  quickEnabled: boolean;
  deepEnabled: boolean;
};

export type AnalysisPricing = Partial<Record<number, number>>;

/** GET /api/analysis/jobs — queue list with credit balance and model choices. */
export type JobsPayload = {
  nextCursor?: number | null;
  credits: number;
  pricing?: AnalysisPricing;
  models?: AnalysisModelOption[];
  jobs: AnalysisJob[];
};

export type JobResumption = {
  id: number;
  previousQuickModel: string | null;
  previousDeepModel: string | null;
  nextQuickModel: string;
  nextDeepModel: string;
  createdAt: string;
};

/** GET /api/analysis/jobs/:id — detail with reports, single report, and calls. */
export type JobDetailPayload = {
  job?: JobDetailJob;
  reports?: AnalysisReport[];
  report?: AnalysisReport;
  calls?: UsageCall[];
  resumptions?: JobResumption[];
};

/** POST /api/analysis/jobs request body. */
export type CreateJobInput = {
  quickModelConfigId: number | null;
  deepModelConfigId: number | null;
  ticker: string;
  tradeDate: string;
  realtimeData: boolean;
  language: string;
  depth: number;
  analysts: string[];
};

export type CreateJobResult = { job: AnalysisJob };

/** POST /api/analysis/jobs/:id/retry optional body (model replacement). */
export type ResumeSelection = {
  quickModelConfigId: number;
  deepModelConfigId: number;
};

export type VisibilityResult = {
  visibility: "public" | "private";
  publicId?: string | null;
};

/** GET /api/analysis/jobs/deleted */
export type DeletedJobsPayload = {
  jobs: Array<{
    id: number;
    ticker: string;
    tradeDate: string;
    status: string;
    hiddenAt: string;
  }>;
};

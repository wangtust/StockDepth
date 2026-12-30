/**
 * Frozen entry point for the analysis workbench.
 *
 * The CI suites bundle this exact path (`analysis-client.tsx`) and the page
 * shell imports `{ default, type JobsPayload }` from it, so the file stays
 * as a thin re-export. Implementation: features/analysis/components/
 * analysis-workspace.tsx (split into composer / job-queue / report-panel).
 * See docs/refactor/notes/w1-analysis-paradigm.md.
 */
export { default } from "@/features/analysis/components/analysis-workspace";
export type { JobsPayload } from "@/features/analysis/types";

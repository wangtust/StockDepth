"use client";

import { ExternalLink, Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { ErrorPresentation } from "@/components/error-presentation";
import { analysisStatusMessage } from "@/lib/analysis/client-status-message";
import { getDepthLabel } from "@core/analysis/pricing";
import { cn } from "@/lib/utils";
import type { PaperAnalysisRun } from "../types";

export type RunsTabProps = {
  runs: PaperAnalysisRun[];
  loading: boolean;
  busyDecisionId: number | null;
  onExecuteDecision: (decisionId: number) => void;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

/** AI analysis runs with attached decision cards and paper-trade execution. */
export function RunsTab({
  runs,
  loading,
  busyDecisionId,
  onExecuteDecision
}: RunsTabProps) {
  if (loading) return <SkeletonList rows={3} />;
  if (!runs.length) {
    return (
      <EmptyState
        icon={Sparkles}
        title="No AI analysis runs"
        description="Select watchlist stocks and queue an analysis; runs and their decision suggestions appear here."
      />
    );
  }
  return (
    <ul className="space-y-3">
      {runs.map((run) => (
        <li
          key={run.id}
          className="rounded-lg border border-border bg-card px-4 py-3.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">{run.ticker}</span>
                <StatusBadge status={run.status} dot />
              </div>
              <div className="mt-1 text-xs text-muted-foreground tabular">
                {run.realtimeData ? "Realtime" : run.tradeDate} ·{" "}
                {getDepthLabel(run.depth)} · {run.reportCount} reports
              </div>
            </div>
            <Button
              asChild
              className="size-8 rounded-lg"
              size="icon"
              title="Open in Analysis"
              variant="ghost"
            >
              <a href="/dashboard/analysis">
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
          </div>
          {analysisStatusMessage(run) && (
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              {analysisStatusMessage(run)}
            </p>
          )}
          {run.errorMessage && (
            <div className="mt-2">
              <ErrorPresentation error={run.errorMessage} compact />
            </div>
          )}
          {run.decisionId && (
            <div className="mt-3 rounded-lg border border-border bg-muted/40 px-3.5 py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium text-foreground">
                  Decision: {run.decisionAction}
                </span>
                <span className="rounded-full bg-card px-2 py-0.5 text-xs font-semibold text-muted-foreground ring-1 ring-border tabular">
                  {Math.round((run.decisionConfidenceBps || 0) / 100)}%
                </span>
              </div>
              <div className="mt-1 text-xs text-muted-foreground tabular">
                {run.decisionStatus} · Target{" "}
                {((run.decisionTargetWeightBps || 0) / 100).toFixed(1)}%
                {run.decisionQuantity ? ` · ${run.decisionQuantity} shares` : ""}
              </div>
              {run.decisionReason && (
                <p className="mt-2 line-clamp-3 text-muted-foreground">
                  {run.decisionReason}
                </p>
              )}
              {run.decisionErrorMessage && (
                <p className="mt-2 text-xs text-warning-soft-foreground">
                  {run.decisionErrorMessage}
                </p>
              )}
              {["proposed", "skipped"].includes(run.decisionStatus || "") &&
                run.decisionAction !== "hold" && (
                  <Button
                    className={cn("mt-3 w-full rounded-lg")}
                    variant="brand"
                    disabled={busyDecisionId === run.decisionId}
                    onClick={() => onExecuteDecision(run.decisionId!)}
                    size="sm"
                    type="button"
                  >
                    {busyDecisionId === run.decisionId ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : null}
                    Confirm Paper Trade
                  </Button>
                )}
            </div>
          )}
          <div className="mt-2 text-xs text-muted-foreground tabular">
            Queued {formatDate(run.createdAt)}
          </div>
        </li>
      ))}
    </ul>
  );
}

"use client";

/**
 * Paper portfolio SWR hooks. Polling concentrates here: 10s while an AI
 * analysis run is active, 30s with open positions (quote freshness recheck),
 * idle otherwise (CONTRACTS §5.2).
 */

import useSWR from "swr";

import { jsonFetcher } from "@/lib/http/json-fetcher";
import { POLL_INTERVALS, pollingDefaults } from "@/lib/http/polling";
import { paperKeys } from "./api";
import type { PaperPayload } from "./types";

export function usePaper() {
  return useSWR<PaperPayload>(paperKeys.all, jsonFetcher, {
    ...pollingDefaults,
    shouldRetryOnError: false,
    refreshInterval: (current) =>
      current?.hasActiveAnalysisRuns ||
      current?.analysisRuns.some(
        (run) => run.status === "queued" || run.status === "running"
      )
        ? POLL_INTERVALS.paperRunsActive
        : current?.positions.some((position) => position.quantity > 0)
          ? POLL_INTERVALS.paperPositionsOpen
          : 0
  });
}

"use client";

/**
 * Stocks SWR hooks: instrument search (cursor stack), instrument detail
 * (30s recheck), and decision history with date-range filters.
 */

import useSWR from "swr";

import { jsonFetcher } from "@/lib/http/json-fetcher";
import { POLL_INTERVALS, pollingDefaults } from "@/lib/http/polling";
import type {
  DecisionHistoryPayload,
  DecisionReportPayload,
  InstrumentDetailPayload,
  InstrumentsPayload
} from "./types";

const readOptions = { ...pollingDefaults, shouldRetryOnError: false };

export const stocksKeys = {
  instruments: (query: string, before?: string | null) =>
    `/api/market/instruments?${new URLSearchParams({
      q: query,
      limit: "25",
      ...(before ? { before } : {})
    })}`,
  instrument: (id: string) => `/api/market/instruments/${id}?limit=30`,
  decisions: (id: string, from: string, to: string, basis: string) =>
    `/api/market/instruments/${id}/decisions?${new URLSearchParams({
      from,
      to,
      basis
    })}`,
  decisionReport: (jobId: number) =>
    `/api/analysis/jobs/${jobId}?report=decision`
};

export function useInstruments(query: string, before?: string | null) {
  return useSWR<InstrumentsPayload>(
    stocksKeys.instruments(query, before),
    jsonFetcher,
    readOptions
  );
}

export function useInstrumentDetail(id: string | null) {
  return useSWR<InstrumentDetailPayload>(
    id === null ? null : stocksKeys.instrument(id),
    jsonFetcher,
    { ...readOptions, refreshInterval: POLL_INTERVALS.marketDetail }
  );
}

export function useDecisionHistory(
  id: string | null,
  from: string,
  to: string,
  basis: string
) {
  const valid = Boolean(id) && Boolean(from) && Boolean(to) && from <= to;
  return useSWR<DecisionHistoryPayload>(
    valid ? stocksKeys.decisions(id!, from, to, basis) : null,
    jsonFetcher,
    { ...readOptions, refreshInterval: POLL_INTERVALS.marketDetail }
  );
}

export function useDecisionReport(jobId: number | null) {
  return useSWR<DecisionReportPayload>(
    jobId === null ? null : stocksKeys.decisionReport(jobId),
    jsonFetcher,
    readOptions
  );
}

/**
 * Stocks domain types (mirror of the market routes).
 */

import type { Quote } from "@/features/common/market-display";

export type { Quote };

export type Instrument = {
  id: number;
  symbol: string;
  exchange: string;
  name: string | null;
  currency: string | null;
  timezone: string | null;
  status: string;
};

export type DailyPrice = {
  tradingDate?: string;
  date?: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume?: string | number | null;
  source?: string;
  adjusted?: boolean;
  fetchedAt?: string;
};

export type SyncState = {
  category?: string;
  status?: string;
  lastSuccessAt?: string | null;
  nextRunAt?: string | null;
};

export type InstrumentsPayload = {
  instruments: Instrument[];
  nextCursor: string | null;
};

export type InstrumentDetailPayload = {
  instrument: Instrument;
  latestQuote: Quote | null;
  dailyPrices: DailyPrice[];
  sync: SyncState | SyncState[] | null;
};

export type DecisionRow = {
  jobId: number;
  date: string;
  analysisDate: string;
  completedAt: string | null;
  model: string | null;
  action: string | null;
  summary: string | null;
  extractionStatus: string | null;
};

export type DecisionHistoryPayload = {
  prices: Array<{ date: string; close: string }>;
  decisions: DecisionRow[];
  source: string | null;
  currency: string | null;
  timezone: string | null;
};

export type DecisionReportPayload = {
  report: { content: string; title: string };
};

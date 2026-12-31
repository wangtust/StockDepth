/**
 * Paper portfolio domain types (mirror of GET /api/paper).
 */

import type { AnalysisPricing } from "@/features/analysis/types";
import type { Quote, ValuedPosition } from "@/features/common/market-display";

export type PaperPortfolio = {
  id: number;
  name: string;
  initialCashCents: number;
  cashCents: number;
  currency: string;
  status: string;
  autoTradeEnabled: boolean;
};

export type WatchlistItem = {
  id: number;
  ticker: string;
  market?: string | null;
  name?: string | null;
};

export type Position = ValuedPosition & {
  id: number;
  ticker: string;
  quantity: number;
  avgCostCents: number;
  lastPriceCents: number;
  realizedPnlCents: number;
};

export type Trade = {
  id: number;
  ticker: string;
  side: "buy" | "sell";
  quantity: number;
  priceCents: number;
  grossAmountCents: number;
  realizedPnlCents: number;
  note?: string | null;
  createdAt: string;
};

export type PaperAnalysisRun = {
  id: number;
  ticker: string;
  createdAt: string;
  watchlistItemId?: number | null;
  jobId: number;
  tradeDate: string;
  realtimeData?: boolean;
  depth: number;
  status: string;
  externalStatus?: string | null;
  errorMessage?: string | null;
  updatedAt: string;
  reportCount: number;
  decisionId?: number | null;
  decisionAction?: string | null;
  decisionConfidenceBps?: number | null;
  decisionTargetWeightBps?: number | null;
  decisionQuantity?: number | null;
  decisionPriceCents?: number | null;
  decisionReason?: string | null;
  decisionRiskNotes?: string | null;
  decisionStatus?: string | null;
  decisionErrorMessage?: string | null;
  decisionCreatedAt?: string | null;
};

export type DefaultModel = {
  id: number;
  name: string;
  provider: string;
  modelName: string;
  isDefault: boolean;
};

export type PaperPayload = {
  credits: number;
  pricing?: AnalysisPricing;
  defaultModel: DefaultModel | null;
  portfolio: PaperPortfolio | null;
  watchlist: WatchlistItem[];
  positions: Position[];
  trades: Trade[];
  analysisRuns: PaperAnalysisRun[];
  hasActiveAnalysisRuns?: boolean;
};

export const EMPTY_PAPER_PAYLOAD: PaperPayload = {
  credits: 0,
  pricing: undefined,
  defaultModel: null,
  portfolio: null,
  watchlist: [],
  positions: [],
  trades: [],
  analysisRuns: []
};

/** Defensive normalization: the backend always sends full arrays, but SSR
 * proxies can hand back partial shapes; never crash a page on a missing key. */
export function normalizePaperPayload(data: Partial<PaperPayload> | null | undefined): PaperPayload {
  return {
    credits: typeof data?.credits === "number" ? data.credits : 0,
    pricing: data?.pricing,
    defaultModel: data?.defaultModel ?? null,
    portfolio: data?.portfolio ?? null,
    watchlist: Array.isArray(data?.watchlist) ? data.watchlist : [],
    positions: Array.isArray(data?.positions) ? data.positions : [],
    trades: Array.isArray(data?.trades) ? data.trades : [],
    analysisRuns: Array.isArray(data?.analysisRuns) ? data.analysisRuns : [],
    hasActiveAnalysisRuns: data?.hasActiveAnalysisRuns === true
  };
}

export type { Quote };

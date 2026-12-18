import { type ValuedPosition } from '@/features/market/market-display';

export type Portfolio = {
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
  side: 'buy' | 'sell';
  quantity: number;
  priceCents: number;
  grossAmountCents: number;
  realizedPnlCents: number;
  note?: string | null;
  createdAt: string;
};

export type AnalysisRun = {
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

export type PaperPayload = {
  credits: number;
  pricing?: Partial<Record<number, number>>;
  defaultModel?: {
    id: number;
    name: string;
    provider: string;
    modelName: string;
    isDefault: boolean;
  } | null;
  portfolio: Portfolio | null;
  watchlist: WatchlistItem[];
  positions: Position[];
  trades: Trade[];
  analysisRuns: AnalysisRun[];
  hasActiveAnalysisRuns?: boolean;
};

/**
 * Paper portfolio API surface (CONTRACTS §1 frozen routes).
 */

import { apiDelete, apiPatch, apiPost } from "@/lib/api/client";
import type { ManualTradeBody } from "@/lib/paper/manual-trade-client";
import type { PaperPayload, PaperPortfolio, Trade, WatchlistItem } from "./types";

export const paperKeys = {
  all: "/api/paper"
} as const;

export type CreatePortfolioInput = { name: string; initialCash: number };
export type AddWatchlistInput = { ticker: string; name: string };
export type AnalyzeInput = {
  portfolioId: number;
  watchlistItemIds: number[];
  realtimeData: boolean;
  language: string;
  depth: number;
  analysts: string[];
};

export function createPortfolio(input: CreatePortfolioInput): Promise<{ portfolio?: PaperPortfolio }> {
  return apiPost("/api/paper/portfolio", input);
}

export function updatePortfolioSettings(input: {
  portfolioId: number;
  autoTradeEnabled: boolean;
}): Promise<unknown> {
  return apiPatch("/api/paper/portfolio/settings", input);
}

export function addWatchlistItem(input: AddWatchlistInput): Promise<{ item?: WatchlistItem }> {
  return apiPost("/api/paper/watchlist", input);
}

export function removeWatchlistItem(id: number): Promise<unknown> {
  return apiDelete("/api/paper/watchlist", { id });
}

export function analyzePortfolio(input: AnalyzeInput): Promise<unknown> {
  return apiPost("/api/paper/analyze", input);
}

export function createTrade(body: ManualTradeBody, idempotencyKey: string): Promise<{ trade?: Trade }> {
  return apiPost("/api/paper/trades", body, { idempotencyKey });
}

export function executeDecision(id: number): Promise<unknown> {
  return apiPost(`/api/paper/decisions/${id}/execute`);
}

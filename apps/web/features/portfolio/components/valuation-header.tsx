"use client";

import { BriefcaseBusiness, Star, TrendingUp, Wallet } from "lucide-react";

import { StatCard, StatCardGrid } from "@/components/ui/stat-card";
import { centsUnits, exactMoney } from "@/features/common/market-display";
import type { PortfolioValuation } from "../valuation";
import type { PaperPortfolio } from "../types";

export type ValuationHeaderProps = {
  valuation: PortfolioValuation;
  portfolio: PaperPortfolio | null;
  currency: string;
  loading: boolean;
  autoTradeBusy: boolean;
  onToggleAutoTrade: (enabled: boolean) => Promise<void>;
};

/**
 * Valuation summary: total value / cash / positions / paper P&L plus the
 * auto-trade switch and the quote-freshness disclosure (frozen copy).
 */
export function ValuationHeader({
  valuation,
  portfolio,
  currency,
  loading,
  autoTradeBusy,
  onToggleAutoTrade
}: ValuationHeaderProps) {
  return (
    <div className="space-y-4">
      <StatCardGrid>
        <StatCard
          label="Total Value"
          value={
            valuation.totalValue !== null
              ? exactMoney(valuation.totalValue, currency)
              : portfolio
                ? "Incomplete"
                : "-"
          }
          icon={BriefcaseBusiness}
          loading={loading}
        />
        <StatCard
          label="Cash"
          value={
            portfolio
              ? exactMoney(centsUnits(portfolio.cashCents), currency)
              : "-"
          }
          icon={Wallet}
          tone="success"
          loading={loading}
        />
        <StatCard
          label="Positions"
          value={
            valuation.positionsValue !== null
              ? exactMoney(valuation.positionsValue, currency)
              : "Incomplete"
          }
          icon={Star}
          tone="warning"
          loading={loading}
        />
        <StatCard
          label="Paper P&L"
          value={
            valuation.totalPnl !== null
              ? exactMoney(valuation.totalPnl, currency)
              : portfolio
                ? "Incomplete"
                : "-"
          }
          tone={
            valuation.totalPnl === null
              ? "default"
              : valuation.totalPnl >= 0n
                ? "success"
                : "destructive"
          }
          icon={TrendingUp}
          loading={loading}
        />
      </StatCardGrid>

      <p className="text-sm leading-6 text-muted-foreground">
        Market value and unrealized P&amp;L require verified fresh ordinary quotes in{" "}
        {currency}. Missing, stale, future or different-currency quotes make totals
        incomplete; no FX conversion. Cash, cost and realized P&amp;L retain their
        original meanings. Quote timestamps below use UTC.
      </p>

      {portfolio && (
        <div className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-soft">
          <label
            htmlFor="autoTradeEnabled"
            className="flex cursor-pointer items-start gap-3"
          >
            <input
              id="autoTradeEnabled"
              checked={portfolio.autoTradeEnabled}
              className="mt-1 size-4 rounded border-border accent-brand"
              disabled={autoTradeBusy}
              onChange={(event) => void onToggleAutoTrade(event.target.checked)}
              type="checkbox"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-foreground">
                Automatically execute eligible AI decisions
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">
                Uses the same paper-trading risk checks. Decisions below confidence
                threshold remain skipped.
              </span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}

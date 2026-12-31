"use client";

import { EmptyState } from "@/components/empty-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { ReceiptText } from "lucide-react";
import { centsUnits, exactMoney } from "@/features/common/market-display";
import { cn } from "@/lib/utils";
import type { Trade } from "../types";

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

export type TradesTabProps = {
  trades: Trade[];
  currency: string;
  loading: boolean;
};

/** Trade log: manual and decision-executed fills, newest first. */
export function TradesTab({ trades, currency, loading }: TradesTabProps) {
  if (loading) return <SkeletonList rows={4} />;
  if (!trades.length) {
    return (
      <EmptyState
        icon={ReceiptText}
        title="No trades yet"
        description="Trades will appear here after you buy or sell, or execute an AI decision."
      />
    );
  }
  return (
    <ul className="space-y-2.5">
      {trades.map((trade) => (
        <li
          key={trade.id}
          className="rounded-lg border border-border bg-card px-4 py-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">{trade.ticker}</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-semibold uppercase ring-1",
                    trade.side === "buy"
                      ? "bg-success-soft text-success-soft-foreground ring-success/20"
                      : "bg-destructive/10 text-destructive ring-destructive/20"
                  )}
                >
                  {trade.side}
                </span>
              </div>
              <div className="mt-1 text-xs text-muted-foreground tabular">
                {formatDateTime(trade.createdAt)}
              </div>
            </div>
            <div className="text-right text-sm tabular">
              <div className="font-medium text-foreground">
                {trade.quantity} @ {exactMoney(centsUnits(trade.priceCents), currency)}
              </div>
              <div className="text-muted-foreground">
                {exactMoney(centsUnits(trade.grossAmountCents), currency)}
              </div>
            </div>
          </div>
          {trade.note && (
            <p className="mt-2 text-sm text-muted-foreground">{trade.note}</p>
          )}
          {trade.side === "sell" && (
            <p
              className={cn(
                "mt-2 text-sm tabular",
                trade.realizedPnlCents >= 0
                  ? "text-success"
                  : "text-destructive"
              )}
            >
              Realized{" "}
              {exactMoney(centsUnits(trade.realizedPnlCents), currency)}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

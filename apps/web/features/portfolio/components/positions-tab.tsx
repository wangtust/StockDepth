"use client";

import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/empty-state";
import { SkeletonTable } from "@/components/ui/skeleton";
import {
  QuoteDisplay,
  centsUnits,
  exactMoney,
  positionValue
} from "@/features/common/market-display";
import { cn } from "@/lib/utils";
import type { Position } from "../types";

export type PositionsTabProps = {
  positions: Position[];
  currency: string;
  loading: boolean;
  onSelectTicker: (ticker: string, side: "buy" | "sell") => void;
};

/** Open and closed holdings with shared-quote valuation, locally scrollable. */
export function PositionsTab({
  positions,
  currency,
  loading,
  onSelectTicker
}: PositionsTabProps) {
  const columns: DataTableColumn<Position>[] = [
    {
      id: "ticker",
      header: "Ticker",
      sortable: true,
      sortValue: (row) => row.ticker,
      cell: (row) => (
        <div className="min-w-0">
          <button
            type="button"
            className="rounded-sm font-semibold text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            onClick={() =>
              onSelectTicker(row.ticker, row.quantity > 0 ? "sell" : "buy")
            }
          >
            {row.ticker}
          </button>
          {row.instrumentId && (
            <a
              className="block text-xs text-success underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              href={`/dashboard/stocks/${row.instrumentId}`}
            >
              Shared stock details
            </a>
          )}
        </div>
      )
    },
    {
      id: "quantity",
      header: "Shares",
      sortable: true,
      align: "right",
      sortValue: (row) => row.quantity,
      cell: (row) => <span className="tabular">{row.quantity}</span>
    },
    {
      id: "avgCost",
      header: "Avg Cost",
      align: "right",
      cell: (row) => (
        <span className="tabular">
          {exactMoney(centsUnits(row.avgCostCents), currency)}
        </span>
      )
    },
    {
      id: "quote",
      header: "Shared Quote",
      cell: (row) => {
        const valuation = positionValue(row, currency);
        return (
          <div className="min-w-[220px]">
            <QuoteDisplay quote={row.quote} />
            {valuation.issue && (
              <p className="mt-1 text-xs text-warning-soft-foreground">
                {valuation.issue}
              </p>
            )}
          </div>
        );
      }
    },
    {
      id: "value",
      header: "Value",
      align: "right",
      cell: (row) => {
        const valuation = positionValue(row, currency);
        return (
          <span className="tabular">
            {valuation.value !== null ? exactMoney(valuation.value, currency) : "Unavailable"}
          </span>
        );
      }
    },
    {
      id: "unrealized",
      header: "Unrealized",
      align: "right",
      sortable: true,
      sortValue: (row) => {
        const valuation = positionValue(row, currency);
        return valuation.unrealized === null ? null : Number(valuation.unrealized / 10n ** 14n);
      },
      cell: (row) => {
        const valuation = positionValue(row, currency);
        return (
          <span
            className={cn(
              "tabular",
              valuation.unrealized === null
                ? "text-muted-foreground"
                : valuation.unrealized >= 0n
                  ? "text-success"
                  : "text-destructive"
            )}
          >
            {valuation.unrealized !== null
              ? exactMoney(valuation.unrealized, currency)
              : "Unavailable"}
          </span>
        );
      }
    },
    {
      id: "realized",
      header: "Realized",
      align: "right",
      sortable: true,
      sortValue: (row) => row.realizedPnlCents,
      cell: (row) => (
        <span
          className={cn(
            "tabular",
            row.realizedPnlCents >= 0 ? "text-success" : "text-destructive"
          )}
        >
          {exactMoney(centsUnits(row.realizedPnlCents), currency)}
        </span>
      )
    }
  ];

  if (loading) return <SkeletonTable rows={5} />;

  return (
    <DataTable
      columns={columns}
      rows={positions}
      rowKey={(row) => row.id}
      caption="Paper portfolio positions with shared-quote valuation"
      minWidth={860}
      empty={
        <EmptyState
          title="No paper positions yet"
          description="Place a simulated trade or execute an AI decision and the position will appear here with live valuation."
        />
      }
    />
  );
}

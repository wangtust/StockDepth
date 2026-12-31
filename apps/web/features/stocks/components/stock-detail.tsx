"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, RefreshCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ErrorPresentation } from "@/components/error-presentation";
import { PageHeader } from "@/components/page-header";
import { SkeletonCard } from "@/components/ui/skeleton";
import { marketTime } from "@/features/common/market-display";
import { useInstrumentDetail } from "../hooks";
import { DecisionHistory } from "./decision-history";
import type { SyncState } from "../types";

const ID_PATTERN = /^\d{1,10}$/;

function syncForDaily(sync: SyncState | SyncState[] | null): SyncState | null {
  if (!sync) return null;
  const list = Array.isArray(sync) ? sync : [sync];
  return list.find((entry) => entry.category === "daily") ?? null;
}

/**
 * Instrument detail: identity card, latest daily close, sync status, and
 * the historical decision chart. The "Refresh details" button and the
 * "Stock details" heading are frozen test anchors.
 */
export function StockDetailClient({ id }: { id: string }) {
  const validId =
    ID_PATTERN.test(id) && Number(id) >= 1 && Number(id) <= 2147483647;
  const { data, error, isLoading, mutate } = useInstrumentDetail(
    validId ? id : null
  );
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await mutate();
    } finally {
      setRefreshing(false);
    }
  }

  const close = data?.dailyPrices[0];
  const dailySync = syncForDaily(data?.sync ?? null);

  return (
    <section className="min-w-0 space-y-5 p-4 text-sm leading-6 [overflow-wrap:anywhere] sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-5xl">
        <Link
          className="inline-flex items-center gap-1.5 rounded-md font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          href="/dashboard/stocks"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Stock
        </Link>
        <PageHeader title="Stock details" className="mt-4" />

        {!validId && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-destructive"
          >
            Invalid instrument ID.
          </p>
        )}
        {validId && (
          <Button
            variant="outline"
            className="mt-4 rounded-lg"
            disabled={refreshing}
            aria-busy={refreshing}
            onClick={() => void refresh()}
          >
            <RefreshCcw className={refreshing ? "animate-spin" : undefined} />
            {refreshing ? "Refreshing…" : "Refresh details"}
          </Button>
        )}

        {validId && isLoading && !data && (
          <div className="mt-5 space-y-4">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        )}
        {error && (
          <div className="mt-4">
            <ErrorPresentation
              error={error}
              context="request"
              onRetry={() => void refresh()}
              retrying={refreshing}
            />
          </div>
        )}

        {data && (
          <>
            <div className="mt-5 overflow-hidden rounded-xl border border-border bg-card shadow-soft">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border p-5">
                <div className="flex min-w-0 items-center gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-foreground text-xs font-bold tracking-wide text-background uppercase">
                    {data.instrument.symbol.slice(0, 2)}
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-xl font-semibold tracking-tight text-foreground">
                      {data.instrument.symbol} ·{" "}
                      <span className="font-normal text-muted-foreground">
                        {data.instrument.exchange}
                      </span>
                    </h2>
                    <p className="mt-0.5 truncate text-muted-foreground">
                      {data.instrument.name || "Name unavailable"}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                  {data.instrument.currency || "Currency unknown"}
                </span>
              </div>
              <div className="p-5">
                <p className="text-sm text-muted-foreground">Latest daily close</p>
                {close ? (
                  <>
                    <p className="mt-1 text-3xl font-bold tracking-tight text-foreground tabular">
                      {new Intl.NumberFormat("en-US", {
                        style: "currency",
                        currency: data.instrument.currency || "USD"
                      }).format(Number(close.close))}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground tabular">
                      Trading date: {close.tradingDate || close.date} · Updated:{" "}
                      {marketTime(
                        close.fetchedAt,
                        data.instrument.timezone || "UTC"
                      )}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-muted-foreground">
                    No closing price available yet.
                  </p>
                )}
                <p className="mt-3 rounded-lg bg-muted/50 px-3.5 py-2.5 text-sm leading-6 text-muted-foreground">
                  {data.instrument.exchange === "XHKG"
                    ? "Hong Kong stocks sync after market close, at 4:45 PM Hong Kong time."
                    : ["XSHG", "XSHE"].includes(data.instrument.exchange)
                      ? "China A-shares sync after market close, at 3:45 PM Shanghai time."
                      : "US stocks sync after market close, at 4:45 PM New York time."}{" "}
                  Non-trading days retain the last available close.
                </p>
                {dailySync?.status === "retrying" && (
                  <p
                    role="status"
                    className="mt-3 rounded-lg border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-warning-soft-foreground"
                  >
                    Market data update delayed. Retrying automatically; the date
                    above shows the available close.
                  </p>
                )}
              </div>
            </div>
            <div className="mt-5">
              <DecisionHistory id={String(data.instrument.id)} />
            </div>
          </>
        )}
      </div>
    </section>
  );
}

"use client";

/**
 * Paper portfolio orchestration (frozen default export via page shell).
 * Split per CONTRACTS §5.1: valuation header, tabbed read views
 * (positions/trades/runs), and an action rail (create/watchlist/analyze/
 * trade). Mutations concentrate in `runMutation` (busy lock, error bar,
 * success toast, refresh-after-write).
 */

import { useEffect, useMemo, useState } from "react";
import { RefreshCcw } from "lucide-react";

import { ErrorPresentation } from "@/components/error-presentation";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { SkeletonList, SkeletonStats } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { jsonFetcher } from "@/lib/http/json-fetcher";
import { useUrlSearchState } from "@/lib/url-state";
import { usePaper } from "../hooks";
import { computeValuation } from "../valuation";
import {
  EMPTY_PAPER_PAYLOAD,
  normalizePaperPayload
} from "../types";
import {
  addWatchlistItem,
  analyzePortfolio,
  createPortfolio,
  executeDecision,
  paperKeys,
  removeWatchlistItem,
  updatePortfolioSettings
} from "../api";
import { AnalyzeCard } from "./analyze-card";
import { CreatePortfolioCard } from "./create-portfolio-card";
import { PositionsTab } from "./positions-tab";
import { RunsTab } from "./runs-tab";
import { TradesTab } from "./trades-tab";
import { TradeForm } from "./trade-form";
import { ValuationHeader } from "./valuation-header";
import { WatchlistCard } from "./watchlist-card";

const TAB_VALUES = ["positions", "trades", "runs"] as const;
const ANALYSTS = ["market", "social", "news", "fundamentals"] as const;

export default function PortfolioPage() {
  const { data, error: readError, isLoading, mutate } = usePaper();
  const payload = useMemo(
    () => (data ? normalizePaperPayload(data) : EMPTY_PAPER_PAYLOAD),
    [data]
  );
  const portfolio = payload.portfolio;
  const currency = portfolio?.currency || "USD";
  const valuation = useMemo(
    () => computeValuation(payload, currency, Boolean(readError)),
    [payload, currency, readError]
  );

  const [tab, setTab] = useUrlSearchState("tab", "positions", TAB_VALUES);
  const [selectedWatchlistIds, setSelectedWatchlistIds] = useState<number[]>([]);
  const [tradeTicker, setTradeTicker] = useState("");
  const [tradeSide, setTradeSide] = useState<"buy" | "sell">("buy");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const { toast } = useToast();

  // Prefill the trade ticker from the watchlist (frozen behavior).
  useEffect(() => {
    if (!data) return;
    setTradeTicker((current) => current || payload.watchlist[0]?.ticker || "");
  }, [data, payload.watchlist]);

  async function refreshPaper() {
    // Explicit reads must reject on failure; SWR revalidation swallows errors.
    await mutate(() => jsonFetcher(paperKeys.all), { revalidate: false });
  }

  async function refreshAfterMutation() {
    try {
      await refreshPaper();
    } catch (err) {
      // The write already succeeded; keep its result so users never repeat it.
      setError(
        `Saved, but refreshing the portfolio failed: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  async function runMutation(
    label: string,
    action: () => Promise<unknown>,
    successTitle: string
  ): Promise<boolean> {
    setBusy(label);
    setError("");
    try {
      await action();
      await refreshAfterMutation();
      toast({ title: successTitle, variant: "success" });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      toast({ title: message, variant: "error" });
      return false;
    } finally {
      setBusy("");
    }
  }

  async function handleCreatePortfolio(name: string, initialCash: number) {
    return runMutation(
      "portfolio",
      () => createPortfolio({ name, initialCash }),
      "Paper portfolio created."
    );
  }

  async function handleAddWatchlist(ticker: string, name: string) {
    return runMutation(
      "watchlist",
      async () => {
        const result = await addWatchlistItem({ ticker, name });
        setTradeTicker(result.item?.ticker ?? ticker.toUpperCase());
      },
      "Ticker added to watchlist."
    );
  }

  async function handleRemoveWatchlist(id: number) {
    const ok = await runMutation(
      `watchlist-${id}`,
      () => removeWatchlistItem(id),
      "Ticker removed from watchlist."
    );
    if (ok) {
      setSelectedWatchlistIds((current) => current.filter((x) => x !== id));
    }
    return ok;
  }

  async function handleToggleAutoTrade(enabled: boolean) {
    if (!portfolio) return;
    await runMutation(
      "auto-trade",
      () =>
        updatePortfolioSettings({
          portfolioId: portfolio.id,
          autoTradeEnabled: enabled
        }),
      enabled ? "Auto-trade enabled." : "Auto-trade disabled."
    );
  }

  async function handleExecuteDecision(decisionId: number) {
    await runMutation(
      `decision-${decisionId}`,
      () => executeDecision(decisionId),
      "Decision executed as a paper trade."
    );
  }

  async function handleAnalyze(input: {
    depth: number;
    realtimeData: boolean;
    watchlistItemIds: number[];
  }) {
    if (!portfolio) {
      setError("Create a paper portfolio first.");
      return false;
    }
    if (!input.watchlistItemIds.length) {
      setError("Select at least one watchlist stock to analyze.");
      return false;
    }
    if (!payload.defaultModel) {
      setError("No active model is configured.");
      return false;
    }
    const ok = await runMutation(
      "analyze",
      () =>
        analyzePortfolio({
          portfolioId: portfolio.id,
          watchlistItemIds: input.watchlistItemIds,
          realtimeData: input.realtimeData,
          language: "English",
          depth: input.depth,
          analysts: [...ANALYSTS]
        }),
      "AI analysis queued."
    );
    if (ok) setSelectedWatchlistIds([]);
    return ok;
  }

  function toggleWatchlistItem(id: number) {
    setSelectedWatchlistIds((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    );
  }

  const visibleError =
    error ||
    (readError instanceof Error
      ? readError.message
      : readError
        ? String(readError)
        : "");
  const loading = isLoading && !data;
  const busyDecisionId = busy.startsWith("decision-")
    ? Number(busy.slice("decision-".length))
    : null;

  return (
    <section className="min-w-0 flex-1 bg-background p-4 sm:p-6 lg:p-8">
      <div className="mx-auto flex w-full max-w-[2400px] flex-col gap-6">
        <PageHeader
          title="Paper Portfolio"
          description="Track watchlist names, place simulated trades, and queue AI analysis."
        >
          <Button
            className="w-full rounded-lg sm:w-auto"
            variant="outline"
            disabled={loading || Boolean(busy)}
            aria-busy={loading || Boolean(busy)}
            onClick={() => {
              setError("");
              void refreshPaper().catch((err: unknown) =>
                setError(err instanceof Error ? err.message : String(err))
              );
            }}
          >
            <RefreshCcw
              className={loading || busy ? "h-4 w-4 animate-spin" : "h-4 w-4"}
            />
            Refresh
          </Button>
        </PageHeader>

        {visibleError && (
          <ErrorPresentation
            error={visibleError}
            context="request"
            onDismiss={error ? () => setError("") : undefined}
            onRetry={() => {
              setError("");
              void refreshPaper().catch((err: unknown) =>
                setError(err instanceof Error ? err.message : String(err))
              );
            }}
          />
        )}

        {loading ? (
          <SkeletonStats count={4} />
        ) : (
          <ValuationHeader
            valuation={valuation}
            portfolio={portfolio}
            currency={currency}
            loading={false}
            autoTradeBusy={busy === "auto-trade"}
            onToggleAutoTrade={handleToggleAutoTrade}
          />
        )}

        <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
          <div className="min-w-0 space-y-5 xl:sticky xl:top-6 xl:self-start">
            {!portfolio && !loading && (
              <CreatePortfolioCard
                busy={busy === "portfolio"}
                onCreate={handleCreatePortfolio}
              />
            )}
            <WatchlistCard
              items={payload.watchlist}
              selectedIds={selectedWatchlistIds}
              busy={busy === "watchlist"}
              removingId={
                busy.startsWith("watchlist-") ? Number(busy.slice("watchlist-".length)) : null
              }
              onAdd={handleAddWatchlist}
              onRemove={handleRemoveWatchlist}
              onToggleSelect={toggleWatchlistItem}
              onSetTradeTicker={setTradeTicker}
            />
            <AnalyzeCard
              portfolio={portfolio}
              defaultModel={payload.defaultModel}
              credits={payload.credits}
              pricing={payload.pricing}
              selectedIds={selectedWatchlistIds}
              busy={busy === "analyze"}
              onAnalyze={handleAnalyze}
            />
            <TradeForm
              portfolio={portfolio}
              positions={payload.positions}
              ticker={tradeTicker}
              side={tradeSide}
              currency={currency}
              onTickerChange={setTradeTicker}
              onSideChange={setTradeSide}
              onMutated={async () => {
                await refreshAfterMutation();
                toast({ title: "Trade recorded.", variant: "success" });
              }}
              onFailed={(message) => setError(message)}
            />
          </div>

          <div className="min-w-0">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList aria-label="Portfolio views">
                <TabsTrigger value="positions">Positions</TabsTrigger>
                <TabsTrigger value="trades">Trades</TabsTrigger>
                <TabsTrigger value="runs">AI analysis runs</TabsTrigger>
              </TabsList>
              <TabsContent value="positions" className="rounded-xl border border-border bg-card p-4 shadow-soft">
                <PositionsTab
                  positions={payload.positions}
                  currency={currency}
                  loading={loading}
                  onSelectTicker={(ticker, side) => {
                    setTradeTicker(ticker);
                    setTradeSide(side);
                  }}
                />
              </TabsContent>
              <TabsContent value="trades" className="rounded-xl border border-border bg-card p-4 shadow-soft">
                <TradesTab trades={payload.trades} currency={currency} loading={loading} />
              </TabsContent>
              <TabsContent value="runs" className="rounded-xl border border-border bg-card p-4 shadow-soft">
                <RunsTab
                  runs={payload.analysisRuns}
                  loading={loading}
                  busyDecisionId={busyDecisionId}
                  onExecuteDecision={(id) => void handleExecuteDecision(id)}
                />
              </TabsContent>
            </Tabs>
            {loading && (
              <div className="mt-4">
                <SkeletonList rows={3} />
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

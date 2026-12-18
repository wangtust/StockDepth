'use client';

import { ArrowDownToLine, ArrowUpFromLine, BriefcaseBusiness, RefreshCcw, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { exactMoney } from '@/features/market/market-display';
import { formatMoney, MetricCard } from '@/features/portfolio/components/display';
import { CreatePortfolioForm } from './components/create-portfolio-form';
import { Watchlist } from './components/watchlist';
import { AnalysisForm } from './components/analysis-form';
import { TradeForm } from './components/trade-form';
import { Positions } from './components/positions';
import { AnalysisRuns } from './components/analysis-runs';
import { TradeLog } from './components/trade-log';
import { usePortfolio } from './use-portfolio';

export default function PortfolioPage() {
  const state = usePortfolio();
  const {
    portfolio, currency, positionsValue, totalValue, totalPnl, loadPaper,
    handleToggleAutoTrade, visibleError, busy, setError, data, loading
  } = state;

  if (!data) {
    return (
      <section className="min-w-0 flex-1 bg-slate-50 p-4 sm:p-6 lg:p-8">
        <h1 className="text-xl font-semibold text-slate-950">Paper Portfolio</h1>
        {loading ? <p role="status">Loading portfolio…</p> : <p role="alert">{visibleError || 'Portfolio data is unavailable.'}</p>}
        <Button variant="outline" disabled={loading} onClick={async () => {
          setError('');
          try { await loadPaper(); } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
        }}>Refresh</Button>
      </section>
    );
  }

  return (
    <section className="min-w-0 flex-1 bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto flex w-full max-w-[2400px] flex-col gap-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-950 lg:text-2xl">
              Paper Portfolio
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Track watchlist names, place simulated trades, and queue AI analysis.
            </p>
          </div>
          <Button
            className="w-full rounded-md sm:w-auto"
            variant="outline"
            onClick={async () => {
              setError('');
              try {
                await loadPaper();
              } catch (err) {
                setError(err instanceof Error ? err.message : String(err));
              }
            }}
            disabled={loading || Boolean(busy)}
          >
            <RefreshCcw className="h-4 w-4" />
            Refresh
          </Button>
        </div>

        {visibleError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {visibleError}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            title="Total Value"
            value={totalValue !== null ? exactMoney(totalValue, currency) : portfolio ? 'Incomplete' : '-'}
            icon={<BriefcaseBusiness className="h-5 w-5 text-slate-700" />}
          />
          <MetricCard
            title="Cash"
            value={portfolio ? formatMoney(portfolio.cashCents, currency) : '-'}
            icon={<ArrowDownToLine className="h-5 w-5 text-emerald-700" />}
          />
          <MetricCard
            title="Positions"
            value={positionsValue !== null ? exactMoney(positionsValue, currency) : 'Incomplete'}
            icon={<Star className="h-5 w-5 text-amber-600" />}
          />
          <MetricCard
            title="Paper P&L"
            value={totalPnl !== null ? exactMoney(totalPnl, currency) : portfolio ? 'Incomplete' : '-'}
            valueClassName={totalPnl === null ? undefined : totalPnl >= 0n ? 'text-emerald-700' : 'text-red-700'}
            icon={<ArrowUpFromLine className="h-5 w-5 text-blue-700" />}
          />
        </div>

        <p className="text-sm text-slate-600">Market value and unrealized P&amp;L require verified fresh ordinary quotes in {currency}. Missing, stale, future or different-currency quotes make totals incomplete; no FX conversion. Cash, cost and realized P&amp;L retain their original meanings. Quote timestamps below use UTC.</p>
        {portfolio && (
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <label
              htmlFor="autoTradeEnabled"
              className="flex cursor-pointer items-start gap-3"
            >
              <input
                id="autoTradeEnabled"
                checked={portfolio.autoTradeEnabled}
                className="mt-1 h-4 w-4 rounded border-slate-300"
                disabled={busy === 'auto-trade'}
                onChange={(event) => handleToggleAutoTrade(event.target.checked)}
                type="checkbox"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-950">
                  Automatically execute eligible AI decisions
                </span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  Uses the same paper-trading risk checks. Decisions below confidence threshold remain skipped.
                </span>
              </span>
            </label>
          </div>
        )}

        <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
          <div className="min-w-0 space-y-5 xl:sticky xl:top-6 xl:self-start">
            {!portfolio && (
              <CreatePortfolioForm state={state} />
            )}

            <Watchlist state={state} />

            <AnalysisForm state={state} />

            <TradeForm state={state} />
          </div>

          <div className="grid min-w-0 items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_420px]">
            <Positions state={state} />

            <div className="space-y-6">
              <AnalysisRuns state={state} />

              <TradeLog state={state} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

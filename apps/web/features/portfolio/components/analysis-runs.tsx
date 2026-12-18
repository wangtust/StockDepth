import { ArrowDownToLine, ExternalLink, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getDepthLabel } from '@stockdepth/core/shared/analysis/pricing';
import { analysisStatusMessage } from '@/features/analysis/client-status-message';
import { formatDate, StatusLabel } from '@/features/portfolio/components/display';
import type { PortfolioState } from '../use-portfolio';

export function AnalysisRuns({ state }: { state: PortfolioState }) {
  const {
    payload, handleExecuteDecision, busy
  } = state;

  return (
    <Card className="rounded-lg border-slate-200 py-5 shadow-sm">
      <CardHeader className="px-5">
        <CardTitle className="text-base">AI Analysis Runs</CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        <div className="max-h-[360px] space-y-3 overflow-auto pr-1">
          {payload.analysisRuns.map((run) => (
            <div
              key={run.id}
              className="rounded-md border border-slate-200 bg-white px-3 py-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-950">
                      {run.ticker}
                    </span>
                    <StatusLabel status={run.status} />
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {run.realtimeData ? 'Realtime' : run.tradeDate} ·{' '}
                    {getDepthLabel(run.depth)} · {run.reportCount} reports
                  </div>
                </div>
                <Button
                  asChild
                  className="size-8 rounded-md"
                  size="icon"
                  title="Open in Analysis"
                  variant="ghost"
                >
                  <a href="/dashboard/analysis">
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </Button>
              </div>
              {analysisStatusMessage(run) && <p role="status" className="mt-2 text-sm text-slate-600">{analysisStatusMessage(run)}</p>}
              {run.errorMessage && (
                <div className="mt-2 text-sm text-red-700">
                  {run.errorMessage}
                </div>
              )}
              {run.decisionId && (
                <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-slate-950">
                      Decision: {run.decisionAction}
                    </span>
                    <span className="text-xs text-slate-500">
                      {Math.round((run.decisionConfidenceBps || 0) / 100)}%
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {run.decisionStatus} · Target{' '}
                    {((run.decisionTargetWeightBps || 0) / 100).toFixed(1)}%
                    {run.decisionQuantity
                      ? ` · ${run.decisionQuantity} shares`
                      : ''}
                  </div>
                  {run.decisionReason && (
                    <div className="mt-2 line-clamp-3 text-slate-700">
                      {run.decisionReason}
                    </div>
                  )}
                  {run.decisionErrorMessage && (
                    <div className="mt-2 text-xs text-amber-700">
                      {run.decisionErrorMessage}
                    </div>
                  )}
                  {run.decisionId &&
                    ['proposed', 'skipped'].includes(run.decisionStatus || '') &&
                    run.decisionAction !== 'hold' && (
                      <Button
                        className="mt-3 w-full rounded-md"
                        disabled={busy === `decision-${run.decisionId}`}
                        onClick={() => handleExecuteDecision(run.decisionId!)}
                        size="sm"
                        type="button"
                      >
                        {busy === `decision-${run.decisionId}` ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ArrowDownToLine className="h-4 w-4" />
                        )}
                        Confirm Paper Trade
                      </Button>
                    )}
                </div>
              )}
              <div className="mt-2 text-xs text-slate-500">
                Queued {formatDate(run.createdAt)}
              </div>
            </div>
          ))}
          {!payload.analysisRuns.length && (
            <p className="rounded-md border border-dashed border-slate-200 bg-white/60 px-3 py-4 text-sm text-muted-foreground">
              Select watchlist stocks and queue AI analysis.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { formatMoney, formatDate } from '@/features/portfolio/components/display';
import type { PortfolioState } from '../use-portfolio';

export function TradeLog({ state }: { state: PortfolioState }) {
  const {
    payload, currency
  } = state;

  return (
    <Card className="rounded-lg border-slate-200 py-5 shadow-sm">
      <CardHeader className="px-5">
        <CardTitle className="text-base">Trade Log</CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        <div className="max-h-[640px] space-y-3 overflow-auto pr-1">
          {payload.trades.map((trade) => (
          <div
            key={trade.id}
            className="rounded-md border border-slate-200 bg-white px-3 py-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-950">
                    {trade.ticker}
                  </span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs font-medium',
                      trade.side === 'buy'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-blue-50 text-blue-700'
                    )}
                  >
                    {trade.side}
                  </span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {formatDate(trade.createdAt)}
                </div>
              </div>
              <div className="text-right text-sm">
                <div className="font-medium text-slate-950">
                  {trade.quantity} @ {formatMoney(trade.priceCents, currency)}
                </div>
                <div className="text-muted-foreground">
                  {formatMoney(trade.grossAmountCents, currency)}
                </div>
              </div>
            </div>
            {trade.note && (
              <div className="mt-2 text-sm text-slate-600">
                {trade.note}
              </div>
            )}
            {trade.side === 'sell' && (
              <div
                className={cn(
                  'mt-2 text-sm',
                  trade.realizedPnlCents >= 0
                    ? 'text-emerald-700'
                    : 'text-red-700'
                )}
              >
                Realized {formatMoney(trade.realizedPnlCents, currency)}
              </div>
            )}
          </div>
          ))}
          {!payload.trades.length && (
            <p className="rounded-md border border-dashed border-slate-200 bg-white/60 px-3 py-4 text-sm text-muted-foreground">
              Trades will appear here after you buy or sell.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

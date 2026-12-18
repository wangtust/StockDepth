import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { QuoteDisplay, exactMoney, positionValue } from '@/features/market/market-display';
import { formatMoney } from '@/features/portfolio/components/display';
import type { PortfolioState } from '../use-portfolio';

export function Positions({ state }: { state: PortfolioState }) {
  const {
    payload, currency, setTradeTicker, setTradeSide
  } = state;

  return (
    <Card className="min-w-0 rounded-lg border-slate-200 py-5 shadow-sm">
      <CardHeader className="px-5">
        <CardTitle className="text-base">Positions</CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Ticker</th>
                <th className="py-2 pr-3 font-medium">Shares</th>
                <th className="py-2 pr-3 font-medium">Avg Cost</th>
                <th className="py-2 pr-3 font-medium">Shared Quote</th>
                <th className="py-2 pr-3 font-medium">Value</th>
                <th className="py-2 pr-3 font-medium">Unrealized</th>
                <th className="py-2 pr-3 font-medium">Realized</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payload.positions.map((position) => {
                const valuation = positionValue(position, currency);
                return (
                  <tr key={position.id}>
                    <td className="py-3 pr-3">
                      <button
                        className="font-medium text-slate-950 hover:underline"
                        onClick={() => {
                          setTradeTicker(position.ticker);
                          setTradeSide(position.quantity > 0 ? 'sell' : 'buy');
                        }}
                        type="button"
                      >
                        {position.ticker}
                      </button>
                      {position.instrumentId && <a className="block text-xs underline" href={`/dashboard/stocks/${position.instrumentId}`}>Shared stock details</a>}
                    </td>
                    <td className="py-3 pr-3 text-slate-700">
                      {position.quantity}
                    </td>
                    <td className="py-3 pr-3 text-slate-700">
                      {formatMoney(position.avgCostCents, currency)}
                    </td>
                    <td className="py-3 pr-3 text-slate-700">
                      <QuoteDisplay quote={position.quote} />
                      {valuation.issue && <p className="text-amber-800">{valuation.issue}</p>}
                    </td>
                    <td className="py-3 pr-3 text-slate-700">
                      {valuation.value !== null ? exactMoney(valuation.value, currency) : 'Unavailable'}
                    </td>
                    <td
                      className={cn(
                        'py-3 pr-3',
                        valuation.unrealized === null ? 'text-slate-500' : valuation.unrealized >= 0n
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      )}
                    >
                      {valuation.unrealized !== null ? exactMoney(valuation.unrealized, currency) : 'Unavailable'}
                    </td>
                    <td
                      className={cn(
                        'py-3 pr-3',
                        position.realizedPnlCents >= 0
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      )}
                    >
                      {formatMoney(position.realizedPnlCents, currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!payload.positions.length && (
            <div className="rounded-md border border-dashed border-slate-200 bg-white/60 px-4 py-8 text-center text-sm text-muted-foreground">
              No paper positions yet.
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

import { ArrowDownToLine, ArrowUpFromLine, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatMoney } from '@/features/portfolio/components/display';
import type { PortfolioState } from '../use-portfolio';

export function TradeForm({ state }: { state: PortfolioState }) {
  const {
    portfolio, currency, selectedPosition, handleTrade, sendManualTrade, tradeTicker,
    setTradeTicker, tradeSide, setTradeSide, quantity, setQuantity, price, setPrice, note,
    setNote, busy, uncertainTrades
  } = state;

  return (
    <Card className="rounded-lg border-slate-200 py-5 shadow-sm">
      <CardHeader className="px-5">
        <CardTitle className="text-base">Simulated Trade</CardTitle>
        <p className="text-sm text-muted-foreground">Price is your explicit simulated input; shared quotes do not replace it.</p>
      </CardHeader>
      <CardContent className="px-5">
        <form className="space-y-4" onSubmit={handleTrade}>
          <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-3">
            <div>
              <Label htmlFor="tradeTicker" className="mb-2">
                Ticker
              </Label>
              <Input
                id="tradeTicker"
                value={tradeTicker}
                onChange={(event) =>
                  setTradeTicker(event.target.value.toUpperCase())
                }
                placeholder="AAPL"
                required
              />
            </div>
            <div>
              <Label htmlFor="tradeSide" className="mb-2">
                Side
              </Label>
              <select
                id="tradeSide"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={tradeSide}
                onChange={(event) =>
                  setTradeSide(event.target.value as 'buy' | 'sell')
                }
              >
                <option value="buy">Buy</option>
                <option value="sell">Sell</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="quantity" className="mb-2">
                Shares
              </Label>
              <Input
                id="quantity"
                inputMode="numeric"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="price" className="mb-2">
                Price
              </Label>
              <Input
                id="price"
                inputMode="decimal"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="185.50"
                required
              />
            </div>
          </div>
          <div>
            <Label htmlFor="note" className="mb-2">
              Note
            </Label>
            <Input
              id="note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Manual paper trade"
            />
          </div>
          {uncertainTrades.map(operation => (
            <div key={operation.key} role="status" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p>Response uncertain: {operation.body.side} {operation.body.quantity} {operation.body.ticker} @ {operation.body.price}. It may already have executed. Refresh to inspect trades, or explicitly retry the original request with the same key. Changed inputs submit a separate trade. Keep this page open until resolved.</p>
              <Button type="button" variant="outline" disabled={busy === 'trade'} onClick={() => sendManualTrade(operation)}>Retry original trade</Button>
            </div>
          ))}
          {selectedPosition && (
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
              Holding {selectedPosition.quantity} shares at{' '}
              {formatMoney(selectedPosition.avgCostCents, currency)} avg.
            </div>
          )}
          <Button
            className="w-full rounded-md"
            disabled={!portfolio || busy === 'trade'}
            type="submit"
          >
            {busy === 'trade' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : tradeSide === 'buy' ? (
              <ArrowDownToLine className="h-4 w-4" />
            ) : (
              <ArrowUpFromLine className="h-4 w-4" />
            )}
            {tradeSide === 'buy' ? 'Buy' : 'Sell'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PortfolioState } from '../use-portfolio';

export function Watchlist({ state }: { state: PortfolioState }) {
  const {
    payload, handleAddWatchlist, handleRemoveWatchlist, toggleWatchlistItem, watchTicker,
    setWatchTicker, watchName, setWatchName, setTradeTicker, selectedWatchlistIds, busy
  } = state;

  return (
    <Card className="rounded-lg border-slate-200 py-5 shadow-sm">
      <CardHeader className="px-5">
        <CardTitle className="text-base">Watchlist</CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        <form className="space-y-3" onSubmit={handleAddWatchlist}>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-3">
            <div>
              <Label htmlFor="watchTicker" className="mb-2">
                Ticker
              </Label>
              <Input
                id="watchTicker"
                value={watchTicker}
                onChange={(event) =>
                  setWatchTicker(event.target.value.toUpperCase())
                }
                placeholder="AAPL"
                required
              />
            </div>
            <div>
              <Label htmlFor="watchName" className="mb-2">
                Name
              </Label>
              <Input
                id="watchName"
                value={watchName}
                onChange={(event) => setWatchName(event.target.value)}
                placeholder="Apple"
              />
            </div>
          </div>
          <Button
            className="w-full rounded-md"
            disabled={busy === 'watchlist'}
            type="submit"
            variant="outline"
          >
            {busy === 'watchlist' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Add Ticker
          </Button>
        </form>

        <div className="mt-4 space-y-2">
          {payload.watchlist.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3 py-2"
            >
              <input
                aria-label={`Select ${item.ticker} for analysis`}
                checked={selectedWatchlistIds.includes(item.id)}
                className="h-4 w-4 rounded border-slate-300"
                onChange={() => toggleWatchlistItem(item.id)}
                type="checkbox"
              />
              <button
                className="min-w-0 flex-1 text-left"
                onClick={() => setTradeTicker(item.ticker)}
                type="button"
              >
                <div className="font-medium text-slate-950">
                  {item.ticker}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {item.name || item.market || 'Watchlist'}
                </div>
              </button>
              <Button
                aria-label={`Remove ${item.ticker}`}
                className="size-8 rounded-md"
                disabled={busy === `watchlist-${item.id}`}
                onClick={() => handleRemoveWatchlist(item.id)}
                size="icon"
                type="button"
                variant="ghost"
              >
                {busy === `watchlist-${item.id}` ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </Button>
            </div>
          ))}
          {!payload.watchlist.length && (
            <p className="rounded-md border border-dashed border-slate-200 bg-white/60 px-3 py-4 text-sm text-muted-foreground">
              Add stocks you want to follow.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

"use client";

import { FormEvent, useState } from "react";
import { Loader2, Plus, Star, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/empty-state";
import type { WatchlistItem } from "../types";
import { cn } from "@/lib/utils";

export type WatchlistCardProps = {
  items: WatchlistItem[];
  selectedIds: number[];
  busy: boolean;
  removingId: number | null;
  onAdd: (ticker: string, name: string) => Promise<boolean>;
  onRemove: (id: number) => Promise<boolean>;
  onToggleSelect: (id: number) => void;
  onSetTradeTicker: (ticker: string) => void;
};

/** Watchlist manager: add/remove tickers and select stocks for AI analysis. */
export function WatchlistCard({
  items,
  selectedIds,
  busy,
  removingId,
  onAdd,
  onRemove,
  onToggleSelect,
  onSetTradeTicker
}: WatchlistCardProps) {
  const [ticker, setTicker] = useState("");
  const [name, setName] = useState("");

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (await onAdd(ticker, name)) {
      setTicker("");
      setName("");
    }
  }

  return (
    <Card className="py-5">
      <CardHeader className="px-5">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="flex size-8 items-center justify-center rounded-lg bg-warning-soft text-warning">
            <Star className="h-4 w-4" />
          </span>
          Watchlist
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        <form className="space-y-3" onSubmit={handleAdd}>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-3">
            <div>
              <Label htmlFor="watchTicker" className="mb-2">
                Ticker
              </Label>
              <Input
                id="watchTicker"
                value={ticker}
                onChange={(event) => setTicker(event.target.value.toUpperCase())}
                placeholder="AAPL"
                required
                className="uppercase"
              />
            </div>
            <div>
              <Label htmlFor="watchName" className="mb-2">
                Name
              </Label>
              <Input
                id="watchName"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Apple"
              />
            </div>
          </div>
          <Button
            className="w-full rounded-lg"
            disabled={busy}
            type="submit"
            variant="outline"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Add Ticker
          </Button>
        </form>

        <div className="scrollbar-slim mt-4 max-h-[320px] space-y-2 overflow-auto pr-1">
          {items.map((item) => (
            <div
              key={item.id}
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg border px-3 py-2 transition-colors",
                selectedIds.includes(item.id)
                  ? "border-success/40 bg-success-soft/60"
                  : "border-border bg-card hover:border-border/70"
              )}
            >
              <input
                aria-label={`Select ${item.ticker} for analysis`}
                checked={selectedIds.includes(item.id)}
                className="size-4 rounded border-border accent-brand"
                onChange={() => onToggleSelect(item.id)}
                type="checkbox"
              />
              <button
                className="min-w-0 flex-1 rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                onClick={() => onSetTradeTicker(item.ticker)}
                type="button"
              >
                <span className="block font-medium text-foreground">{item.ticker}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.name || item.market || "Watchlist"}
                </span>
              </button>
              <Button
                aria-label={`Remove ${item.ticker}`}
                className="size-8 rounded-lg"
                disabled={busy || removingId === item.id}
                onClick={() => void onRemove(item.id)}
                size="icon"
                type="button"
                variant="ghost"
              >
                {removingId === item.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </Button>
            </div>
          ))}
          {!items.length && (
            <EmptyState
              title="Watchlist is empty"
              description="Add the stocks you want to follow and batch-analyze."
              className="px-4 py-6"
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  RefreshCcw,
  Search
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ErrorPresentation } from "@/components/error-presentation";
import { EmptyState } from "@/components/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/page-header";
import { CursorPagination } from "@/components/ui/pagination";
import { SkeletonList } from "@/components/ui/skeleton";
import { useInstruments } from "../hooks";
import type { Instrument } from "../types";

const MAX_SEARCH_LENGTH = 80;
const PAGE_SIZE = 25;
const MAX_PAGES = 100;
const DEBOUNCE_MS = 300;

function Monogram({ symbol }: { symbol: string }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-foreground text-xs font-bold tracking-wide text-background uppercase">
      {symbol.slice(0, 2)}
    </span>
  );
}

/**
 * Instrument search + browse. Shareable via ?q= (post-mount URL sync; the
 * frozen suites mount without a router context). The "Refresh stocks"
 * button label is a frozen test contract.
 */
export function StocksClient() {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [cursors, setCursors] = useState<string[]>([]);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("q");
    if (initial) {
      const trimmed = initial.slice(0, MAX_SEARCH_LENGTH);
      setInput(trimmed);
      setQuery(trimmed);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(input.trim().slice(0, MAX_SEARCH_LENGTH));
      setCursors([]);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (query) params.set("q", query);
    else params.delete("q");
    const qs = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${qs ? `?${qs}` : ""}`
    );
  }, [query]);

  const cursor = cursors.at(-1);
  const { data, error, isLoading, mutate } = useInstruments(query, cursor);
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

  const changing = input.trim().slice(0, MAX_SEARCH_LENGTH) !== query;
  const instruments = data?.instruments.slice(0, PAGE_SIZE) ?? [];

  return (
    <section className="min-w-0 space-y-5 p-4 text-sm leading-6 [overflow-wrap:anywhere] sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-5xl">
        <PageHeader
          title="Stock"
          description="Browse stocks and review historical analysis decisions."
        />

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <label htmlFor="stock-search" className="sr-only">
              Search symbol or name
            </label>
            <Input
              id="stock-search"
              maxLength={MAX_SEARCH_LENGTH}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Search symbol or name"
              className="h-10 rounded-lg pl-9"
            />
          </div>
          <Button
            variant="outline"
            className="h-10 shrink-0 rounded-lg"
            disabled={refreshing}
            aria-busy={refreshing}
            onClick={() => void refresh()}
          >
            <RefreshCcw className={refreshing ? "animate-spin" : undefined} />
            {refreshing ? "Refreshing…" : "Refresh stocks"}
          </Button>
        </div>

        {(isLoading || changing) && !data && (
          <div className="mt-4">
            <SkeletonList rows={5} />
            <span className="sr-only">Loading stocks…</span>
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
        {!changing && data && (
          <>
            {!instruments.length && (
              <div className="mt-4">
                <EmptyState
                  title="No matching stocks"
                  description="Try a different symbol or company name."
                />
              </div>
            )}
            <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-soft">
              {instruments.map((item) => (
                <InstrumentRow key={item.id} item={item} />
              ))}
            </ul>
            <CursorPagination
              className="mt-4"
              canPrevious={cursors.length > 0 && !isLoading}
              canNext={
                Boolean(data.nextCursor) && !isLoading && cursors.length < MAX_PAGES - 1
              }
              onPrevious={() => setCursors((current) => current.slice(0, -1))}
              onNext={() => {
                if (data.nextCursor) setCursors((current) => [...current, data.nextCursor!]);
              }}
              label={`Page ${cursors.length + 1} / max ${MAX_PAGES}`}
            />
          </>
        )}
      </div>
    </section>
  );
}

function InstrumentRow({ item }: { item: Instrument }) {
  return (
    <li>
      <Link
        className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        href={`/dashboard/stocks/${item.id}`}
      >
        <Monogram symbol={item.symbol} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-foreground">{item.symbol}</span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {item.exchange}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-muted-foreground">
            {item.name || "Name unavailable"} · {item.currency || "Currency unknown"}
          </span>
        </span>
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-foreground"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

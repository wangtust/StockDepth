'use client';
import { StockDecisionHistory } from '@/components/stock-decision-history';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { jsonFetcher } from '@/lib/http/json-fetcher';
import { pollingDefaults } from '@/lib/http/polling';
import { Button } from '@/components/ui/button';
import { ErrorPresentation } from '@/components/error-presentation';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/page-header';
import { ArrowLeft, ChevronRight, RefreshCcw, Search } from 'lucide-react';
import { Instrument, Quote, marketTime } from '@/features/common/market-display';

const readOptions = { ...pollingDefaults, shouldRetryOnError: false };

function Monogram({ symbol }: { symbol: string }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-slate-800 to-slate-950 text-xs font-bold tracking-wide text-white uppercase">
      {symbol.slice(0, 2)}
    </span>
  );
}

export function StocksClient() {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [cursors, setCursors] = useState<string[]>([]);
  useEffect(() => {
    const timer = setTimeout(() => { setQuery(input.trim().slice(0, 80)); setCursors([]); }, 300);
    return () => clearTimeout(timer);
  }, [input]);
  const params = new URLSearchParams({ q: query, limit: '25' });
  const cursor = cursors.at(-1);
  if (cursor) params.set('before', cursor);
  const { data, error, isLoading, mutate } = useSWR<{ instruments: Instrument[]; nextCursor: string | null }>(`/api/market/instruments?${params}`, jsonFetcher, readOptions);
  const [refreshing, setRefreshing] = useState(false);
  const refreshLock = useRef(false);
  async function refresh() { if (refreshLock.current) return; refreshLock.current = true; setRefreshing(true); try { await mutate(); } finally { refreshLock.current = false; setRefreshing(false); } }
  const changing = input.trim().slice(0, 80) !== query;
  return <section className="min-w-0 space-y-5 p-4 text-sm leading-6 [overflow-wrap:anywhere] sm:p-6 lg:p-8">
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader title="Stock" description="Browse stocks and review historical analysis decisions." />

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="stock-search" className="sr-only">Search symbol or name</label>
          <Input id="stock-search" maxLength={80} value={input} onChange={event => setInput(event.target.value)} placeholder="Search symbol or name" className="h-10 rounded-lg pl-9" />
        </div>
        <Button variant="outline" className="h-10 shrink-0 rounded-lg" disabled={refreshing} aria-busy={refreshing} onClick={refresh}>
          <RefreshCcw className={refreshing ? 'animate-spin' : undefined} />
          {refreshing ? 'Refreshing…' : 'Refresh stocks'}
        </Button>
      </div>

      {(isLoading || changing) && <p role="status" className="mt-4 text-slate-500">Loading stocks…</p>}
      {error && <div className="mt-4"><ErrorPresentation error={error} context="request" onRetry={refresh} retrying={refreshing} /></div>}
      {!changing && data && <>
        {!data.instruments.length && <p className="mt-4 rounded-lg border border-dashed border-slate-200 bg-white/60 px-4 py-8 text-center text-slate-500">No matching stocks.</p>}
        <ul className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-soft">
          {data.instruments.slice(0, 25).map(item => <li key={item.id}>
            <Link className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-slate-50" href={`/dashboard/stocks/${item.id}`}>
              <Monogram symbol={item.symbol} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-950">{item.symbol}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{item.exchange}</span>
                </span>
                <span className="mt-0.5 block truncate text-slate-500">{item.name || 'Name unavailable'} · {item.currency || 'Currency unknown'}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500" />
            </Link>
          </li>)}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="outline" className="rounded-lg" disabled={!cursors.length || isLoading} onClick={() => setCursors(current => current.slice(0, -1))}>Previous stocks</Button>
          <Button variant="outline" className="rounded-lg" disabled={!data.nextCursor || isLoading || cursors.length >= 99 || data.nextCursor === cursor} onClick={() => { if (data.nextCursor) setCursors(current => [...current, data.nextCursor!]); }}>Next stocks</Button>
          <span className="text-slate-500 tabular">Page {cursors.length + 1} / max 100</span>
        </div>
      </>}
    </div>
  </section>;
}

type DailyPrice = { tradingDate?: string; date?: string; open: string; high: string; low: string; close: string; volume?: string | number | null; source?: string; adjusted?: boolean; fetchedAt?: string };
type Sync = { category?: string; status?: string; lastSuccessAt?: string | null; nextRunAt?: string | null };
export function StockDetailClient({ id }: { id: string }) {
  const validId = /^\d{1,10}$/.test(id) && Number(id) >= 1 && Number(id) <= 2147483647;
  const { data, error, isLoading, mutate } = useSWR<{ instrument: Instrument; latestQuote: Quote | null; dailyPrices: DailyPrice[]; sync: Sync | Sync[] | null }>(validId ? `/api/market/instruments/${id}?limit=30` : null, jsonFetcher, { ...readOptions, refreshInterval: 30000 });
  const [refreshing, setRefreshing] = useState(false);
  const refreshLock = useRef(false);
  async function refresh() { if (refreshLock.current) return; refreshLock.current = true; setRefreshing(true); try { await mutate(); } finally { refreshLock.current = false; setRefreshing(false); } }
  const close = data?.dailyPrices[0];
  const dailySync = data?.sync ? (Array.isArray(data.sync) ? data.sync : [data.sync]).find(s => s.category === 'daily') : null;
  return <section className="min-w-0 space-y-5 p-4 text-sm leading-6 [overflow-wrap:anywhere] sm:p-6 lg:p-8">
    <div className="mx-auto w-full max-w-5xl">
      <Link className="inline-flex items-center gap-1.5 rounded-md font-medium text-slate-600 transition-colors hover:text-slate-950" href="/dashboard/stocks">
        <ArrowLeft className="size-4" />
        Back to Stock
      </Link>
      <PageHeader title="Stock details" className="mt-4" />
      {!validId && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">Invalid instrument ID.</p>}
      {isLoading && <p role="status" className="mt-4 text-slate-500">Loading stock details…</p>}
      {error && <div className="mt-4"><ErrorPresentation error={error} context="request" onRetry={refresh} retrying={refreshing} /></div>}
      {validId && <Button variant="outline" className="mt-4 rounded-lg" disabled={refreshing} aria-busy={refreshing} onClick={refresh}>
        <RefreshCcw className={refreshing ? 'animate-spin' : undefined} />
        {refreshing ? 'Refreshing…' : 'Refresh details'}
      </Button>}
      {data && <>
        <div className="mt-5 overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-soft">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 p-5">
            <div className="flex min-w-0 items-center gap-4">
              <Monogram symbol={data.instrument.symbol} />
              <div className="min-w-0">
                <h2 className="truncate text-xl font-semibold tracking-tight text-slate-950">
                  {data.instrument.symbol} · <span className="font-normal text-slate-500">{data.instrument.exchange}</span>
                </h2>
                <p className="mt-0.5 truncate text-slate-500">{data.instrument.name || 'Name unavailable'}</p>
              </div>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{data.instrument.currency || 'Currency unknown'}</span>
          </div>
          <div className="p-5">
            <p className="text-sm text-slate-500">Latest daily close</p>
            {close ? <>
              <p className="mt-1 text-3xl font-bold tracking-tight text-slate-950 tabular">{new Intl.NumberFormat('en-US', { style: 'currency', currency: data.instrument.currency || 'USD' }).format(Number(close.close))}</p>
              <p className="mt-2 text-sm text-slate-600 tabular">Trading date: {close.tradingDate || close.date} · Updated: {marketTime(close.fetchedAt, data.instrument.timezone || 'UTC')}</p>
            </> : <p className="mt-2 text-slate-500">No closing price available yet.</p>}
            <p className="mt-3 rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm leading-6 text-slate-500">
              {data.instrument.exchange === 'XHKG' ? 'Hong Kong stocks sync after market close, at 4:45 PM Hong Kong time.' : ['XSHG','XSHE'].includes(data.instrument.exchange) ? 'China A-shares sync after market close, at 3:45 PM Shanghai time.' : 'US stocks sync after market close, at 4:45 PM New York time.'} Non-trading days retain the last available close.
            </p>
            {dailySync?.status === 'retrying' && <p role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-800">Market data update delayed. Retrying automatically; the date above shows the available close.</p>}
          </div>
        </div>
        <div className="mt-5">
          <StockDecisionHistory id={String(data.instrument.id)} />
        </div>
      </>}
    </div>
  </section>;
}

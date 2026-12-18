'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { getDepthCreditCostFromConfig, normalizePricingConfig } from '@stockdepth/core/shared/analysis/pricing';
import useSWR from 'swr';
import { centsUnits, positionValue } from '@/features/market/market-display';
import { jsonFetcher } from '@/lib/http/json-fetcher';
import { pollingDefaults } from '@/lib/http/polling';
import { createManualTradeOperation, isDefinitiveTradeRejection, type ManualTradeOperation } from '@/features/portfolio/manual-trade-client';
import type { PaperPayload } from '@/features/portfolio/types';
import { safeJson as readJson } from '@/lib/http/safe-json';

const emptyPayload: PaperPayload = {
  credits: 0,
  pricing: undefined,
  defaultModel: null,
  portfolio: null,
  watchlist: [],
  positions: [],
  trades: [],
  analysisRuns: []
};

function normalizePayload(data: Partial<PaperPayload> | null): PaperPayload {
  return {
    credits: typeof data?.credits === 'number' ? data.credits : 0,
    pricing: data?.pricing,
    defaultModel: data?.defaultModel ?? null,
    portfolio: data?.portfolio ?? null,
    watchlist: Array.isArray(data?.watchlist) ? data.watchlist : [],
    positions: Array.isArray(data?.positions) ? data.positions : [],
    trades: Array.isArray(data?.trades) ? data.trades : [],
    analysisRuns: Array.isArray(data?.analysisRuns) ? data.analysisRuns : [],
    hasActiveAnalysisRuns: data?.hasActiveAnalysisRuns === true
  };
}

export function usePortfolio() {
  const { data, error: readError, isLoading: loading, mutate } = useSWR<PaperPayload>(
    '/api/paper',
    jsonFetcher,
    {
      ...pollingDefaults,
      // Live jobs poll faster; open holdings recheck stored quote freshness.
      refreshInterval: (current) => (current?.hasActiveAnalysisRuns || current?.analysisRuns?.some(
        (run) => run.status === 'queued' || run.status === 'running'
      )) ? 10000 : current?.positions?.some(position => position.quantity > 0) ? 30000 : 0,
      shouldRetryOnError: false
    }
  );
  const payload = useMemo(() => data ? normalizePayload(data) : emptyPayload, [data]);
  const [portfolioName, setPortfolioName] = useState('Paper Portfolio');
  const [initialCash, setInitialCash] = useState('100000');
  const [watchTicker, setWatchTicker] = useState('');
  const [watchName, setWatchName] = useState('');
  const [tradeTicker, setTradeTicker] = useState('');
  const [tradeSide, setTradeSide] = useState<'buy' | 'sell'>('buy');
  const [quantity, setQuantity] = useState('10');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [selectedWatchlistIds, setSelectedWatchlistIds] = useState<number[]>([]);
  const [analysisDepth, setAnalysisDepth] = useState(1);
  const [analysisRealtimeData, setAnalysisRealtimeData] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const tradeInFlight = useRef(false);
  const tradeOperation = useRef<ManualTradeOperation | null>(null);
  const [uncertainTrades, setUncertainTrades] = useState<ManualTradeOperation[]>([]);
  useEffect(() => { tradeOperation.current = null; }, [payload.portfolio?.id, tradeTicker, tradeSide, quantity, price, note]);

  const portfolio = payload.portfolio;
  const currency = portfolio?.currency || 'USD';
  const openPositions = payload.positions.filter((position) => position.quantity > 0);
  const valuations = openPositions.map(position => positionValue(position, currency));
  const completeValuation = !readError && valuations.every(value => value.value !== null);
  const positionsValue = completeValuation ? valuations.reduce((sum, value) => sum + value.value!, 0n) : null;
  const totalValue = portfolio && positionsValue !== null ? centsUnits(portfolio.cashCents) + positionsValue : null;
  const totalPnl = portfolio && totalValue !== null ? totalValue - centsUnits(portfolio.initialCashCents) : null;
  const pricing = normalizePricingConfig(payload.pricing);
  const selectedAnalysisCost =
    getDepthCreditCostFromConfig(analysisDepth, pricing) *
    selectedWatchlistIds.length;
  const defaultModel = payload.defaultModel ?? null;

  const selectedPosition = useMemo(
    () =>
      payload.positions.find(
        (position) => position.ticker === tradeTicker.toUpperCase()
      ),
    [payload.positions, tradeTicker]
  );

  useEffect(() => {
    if (!data) return;
    setTradeTicker((current) => current || payload.watchlist[0]?.ticker || '');
  }, [data, payload.watchlist]);

  async function loadPaper() {
    // Explicit reads must reject on failure; SWR's plain revalidation swallows
    // fetch errors. A mutation also prevents an older in-flight read overwriting it.
    await mutate(() => jsonFetcher('/api/paper'), { revalidate: false });
  }

  async function refreshAfterMutation() {
    try {
      await loadPaper();
    } catch (err) {
      // The write already succeeded. Keep its result so the user does not repeat it.
      setError(`Saved, but refreshing the portfolio failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function submitJson(path: string, body: unknown, label: string) {
    setBusy(label);
    setError('');
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await readJson(response);
      if (!response.ok) {
        throw new Error(data.error || 'Request failed.');
      }
      await refreshAfterMutation();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setBusy('');
    }
  }

  async function handleCreatePortfolio(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const initialCashValue = Number(initialCash);
    if (!Number.isFinite(initialCashValue) || initialCashValue <= 0) {
      setError('Initial cash must be a positive number.');
      return;
    }
    await submitJson(
      '/api/paper/portfolio',
      { name: portfolioName.trim() || 'Paper Portfolio', initialCash: initialCashValue },
      'portfolio'
    );
  }

  async function handleAddWatchlist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = await submitJson(
      '/api/paper/watchlist',
      { ticker: watchTicker, name: watchName },
      'watchlist'
    );
    if (data) {
      setTradeTicker(data.item.ticker);
      setWatchTicker('');
      setWatchName('');
    }
  }

  async function handleRemoveWatchlist(id: number) {
    setBusy(`watchlist-${id}`);
    setError('');
    try {
      const response = await fetch(`/api/paper/watchlist?id=${id}`, {
        method: 'DELETE'
      });
      const data = await readJson(response);
      if (!response.ok) {
        throw new Error(data.error || 'Failed to remove ticker.');
      }
      setSelectedWatchlistIds((currentIds) => currentIds.filter((currentId) => currentId !== id));
      await refreshAfterMutation();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }

  async function handleTrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (tradeInFlight.current) return;
    if (!portfolio) {
      setError('Create a paper portfolio first.');
      return;
    }
    const quantityValue = Number(quantity);
    const priceValue = Number(price);
    if (!Number.isSafeInteger(quantityValue) || quantityValue <= 0) {
      setError('Shares must be a positive whole number.');
      return;
    }
    if (!Number.isFinite(priceValue) || priceValue <= 0) {
      setError('Price must be a positive number.');
      return;
    }
    const body = { portfolioId: portfolio.id, ticker: tradeTicker, side: tradeSide,
      quantity: quantityValue, price: priceValue, note };
    const operation = tradeOperation.current ?? createManualTradeOperation(body);
    tradeOperation.current = operation;
    await sendManualTrade(operation);
  }

  async function sendManualTrade(operation: ManualTradeOperation) {
    if (tradeInFlight.current) return;
    tradeInFlight.current = true;
    setBusy('trade');
    setError('');
    let confirmed = false;
    try {
      const response = await fetch('/api/paper/trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': operation.key },
        body: JSON.stringify(operation.body)
      });
      // Malformed/empty success responses do not prove a completed trade.
      const result = await response.json();
      if (!response.ok) {
        if (isDefinitiveTradeRejection(response.status, result)) {
          if (tradeOperation.current?.key === operation.key) tradeOperation.current = null;
          setUncertainTrades(current => current.filter(item => item.key !== operation.key));
          setError(`Trade rejected: ${result.error}`);
          return;
        }
        throw new Error(result.error || `HTTP ${response.status}`);
      }
      if (!result || !result.trade || !Number.isSafeInteger(result.trade.id)) throw new Error('Unrecognized trade response');
      confirmed = true;
      if (tradeOperation.current?.key === operation.key) tradeOperation.current = null;
      setUncertainTrades(current => current.filter(item => item.key !== operation.key));
      // Preserve edits made while this request was in flight.
      setNote(current => current === operation.body.note ? '' : current);
      await refreshAfterMutation();
    } catch (err) {
      if (!confirmed) {
        setUncertainTrades(current => current.some(item => item.key === operation.key) ? current : [...current, operation]);
        setError(`Trade response uncertain; it may already have executed. ${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      tradeInFlight.current = false;
      setBusy('');
    }
  }

  async function handleToggleAutoTrade(enabled: boolean) {
    if (!portfolio) {
      return;
    }
    setBusy('auto-trade');
    setError('');
    try {
      const response = await fetch('/api/paper/portfolio/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          portfolioId: portfolio.id,
          autoTradeEnabled: enabled
        })
      });
      const data = await readJson(response);
      if (!response.ok) {
        throw new Error(data.error || 'Failed to update auto trading setting.');
      }
      await refreshAfterMutation();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }

  async function handleExecuteDecision(id: number) {
    setBusy(`decision-${id}`);
    setError('');
    try {
      const response = await fetch(`/api/paper/decisions/${id}/execute`, {
        method: 'POST'
      });
      const data = await readJson(response);
      if (!response.ok) {
        throw new Error(data.error || 'Failed to execute decision.');
      }
      await refreshAfterMutation();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }

  async function handleAnalyzeSelected(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!portfolio) {
      setError('Create a paper portfolio first.');
      return;
    }
    if (!selectedWatchlistIds.length) {
      setError('Select at least one watchlist stock to analyze.');
      return;
    }
    if (!defaultModel) {
      setError('No active model is configured.');
      return;
    }

    const data = await submitJson(
      '/api/paper/analyze',
      {
        portfolioId: portfolio.id,
        watchlistItemIds: selectedWatchlistIds,
        realtimeData: analysisRealtimeData,
        language: 'English',
        depth: analysisDepth,
        analysts: ['market', 'social', 'news', 'fundamentals']
      },
      'analyze'
    );

    if (data) {
      setSelectedWatchlistIds([]);
    }
  }

  function toggleWatchlistItem(id: number) {
    setSelectedWatchlistIds((currentIds) =>
      currentIds.includes(id)
        ? currentIds.filter((currentId) => currentId !== id)
        : [...currentIds, id]
    );
  }

  const visibleError = error || (readError instanceof Error ? readError.message : readError ? String(readError) : '');

  return {
    payload, portfolio, currency, positionsValue, totalValue, totalPnl,
    selectedAnalysisCost, defaultModel, selectedPosition, loadPaper,
    handleCreatePortfolio, handleAddWatchlist, handleRemoveWatchlist, handleTrade,
    sendManualTrade, handleToggleAutoTrade, handleExecuteDecision, handleAnalyzeSelected,
    toggleWatchlistItem, visibleError, portfolioName, setPortfolioName, initialCash,
    setInitialCash, watchTicker, setWatchTicker, watchName, setWatchName, tradeTicker,
    setTradeTicker, tradeSide, setTradeSide, quantity, setQuantity, price, setPrice, note,
    setNote, selectedWatchlistIds, analysisDepth, setAnalysisDepth, analysisRealtimeData,
    setAnalysisRealtimeData, busy, setError, uncertainTrades, data, loading
  };
}

export type PortfolioState = ReturnType<typeof usePortfolio>;

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Play } from 'lucide-react';
import { getDepthLabel } from '@stockdepth/core/shared/analysis/pricing';

import type { AnalysisState } from '../use-analysis';

export function NewAnalysisForm({ state }: { state: AnalysisState }) {
  const {
    pricing, selectedDepthCost, hasEnoughCredits, models, quickModels, deepModels,
    selectedQuickId, selectedDeepId, handleSubmit, setQuickModelConfigId,
    setDeepModelConfigId, ticker, setTicker, tradeDate, setTradeDate, realtimeData,
    setRealtimeData, language, setLanguage, depth, setDepth, submitting, deletingJobId,
    retryingJobId, error, invalidField, setInvalidField, payload
  } = state;

  return (
    <Card className="rounded-lg border-slate-200 py-5 shadow-sm">
      <CardHeader className="px-5">
        <CardTitle className="text-base">New Analysis</CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        <form className="space-y-4" onSubmit={handleSubmit} onInvalid={event => setInvalidField((event.target as HTMLInputElement).id)} onChange={() => setInvalidField('')}>
          {invalidField && <p id="analysis-field-error" role="alert" className="text-sm text-red-700">Complete the highlighted field.</p>}
          <div>
            <Label htmlFor="ticker" className="mb-2">
              Ticker
            </Label>
            <Input
              aria-invalid={invalidField === "ticker"}
              aria-describedby={invalidField === "ticker" ? "analysis-field-error" : undefined}
              id="ticker"
              value={ticker}
              onChange={(event) => setTicker(event.target.value.toUpperCase())}
              placeholder="AAPL"
              required
            />
          </div>
          <div>
            <Label htmlFor="tradeDate" className="mb-2">
              Date
            </Label>
            <Input
              aria-invalid={invalidField === "tradeDate"}
              aria-describedby={invalidField === "tradeDate" ? "analysis-field-error" : undefined}
              id="tradeDate"
              type="date"
              value={tradeDate}
              onChange={(event) => setTradeDate(event.target.value)}
              disabled={realtimeData}
              required
            />
          </div>
          <label
            htmlFor="realtimeData"
            className="flex cursor-pointer items-center gap-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <input
              id="realtimeData"
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300"
              checked={realtimeData}
              onChange={(event) => setRealtimeData(event.target.checked)}
            />
            <span className="min-w-0">
              Realtime data
            </span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="language" className="mb-2">
                Language
              </Label>
              <select
                id="language"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={language}
                onChange={(event) => setLanguage(event.target.value)}
              >
                <option value="Chinese">Chinese</option>
                <option value="English">English</option>
              </select>
            </div>
            <div>
              <Label htmlFor="depth" className="mb-2">
                Depth
              </Label>
              <select
                id="depth"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={depth}
                onChange={(event) => setDepth(Number(event.target.value))}
              >
                <option value={1}>Shallow · {pricing[1]} credit{pricing[1] === 1 ? '' : 's'}</option>
                <option value={3}>Medium · {pricing[3]} credits</option>
                <option value={5}>Deep · {pricing[5]} credits</option>
              </select>
            </div>
          </div>
          {models.length ? (
            <div className="space-y-3">
              <div><Label htmlFor="analysis-quick-model" className="mb-2">Quick Model · Research and debate</Label><select aria-invalid={invalidField === "analysis-quick-model"} aria-describedby={invalidField === "analysis-quick-model" ? "analysis-field-error" : undefined} id="analysis-quick-model" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={selectedQuickId ?? ''} onChange={event => setQuickModelConfigId(Number(event.target.value))} required>{quickModels.map(model => <option key={model.id} value={model.id}>{model.name} · {model.modelName}</option>)}</select></div>
              <div><Label htmlFor="analysis-deep-model" className="mb-2">Deep Model · In-depth research and decisions</Label><select aria-invalid={invalidField === "analysis-deep-model"} aria-describedby={invalidField === "analysis-deep-model" ? "analysis-field-error" : undefined} id="analysis-deep-model" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={selectedDeepId ?? ''} onChange={event => setDeepModelConfigId(Number(event.target.value))} required>{deepModels.map(model => <option key={model.id} value={model.id}>{model.name} · {model.modelName}</option>)}</select></div>
              <p className="text-xs text-slate-500">Choose models for initial research and in-depth decisions.</p>
            </div>
          ) : <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">No models are available. Contact your administrator.</div>}
          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
            <div className="flex items-center justify-between gap-3">
              <span>{getDepthLabel(depth)} analysis</span>
              <span className="font-medium text-slate-950">
                {selectedDepthCost} credits
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Balance after queueing:{' '}
              {Math.max(0, payload.credits - selectedDepthCost)}
            </div>
          </div>
          <Button
            aria-busy={submitting}
            type="submit"
            className="w-full rounded-md"
            disabled={submitting || retryingJobId !== null || deletingJobId !== null || !hasEnoughCredits || !selectedQuickId || !selectedDeepId}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {submitting ? 'Queueing…' : hasEnoughCredits ? 'Queue Analysis' : 'Not Enough Credits'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

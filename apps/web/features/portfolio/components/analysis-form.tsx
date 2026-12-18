import { Brain, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import type { PortfolioState } from '../use-portfolio';

export function AnalysisForm({ state }: { state: PortfolioState }) {
  const {
    payload, portfolio, selectedAnalysisCost, defaultModel, handleAnalyzeSelected,
    selectedWatchlistIds, analysisDepth, setAnalysisDepth, analysisRealtimeData,
    setAnalysisRealtimeData, busy, data
  } = state;

  return (
    <Card className="rounded-lg border-slate-200 py-5 shadow-sm">
      <CardHeader className="px-5">
        <CardTitle className="text-base">AI Analysis</CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        <form className="space-y-4" onSubmit={handleAnalyzeSelected}>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="analysisDepth" className="mb-2">
                Depth
              </Label>
              <select
                id="analysisDepth"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={analysisDepth}
                onChange={(event) => setAnalysisDepth(Number(event.target.value))}
              >
                <option value={1}>Shallow</option>
                <option value={3}>Medium</option>
                <option value={5}>Deep</option>
              </select>
            </div>
            <div>
              <Label className="mb-2">Credits</Label>
              <div className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700">
                {selectedAnalysisCost}
              </div>
            </div>
          </div>
          <label
            htmlFor="analysisRealtimeData"
            className="flex cursor-pointer items-center gap-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <input
              id="analysisRealtimeData"
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300"
              checked={analysisRealtimeData}
              onChange={(event) => setAnalysisRealtimeData(event.target.checked)}
            />
            <span>Realtime data</span>
          </label>
          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
            <div className="flex items-center justify-between gap-3">
              <span>{selectedWatchlistIds.length} selected</span>
              <span className="font-medium text-slate-950">
                {payload.credits} credits available
              </span>
            </div>
            <div className="mt-1 truncate text-xs text-slate-500">
              {defaultModel
                ? `${defaultModel.name} · ${defaultModel.modelName}`
                : 'No active model configured'}
            </div>
          </div>
          <Button
            className="w-full rounded-md"
            disabled={
              !portfolio ||
              !selectedWatchlistIds.length ||
              !defaultModel ||
              selectedAnalysisCost > payload.credits ||
              busy === 'analyze'
            }
            type="submit"
          >
            {busy === 'analyze' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Brain className="h-4 w-4" />
            )}
            {selectedAnalysisCost > payload.credits
              ? 'Not Enough Credits'
              : 'Analyze Selected'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

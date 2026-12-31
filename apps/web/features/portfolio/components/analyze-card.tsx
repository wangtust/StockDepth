"use client";

import { FormEvent, useState } from "react";
import { Brain, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  getDepthCreditCostFromConfig,
  normalizePricingConfig
} from "@core/analysis/pricing";
import type { DefaultModel, PaperPortfolio } from "../types";
import type { AnalysisPricing } from "@/features/analysis/types";

export type AnalyzeCardProps = {
  portfolio: PaperPortfolio | null;
  defaultModel: DefaultModel | null;
  credits: number;
  pricing?: AnalysisPricing;
  selectedIds: number[];
  busy: boolean;
  onAnalyze: (input: {
    depth: number;
    realtimeData: boolean;
    watchlistItemIds: number[];
  }) => Promise<boolean>;
};

/** Batch AI analysis over selected watchlist stocks (credit-gated). */
export function AnalyzeCard({
  portfolio,
  defaultModel,
  credits,
  pricing,
  selectedIds,
  busy,
  onAnalyze
}: AnalyzeCardProps) {
  const normalized = normalizePricingConfig(pricing);
  const [depth, setDepth] = useState(1);
  const [realtimeData, setRealtimeData] = useState(true);
  const selectedCost =
    getDepthCreditCostFromConfig(depth, normalized) * selectedIds.length;
  const notEnoughCredits = selectedCost > credits;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    await onAnalyze({ depth, realtimeData, watchlistItemIds: selectedIds });
  }

  return (
    <Card className="py-5">
      <CardHeader className="px-5">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="flex size-8 items-center justify-center rounded-lg bg-info-soft text-info">
            <Brain className="h-4 w-4" />
          </span>
          AI Analysis
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="analysisDepth" className="mb-2">
                Depth
              </Label>
              <Select
                id="analysisDepth"
                value={depth}
                onChange={(event) => setDepth(Number(event.target.value))}
              >
                <option value={1}>Shallow</option>
                <option value={3}>Medium</option>
                <option value={5}>Deep</option>
              </Select>
            </div>
            <div>
              <Label className="mb-2">Credits</Label>
              <div className="flex h-9 items-center rounded-md border border-border bg-muted/40 px-3 text-sm text-muted-foreground tabular">
                {selectedCost}
              </div>
            </div>
          </div>
          <label
            htmlFor="analysisRealtimeData"
            className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm text-foreground transition-colors hover:border-border/70"
          >
            <input
              id="analysisRealtimeData"
              type="checkbox"
              className="size-4 rounded border-border accent-brand"
              checked={realtimeData}
              onChange={(event) => setRealtimeData(event.target.checked)}
            />
            <span>Realtime data</span>
          </label>
          <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-3 text-sm text-muted-foreground">
            <div className="flex items-center justify-between gap-3">
              <span className="tabular">{selectedIds.length} selected</span>
              <span className="font-semibold text-foreground tabular">
                {credits} credits available
              </span>
            </div>
            <div className="mt-1 truncate text-xs">
              {defaultModel
                ? `${defaultModel.name} · ${defaultModel.modelName}`
                : "No active model configured"}
            </div>
          </div>
          <Button
            className="h-10 w-full rounded-lg font-semibold"
            variant="brand"
            disabled={
              !portfolio ||
              !selectedIds.length ||
              !defaultModel ||
              notEnoughCredits ||
              busy
            }
            type="submit"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
            {notEnoughCredits ? "Not Enough Credits" : "Analyze Selected"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

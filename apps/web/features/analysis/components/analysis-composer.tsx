"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { ChevronDown, Loader2, Play, SlidersHorizontal } from "lucide-react";
import {
  getDepthCreditCostFromConfig,
  getDepthLabel,
  normalizePricingConfig
} from "@core/analysis/pricing";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { todayAnalysisDate } from "@/features/analysis/format";
import type {
  AnalysisModelOption,
  AnalysisPricing,
  CreateJobInput
} from "@/features/analysis/types";
import { cn } from "@/lib/utils";

const ANALYSTS = ["market", "social", "news", "fundamentals"] as const;

export type AnalysisComposerProps = {
  models: AnalysisModelOption[];
  pricing?: AnalysisPricing;
  credits: number;
  /** True while any workspace mutation is in flight (submit included). */
  actionsBusy: boolean;
  onSubmit: (input: CreateJobInput) => Promise<void>;
};

/**
 * New-analysis form. Collapsed by default below 1280px (post-mount, so the
 * server render stays stable) to keep queue + report above the fold.
 * Field ids and the invalid-field wiring are frozen test contracts.
 */
export function AnalysisComposer({
  models,
  pricing,
  credits,
  actionsBusy,
  onSubmit
}: AnalysisComposerProps) {
  const normalized = normalizePricingConfig(pricing);
  const [formExpanded, setFormExpanded] = useState(true);
  const [ticker, setTicker] = useState("AAPL");
  const [tradeDate, setTradeDate] = useState("");
  const [realtimeData, setRealtimeData] = useState(false);
  const [language, setLanguage] = useState("English");
  const [depth, setDepth] = useState(1);
  const [quickModelConfigId, setQuickModelConfigId] = useState<number | null>(null);
  const [deepModelConfigId, setDeepModelConfigId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [invalidField, setInvalidField] = useState("");
  const submitLock = useRef(false);

  useEffect(() => {
    setTradeDate(todayAnalysisDate());
  }, []);
  useEffect(() => {
    if (window.matchMedia("(max-width: 1279px)").matches) setFormExpanded(false);
  }, []);

  const quickModels = models.filter((model) => model.quickEnabled);
  const deepModels = models.filter((model) => model.deepEnabled);
  const selectedQuickId = quickModels.some((model) => model.id === quickModelConfigId)
    ? quickModelConfigId
    : (quickModels.find((model) => model.isDefault) ?? quickModels[0])?.id ?? null;
  const selectedDeepId = deepModels.some((model) => model.id === deepModelConfigId)
    ? deepModelConfigId
    : (deepModels.find((model) => model.isDefault) ?? deepModels[0])?.id ?? null;

  const selectedDepthCost = getDepthCreditCostFromConfig(depth, normalized);
  const hasEnoughCredits = credits >= selectedDepthCost;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Synchronous ref lock (mirrors the original workspace actionLock):
    // duplicate dispatches must return before touching state, so a blocked
    // second call can never clear the in-flight first call's busy UI.
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    try {
      await onSubmit({
        quickModelConfigId: selectedQuickId,
        deepModelConfigId: selectedDeepId,
        ticker,
        tradeDate,
        realtimeData,
        language,
        depth,
        analysts: [...ANALYSTS]
      });
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <Card className="py-5">
      <CardHeader className="px-5">
        <button
          type="button"
          aria-expanded={formExpanded}
          aria-controls="new-analysis-form"
          onClick={() => setFormExpanded((value) => !value)}
          className="flex w-full items-center justify-between gap-2 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <CardTitle className="flex items-center gap-2 text-base">
            <span className="flex size-8 items-center justify-center rounded-lg bg-success-soft text-success">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            New Analysis
          </CardTitle>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform",
              !formExpanded && "-rotate-90"
            )}
          />
        </button>
      </CardHeader>
      {formExpanded && (
        <CardContent className="px-5">
          <form
            id="new-analysis-form"
            className="space-y-4"
            onSubmit={handleSubmit}
            onInvalid={(event) =>
              setInvalidField((event.target as HTMLInputElement).id)
            }
            onChange={() => setInvalidField("")}
          >
            {invalidField && (
              <p
                id="analysis-field-error"
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                Complete the highlighted field.
              </p>
            )}
            <div>
              <Label htmlFor="ticker" className="mb-2">
                Ticker
              </Label>
              <Input
                aria-invalid={invalidField === "ticker"}
                aria-describedby={
                  invalidField === "ticker" ? "analysis-field-error" : undefined
                }
                id="ticker"
                value={ticker}
                onChange={(event) => setTicker(event.target.value.toUpperCase())}
                placeholder="AAPL"
                required
                className="h-10 font-medium uppercase"
              />
            </div>
            <div>
              <Label htmlFor="tradeDate" className="mb-2">
                Date
              </Label>
              <Input
                aria-invalid={invalidField === "tradeDate"}
                aria-describedby={
                  invalidField === "tradeDate" ? "analysis-field-error" : undefined
                }
                id="tradeDate"
                type="date"
                value={tradeDate}
                onChange={(event) => setTradeDate(event.target.value)}
                disabled={realtimeData}
                required
                className="h-10"
              />
            </div>
            <label
              htmlFor="realtimeData"
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm text-foreground transition-colors hover:border-border/80"
            >
              <input
                id="realtimeData"
                type="checkbox"
                className="size-4 rounded border-border accent-brand"
                checked={realtimeData}
                onChange={(event) => setRealtimeData(event.target.checked)}
              />
              <span className="min-w-0">Realtime data</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="language" className="mb-2">
                  Language
                </Label>
                <Select
                  id="language"
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                >
                  <option value="Chinese">Chinese</option>
                  <option value="English">English</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="depth" className="mb-2">
                  Depth
                </Label>
                <Select
                  id="depth"
                  value={depth}
                  onChange={(event) => setDepth(Number(event.target.value))}
                >
                  <option value={1}>
                    {getDepthLabel(1)} · {normalized[1]} credit{normalized[1] === 1 ? "" : "s"}
                  </option>
                  <option value={3}>
                    {getDepthLabel(3)} · {normalized[3]} credits
                  </option>
                  <option value={5}>
                    {getDepthLabel(5)} · {normalized[5]} credits
                  </option>
                </Select>
              </div>
            </div>
            {models.length ? (
              <div className="space-y-3">
                <div>
                  <Label htmlFor="analysis-quick-model" className="mb-2">
                    Quick Model · Research and debate
                  </Label>
                  <Select
                    aria-invalid={invalidField === "analysis-quick-model"}
                    aria-describedby={
                      invalidField === "analysis-quick-model"
                        ? "analysis-field-error"
                        : undefined
                    }
                    id="analysis-quick-model"
                    value={selectedQuickId ?? ""}
                    onChange={(event) => setQuickModelConfigId(Number(event.target.value))}
                    required
                  >
                    {quickModels.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.name} · {model.modelName}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="analysis-deep-model" className="mb-2">
                    Deep Model · In-depth research and decisions
                  </Label>
                  <Select
                    aria-invalid={invalidField === "analysis-deep-model"}
                    aria-describedby={
                      invalidField === "analysis-deep-model"
                        ? "analysis-field-error"
                        : undefined
                    }
                    id="analysis-deep-model"
                    value={selectedDeepId ?? ""}
                    onChange={(event) => setDeepModelConfigId(Number(event.target.value))}
                    required
                  >
                    {deepModels.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.name} · {model.modelName}
                      </option>
                    ))}
                  </Select>
                </div>
                <p className="text-xs text-muted-foreground">
                  Choose models for initial research and in-depth decisions.
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
                No models are available. Contact your administrator.
              </div>
            )}
            <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-3 text-sm text-muted-foreground">
              <div className="flex items-center justify-between gap-3">
                <span>{getDepthLabel(depth)} analysis</span>
                <span className="font-semibold text-foreground tabular">
                  {selectedDepthCost} credits
                </span>
              </div>
              <div className="mt-1 text-xs tabular">
                Balance after queueing: {Math.max(0, credits - selectedDepthCost)}
              </div>
            </div>
            <Button
              aria-busy={submitting}
              type="submit"
              variant="brand"
              className="h-10 w-full rounded-lg font-semibold"
              disabled={
                submitting ||
                actionsBusy ||
                !hasEnoughCredits ||
                selectedQuickId === null ||
                selectedDeepId === null
              }
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {submitting
                ? "Queueing…"
                : hasEnoughCredits
                  ? "Queue Analysis"
                  : "Not Enough Credits"}
            </Button>
          </form>
        </CardContent>
      )}
    </Card>
  );
}

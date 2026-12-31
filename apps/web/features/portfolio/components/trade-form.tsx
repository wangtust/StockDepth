"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Loader2
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ApiError, isApiError } from "@/lib/api/client";
import {
  createManualTradeOperation,
  isDefinitiveTradeRejection,
  type ManualTradeBody,
  type ManualTradeOperation
} from "@/lib/paper/manual-trade-client";
import { createTrade } from "../api";
import { centsUnits, exactMoney } from "@/features/common/market-display";
import { cn } from "@/lib/utils";
import type { PaperPortfolio, Position } from "../types";

export type TradeFormProps = {
  portfolio: PaperPortfolio | null;
  positions: Position[];
  ticker: string;
  side: "buy" | "sell";
  currency: string;
  onTickerChange: (ticker: string) => void;
  onSideChange: (side: "buy" | "sell") => void;
  /** Refresh the paper payload after a confirmed mutation. */
  onMutated: () => Promise<void>;
  onFailed: (message: string) => void;
};

/**
 * Manual simulated trade. Writes carry an idempotency key: only structured,
 * definitive rejections retire an operation; timeouts/conflicts/5xx stay
 * uncertain and are retried with the original key (frozen behavior).
 */
export function TradeForm({
  portfolio,
  positions,
  ticker,
  side,
  currency,
  onTickerChange,
  onSideChange,
  onMutated,
  onFailed
}: TradeFormProps) {
  const [quantity, setQuantity] = useState("10");
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertainTrades, setUncertainTrades] = useState<ManualTradeOperation[]>([]);
  const tradeInFlight = useRef(false);
  const tradeOperation = useRef<ManualTradeOperation | null>(null);
  useEffect(() => {
    tradeOperation.current = null;
  }, [portfolio?.id, ticker, side, quantity, price, note]);

  const selectedPosition = positions.find(
    (position) => position.ticker === ticker.toUpperCase()
  );

  async function sendTrade(operation: ManualTradeOperation) {
    if (tradeInFlight.current) return;
    tradeInFlight.current = true;
    setBusy(true);
    setError("");
    let confirmed = false;
    try {
      const result = await createTrade(operation.body, operation.key);
      confirmed = Boolean(result?.trade && Number.isSafeInteger(result.trade.id));
      if (!confirmed) throw new ApiError(200, "Unrecognized trade response");
      if (tradeOperation.current?.key === operation.key) tradeOperation.current = null;
      setUncertainTrades((current) =>
        current.filter((item) => item.key !== operation.key)
      );
      setNote((current) => (current === operation.body.note ? "" : current));
      await onMutated();
    } catch (err) {
      const status = isApiError(err) ? err.status : 0;
      if (!confirmed) {
        if (isDefinitiveTradeRejection(status, err instanceof ApiError ? { error: err.message } : null)) {
          if (tradeOperation.current?.key === operation.key) tradeOperation.current = null;
          setUncertainTrades((current) =>
            current.filter((item) => item.key !== operation.key)
          );
          setError(`Trade rejected: ${err instanceof Error ? err.message : String(err)}`);
          return;
        }
        setUncertainTrades((current) =>
          current.some((item) => item.key === operation.key)
            ? current
            : [...current, operation]
        );
        setError(
          `Trade response uncertain; it may already have executed. ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    } finally {
      tradeInFlight.current = false;
      setBusy(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (tradeInFlight.current) return;
    if (!portfolio) {
      onFailed("Create a paper portfolio first.");
      return;
    }
    const quantityValue = Number(quantity);
    const priceValue = Number(price);
    if (!Number.isSafeInteger(quantityValue) || quantityValue <= 0) {
      onFailed("Shares must be a positive whole number.");
      return;
    }
    if (!Number.isFinite(priceValue) || priceValue <= 0) {
      onFailed("Price must be a positive number.");
      return;
    }
    const body: ManualTradeBody = {
      portfolioId: portfolio.id,
      ticker,
      side,
      quantity: quantityValue,
      price: priceValue,
      note
    };
    const operation = tradeOperation.current ?? createManualTradeOperation(body);
    tradeOperation.current = operation;
    await sendTrade(operation);
  }

  return (
    <Card className="py-5">
      <CardHeader className="px-5">
        <CardTitle className="text-base">Simulated Trade</CardTitle>
        <p className="text-sm text-muted-foreground">
          Price is your explicit simulated input; shared quotes do not replace it.
        </p>
      </CardHeader>
      <CardContent className="px-5">
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-3">
            <div>
              <Label htmlFor="tradeTicker" className="mb-2">
                Ticker
              </Label>
              <Input
                id="tradeTicker"
                value={ticker}
                onChange={(event) => onTickerChange(event.target.value.toUpperCase())}
                placeholder="AAPL"
                required
                className="uppercase"
              />
            </div>
            <div>
              <Label htmlFor="tradeSide" className="mb-2">
                Side
              </Label>
              <Select
                id="tradeSide"
                value={side}
                onChange={(event) => onSideChange(event.target.value as "buy" | "sell")}
              >
                <option value="buy">Buy</option>
                <option value="sell">Sell</option>
              </Select>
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
                className="tabular"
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
                className="tabular"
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
          {uncertainTrades.map((operation) => (
            <div
              key={operation.key}
              role="status"
              className="rounded-lg border border-warning/30 bg-warning-soft p-3 text-sm text-warning-soft-foreground"
            >
              <p>
                Response uncertain: {operation.body.side} {operation.body.quantity}{" "}
                {operation.body.ticker} @ {operation.body.price}. It may already have
                executed. Refresh to inspect trades, or explicitly retry the original
                request with the same key. Changed inputs submit a separate trade. Keep
                this page open until resolved.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-2 rounded-lg"
                disabled={busy}
                onClick={() => void sendTrade(operation)}
              >
                Retry original trade
              </Button>
            </div>
          ))}
          {error && (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          {selectedPosition && (
            <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2.5 text-sm text-muted-foreground tabular">
              Holding {selectedPosition.quantity} shares at{" "}
              {exactMoney(centsUnits(selectedPosition.avgCostCents), currency)} avg.
            </div>
          )}
          <Button
            className={cn(
              "h-10 w-full rounded-lg font-semibold",
              side === "buy"
                ? "bg-success text-white shadow-sm hover:bg-success/90"
                : "bg-destructive text-white shadow-sm hover:bg-destructive/90"
            )}
            disabled={!portfolio || busy}
            type="submit"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : side === "buy" ? (
              <ArrowDownToLine className="h-4 w-4" />
            ) : (
              <ArrowUpFromLine className="h-4 w-4" />
            )}
            {side === "buy" ? "Buy" : "Sell"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

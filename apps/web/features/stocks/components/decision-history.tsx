"use client";

import { useState } from "react";
import { RefreshCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { useDecisionHistory, useDecisionReport } from "../hooks";

const ACTION_CLASS: Record<string, string> = {
  buy: "text-success",
  sell: "text-destructive",
  hold: "text-warning"
};

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

/**
 * Historical decision chart: daily closes with BUY/SELL/HOLD markers,
 * filterable by range/basis/action, with a report dialog per decision.
 * Chart colors use design tokens (fill and stroke utilities), never hex.
 */
export function DecisionHistory({ id }: { id: string }) {
  const [from, setFrom] = useState(() => isoDay(new Date(Date.now() - 365 * 86400000)));
  const [to, setTo] = useState(() => isoDay(new Date()));
  const [basis, setBasis] = useState("analysis");
  const [filter, setFilter] = useState("all");
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);

  const { data, error, isLoading, mutate } = useDecisionHistory(
    id,
    from,
    to,
    basis
  );
  const {
    data: report,
    error: reportError,
    isLoading: reportLoading
  } = useDecisionReport(selectedJobId);

  const prices = (data?.prices || []).filter(
    (price) => Number.isFinite(Number(price.close)) && Number(price.close) > 0
  );
  const decisions = (data?.decisions || []).filter(
    (row) =>
      filter === "all" || (filter === "unknown" ? !row.action : row.action === filter)
  );

  const min = prices.length ? Math.min(...prices.map((p) => Number(p.close))) : 0;
  const max = prices.length ? Math.max(...prices.map((p) => Number(p.close))) : 1;
  const pad = Math.max((max - min) * 0.12, max * 0.005);
  const lo = min - pad;
  const hi = max + pad;
  const start = prices.length ? Date.parse(prices[0].date) : 0;
  const end = prices.length ? Date.parse(prices.at(-1)!.date) : 1;
  const x = (date: string) =>
    70 + ((Date.parse(date) - start) / Math.max(end - start, 86400000)) * 900;
  const maxStack = Math.max(
    1,
    ...Object.values(
      decisions.reduce<Record<string, number>>((counts, row) => {
        counts[row.date] = (counts[row.date] || 0) + 1;
        return counts;
      }, {})
    )
  );
  const plotBottom = 285 + maxStack * 17;
  const y = (price: string) =>
    plotBottom - ((Number(price) - lo) / (hi - lo)) * 240;
  const points = prices.map((p) => `${x(p.date)},${y(p.close)}`).join(" ");

  const mapped = decisions.map((row) => {
    // Only shift weekends to the immediately following Monday; missing
    // sessions stay unpriced instead of moving a signal across a gap.
    let price = prices.find((p) => p.date === row.date);
    if (!price && [0, 6].includes(new Date(`${row.date}T00:00:00Z`).getUTCDay())) {
      const next = new Date(`${row.date}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + (next.getUTCDay() === 6 ? 2 : 1));
      price = prices.find((p) => p.date === isoDay(next));
    }
    return { ...row, price };
  });
  const groups = new Map<string, typeof mapped>();
  for (const row of mapped) {
    if (row.price && row.action) {
      groups.set(row.price.date, [...(groups.get(row.price.date) || []), row]);
    }
  }

  const columns: DataTableColumn<(typeof mapped)[number]>[] = [
    {
      id: "date",
      header: "Date",
      sortable: true,
      sortValue: (row) => row.date,
      cell: (row) => (
        <span className="text-muted-foreground tabular">
          {row.date}
          {basis === "generated" && (
            <span className="block text-muted-foreground/70">
              Analysis: {row.analysisDate}
            </span>
          )}
        </span>
      )
    },
    {
      id: "action",
      header: "Decision",
      sortable: true,
      sortValue: (row) => row.action ?? "",
      cell: (row) => (
        <span className={ACTION_CLASS[row.action || ""] ?? "text-muted-foreground"}>
          <span className="font-semibold">
            {row.action?.toUpperCase() ||
              (row.extractionStatus === "unrecognized"
                ? "Unrecognized"
                : "Pending")}
          </span>
          <span className="mt-0.5 block max-w-xs font-normal text-muted-foreground">
            {row.summary}
          </span>
        </span>
      )
    },
    {
      id: "reference",
      header: "Reference close",
      cell: (row) => (
        <span className="text-muted-foreground tabular">
          {row.price ? `${row.price.close} (${row.price.date})` : "Price unavailable"}
        </span>
      )
    },
    {
      id: "generated",
      header: "Generated",
      cell: (row) => (
        <span className="text-muted-foreground tabular">
          {row.completedAt ? new Date(row.completedAt).toLocaleString("en-US") : "—"}
        </span>
      )
    },
    {
      id: "model",
      header: "Model",
      cell: (row) => row.model || "—"
    },
    {
      id: "report",
      header: "Report",
      cell: (row) => (
        <button
          type="button"
          className="rounded-sm font-medium text-success underline underline-offset-2 hover:text-success/80 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          onClick={() => setSelectedJobId(row.jobId)}
        >
          View #{row.jobId}
        </button>
      )
    }
  ];

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          Historical decisions
        </h2>
        <Button variant="outline" size="sm" className="rounded-lg" onClick={() => void mutate()}>
          <RefreshCcw className="size-3.5" />
          Refresh
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm text-muted-foreground">
          From{" "}
          <Input
            aria-label="From date"
            className="h-9 w-auto"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label className="space-y-1 text-sm text-muted-foreground">
          To{" "}
          <Input
            aria-label="To date"
            className="h-9 w-auto"
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
        <label className="space-y-1 text-sm text-muted-foreground">
          Date{" "}
          <Select
            aria-label="Date basis"
            className="w-auto"
            value={basis}
            onChange={(event) => setBasis(event.target.value)}
          >
            <option value="analysis">Analysis date</option>
            <option value="generated">Report generated date</option>
          </Select>
        </label>
        <label className="space-y-1 text-sm text-muted-foreground">
          Decision{" "}
          <Select
            aria-label="Decision"
            className="w-auto"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            {["all", "buy", "sell", "hold", "unknown"].map((action) => (
              <option key={action} value={action}>
                {action.toUpperCase()}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {!from || !to || from > to ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive"
        >
          Choose a valid date range.
        </p>
      ) : null}
      {isLoading && (
        <p role="status" className="text-muted-foreground">
          Loading decisions and prices…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive"
        >
          Unable to load history. Choose a range within 10 years and retry.
        </p>
      )}
      {data && (
        <>
          <p className="text-muted-foreground">
            {data.source || "No price source"} · Unadjusted close ·{" "}
            {data.currency || "Currency unknown"} · Market dates:{" "}
            {data.timezone || "UTC"}. BUY ▲ · SELL ▼ · HOLD ●
          </p>
          <p className="text-sm text-muted-foreground">
            Markers show report recommendations at reference closing prices, not
            executed trades. Weekend reports use the following Monday when
            available; other missing sessions stay unpriced. Report generation
            time is shown below.
          </p>
          {!prices.length ? (
            <p className="rounded-lg border border-dashed border-border bg-muted/40 px-4 py-6 text-center text-muted-foreground">
              No daily prices in this range. Check the market sync status below.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-muted/30 p-2">
              <svg
                role="img"
                aria-label="Historical closing prices with analysis decision markers"
                viewBox={`0 0 1000 ${plotBottom + 55}`}
                className="min-w-[650px] w-full"
              >
                {[0, 1, 2, 3, 4].map((index) => {
                  const value = lo + ((hi - lo) * index) / 4;
                  const py = plotBottom - index * 60;
                  return (
                    <g key={index}>
                      <line x1="70" x2="970" y1={py} y2={py} className="stroke-border" />
                      <text x="60" y={py + 4} textAnchor="end" fontSize="11" className="fill-muted-foreground">
                        {value.toFixed(2)}
                      </text>
                    </g>
                  );
                })}
                <polyline
                  points={points}
                  fill="none"
                  className="stroke-info"
                  strokeWidth="2"
                />
                {prices
                  .filter(
                    (_, index) =>
                      index === 0 ||
                      index === prices.length - 1 ||
                      index % Math.max(1, Math.floor(prices.length / 5)) === 0
                  )
                  .map((price) => (
                    <text
                      key={price.date}
                      x={x(price.date)}
                      y={plotBottom + 40}
                      textAnchor="middle"
                      fontSize="10"
                      className="fill-muted-foreground"
                    >
                      {price.date}
                    </text>
                  ))}
                {[...groups.entries()]
                  .flatMap(([date, items]) =>
                    items.map((row, index) => {
                      const px = x(date);
                      const py = y(row.price!.close);
                      const my = py - 18 - index * 17;
                      return (
                        <g
                          key={row.jobId}
                          role="button"
                          tabIndex={0}
                          aria-label={`${row.action} ${row.date}, report ${row.jobId}`}
                          className="cursor-pointer"
                          onClick={() => setSelectedJobId(row.jobId)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedJobId(row.jobId);
                            }
                          }}
                        >
                          <title>{`${row.action?.toUpperCase()} · ${row.date} · ${row.price!.close} ${data.currency || ""}\n${row.model || ""}\n${row.summary || ""}`}</title>
                          <line
                            x1={px}
                            x2={px}
                            y1={py}
                            y2={my}
                            className={
                              row.action === "buy"
                                ? "stroke-success"
                                : row.action === "sell"
                                  ? "stroke-destructive"
                                  : "stroke-warning"
                            }
                            strokeDasharray="2 2"
                          />
                          {row.action === "hold" ? (
                            <circle cx={px} cy={my} r="6" className="fill-warning" />
                          ) : (
                            <path
                              d={
                                row.action === "buy"
                                  ? `M ${px} ${my - 7} l -7 12 h 14 Z`
                                  : `M ${px} ${my + 7} l -7 -12 h 14 Z`
                              }
                              className={
                                row.action === "buy"
                                  ? "fill-success"
                                  : "fill-destructive"
                              }
                            />
                          )}
                        </g>
                      );
                    })
                  )}
              </svg>
            </div>
          )}
          <p className="text-muted-foreground tabular">
            {data.decisions.length} reports ·{" "}
            {data.decisions.filter((row) => !row.action).length} unrecognized /
            pending
          </p>
          {!mapped.length ? (
            <p className="rounded-lg border border-dashed border-border bg-muted/40 px-4 py-6 text-center text-muted-foreground">
              No matching completed analysis records.
            </p>
          ) : (
            <DataTable
              columns={columns}
              rows={mapped}
              rowKey={(row) => row.jobId}
              caption="Historical analysis decisions with reference closes"
              minWidth={760}
              dense
            />
          )}
        </>
      )}

      <Dialog
        open={selectedJobId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedJobId(null);
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Report #{selectedJobId ?? ""}</DialogTitle>
            <DialogDescription className="sr-only">
              Saved decision report for this analysis job
            </DialogDescription>
          </DialogHeader>
          {reportLoading && (
            <p role="status" className="text-muted-foreground">
              Loading report…
            </p>
          )}
          {reportError && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive"
            >
              Report unavailable.
            </p>
          )}
          {report && (
            <div className="max-h-[70vh] overflow-auto pr-1">
              <h3 className="text-lg font-semibold tracking-tight text-foreground">
                {report.report.title}
              </h3>
              <MarkdownRenderer content={report.report.content} />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

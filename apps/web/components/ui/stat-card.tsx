import * as React from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export type StatCardTone = "default" | "success" | "warning" | "info" | "destructive";

const TONE_ICON = {
  default: "bg-muted text-muted-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  info: "bg-info-soft text-info",
  destructive: "bg-destructive/10 text-destructive"
} as const;

const TONE_VALUE = {
  default: "text-foreground",
  success: "text-success-soft-foreground dark:text-success",
  warning: "text-warning-soft-foreground dark:text-warning",
  info: "text-info-soft-foreground dark:text-info",
  destructive: "text-destructive"
} as const;

export type StatCardProps = {
  label: React.ReactNode;
  value: React.ReactNode;
  /** Small secondary line under the value (context, delta, caption). */
  detail?: React.ReactNode;
  icon?: LucideIcon;
  tone?: StatCardTone;
  /** Show the skeleton shape instead of the value while data loads. */
  loading?: boolean;
  className?: string;
};

/**
 * KPI summary card: label, large tabular value, optional detail line and
 * icon. The canonical first block of dashboard pages (CONTRACTS §5.3).
 */
export function StatCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = "default",
  loading = false,
  className
}: StatCardProps) {
  return (
    <div
      data-slot="stat-card"
      className={cn(
        "flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-5 shadow-soft",
        className
      )}
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-muted-foreground">{label}</p>
        {loading ? (
          <>
            <Skeleton className="mt-2 h-8 w-28" />
            <Skeleton className="mt-2 h-3 w-24" />
          </>
        ) : (
          <>
            <p className={cn("mt-1.5 text-2xl font-bold tracking-tight tabular lg:text-3xl", TONE_VALUE[tone])}>
              {value}
            </p>
            {detail && <p className="mt-1 text-sm leading-5 text-muted-foreground">{detail}</p>}
          </>
        )}
      </div>
      {Icon && (
        <span
          aria-hidden="true"
          className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", TONE_ICON[tone])}
        >
          <Icon className="size-5" />
        </span>
      )}
    </div>
  );
}

/** Responsive grid wrapper for StatCard rows (1 → 2 → 4 columns). */
export function StatCardGrid({
  columns = 4,
  className,
  children
}: {
  columns?: 2 | 3 | 4;
  className?: string;
  children: React.ReactNode;
}) {
  const columnsClass =
    columns === 2
      ? "sm:grid-cols-2"
      : columns === 3
        ? "sm:grid-cols-2 xl:grid-cols-3"
        : "sm:grid-cols-2 xl:grid-cols-4";
  return (
    <div className={cn("grid gap-4", columnsClass, className)}>{children}</div>
  );
}

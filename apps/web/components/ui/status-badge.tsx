import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Semantic status pill shared by user and admin surfaces.
 * Status semantics (CONTRACTS §5.3: color is never the only carrier —
 * every pill also renders its label text):
 * - success: complete / active / healthy
 * - info: running / default
 * - warning: queued / retrying / warning / unavailable
 * - destructive: failed / offline / deleted
 * - muted: cancelled / disabled / unknown / member
 */
const STATUS_STYLES: Record<string, string> = {
  active: "border-success/30 bg-success-soft text-success-soft-foreground dark:text-success",
  complete: "border-success/30 bg-success-soft text-success-soft-foreground dark:text-success",
  healthy: "border-success/30 bg-success-soft text-success-soft-foreground dark:text-success",
  running: "border-info/30 bg-info-soft text-info-soft-foreground dark:text-info",
  default: "border-info/30 bg-info-soft text-info-soft-foreground dark:text-info",
  queued: "border-warning/30 bg-warning-soft text-warning-soft-foreground dark:text-warning",
  warning: "border-warning/30 bg-warning-soft text-warning-soft-foreground dark:text-warning",
  retrying: "border-warning/30 bg-warning-soft text-warning-soft-foreground dark:text-warning",
  failed: "border-destructive/30 bg-destructive/10 text-destructive",
  offline: "border-destructive/30 bg-destructive/10 text-destructive",
  deleted: "border-destructive/30 bg-destructive/10 text-destructive",
  cancelled: "border-border bg-muted text-muted-foreground",
  disabled: "border-border bg-muted text-muted-foreground",
  unknown: "border-border bg-muted text-muted-foreground",
  member: "border-border bg-muted text-muted-foreground",
  admin: "border-info/30 bg-info-soft text-info-soft-foreground dark:text-info",
  super_admin: "border-info/40 bg-info-soft text-info-soft-foreground dark:text-info"
};

export type StatusBadgeProps = {
  status?: string | null;
  /** Render a live dot for in-progress states (running/queued). */
  dot?: boolean;
  className?: string;
};

export function StatusBadge({ status, dot = false, className }: StatusBadgeProps) {
  const value = status || "unknown";
  const style = STATUS_STYLES[value] ?? STATUS_STYLES.unknown;
  const showDot = dot && (value === "running" || value === "queued");
  return (
    <span
      data-slot="status-badge"
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium capitalize",
        style,
        className
      )}
    >
      {showDot && (
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 rounded-full bg-current",
            value === "running" && "motion-safe:animate-pulse"
          )}
        />
      )}
      {value.replaceAll("_", " ")}
    </span>
  );
}

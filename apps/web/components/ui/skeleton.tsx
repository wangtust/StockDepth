import * as React from "react";

import { cn } from "@/lib/utils";

/** Base shimmer block; respects reduced-motion via motion-safe. */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("motion-safe:animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  );
}

/** Paragraph-shaped skeleton lines. */
function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn("space-y-2", className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          className={cn("h-3.5", index === lines - 1 ? "w-2/3" : "w-full")}
        />
      ))}
    </div>
  );
}

/** Card-shaped skeleton for list/detail panels. */
function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-xl border border-border bg-card p-5 shadow-soft",
        className
      )}
    >
      <Skeleton className="h-4 w-1/3" />
      <SkeletonText className="mt-4" lines={3} />
    </div>
  );
}

/** Stat-card grid skeleton (KPI summary rows). */
function SkeletonStats({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-4", className)}
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="rounded-xl border border-border bg-card p-5 shadow-soft">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="mt-3 h-8 w-28" />
          <Skeleton className="mt-2 h-3 w-24" />
        </div>
      ))}
    </div>
  );
}

/** Table skeleton with a header row and n body rows inside a local scroll box. */
function SkeletonTable({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("overflow-x-auto rounded-lg border border-border", className)}
    >
      <div className="min-w-[640px] space-y-0 divide-y divide-border">
        <div className="flex gap-4 bg-muted/50 px-4 py-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-3 w-24" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, rowIndex) => (
          <div key={rowIndex} className="flex gap-4 px-4 py-3.5">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className={cn("h-3.5", index === 0 ? "w-32" : "w-20")} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Vertical list skeleton (queues, logs, activity feeds). */
function SkeletonList({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("space-y-2", className)}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="rounded-lg border border-border bg-card px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="mt-2 h-3 w-2/3" />
        </div>
      ))}
    </div>
  );
}

export { Skeleton, SkeletonText, SkeletonCard, SkeletonStats, SkeletonTable, SkeletonList };

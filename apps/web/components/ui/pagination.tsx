"use client";

import * as React from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type CursorPaginationProps = {
  /** Hidden until the previous page exists (cursor stack non-empty). */
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  /** Optional caption such as "Page 2" or "Page 2 / max 100". */
  label?: React.ReactNode;
  disabled?: boolean;
  className?: string;
};

/**
 * Cursor-based pagination for keyset lists (analysis jobs, admin jobs,
 * instrument search). Next/Previous only — backends expose opaque cursors.
 */
export function CursorPagination({
  canPrevious,
  canNext,
  onPrevious,
  onNext,
  label,
  disabled = false,
  className
}: CursorPaginationProps) {
  if (!canPrevious && !canNext && !label) return null;
  return (
    <nav
      aria-label="Pagination"
      data-slot="cursor-pagination"
      className={cn("flex flex-wrap items-center gap-3", className)}
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-lg"
        disabled={disabled || !canPrevious}
        onClick={onPrevious}
      >
        <ChevronLeftIcon className="size-4" aria-hidden="true" />
        Previous
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-lg"
        disabled={disabled || !canNext}
        onClick={onNext}
      >
        Next
        <ChevronRightIcon className="size-4" aria-hidden="true" />
      </Button>
      {label && <span className="text-sm text-muted-foreground tabular">{label}</span>}
    </nav>
  );
}

export type NumberedPaginationProps = {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
  className?: string;
};

/** Numbered pagination with a sliding window for offset-paged lists. */
export function NumberedPagination({
  page,
  pageCount,
  onPageChange,
  disabled = false,
  className
}: NumberedPaginationProps) {
  if (pageCount <= 1) return null;
  const windowSize = 5;
  const start = Math.max(1, Math.min(page - Math.floor(windowSize / 2), pageCount - windowSize + 1));
  const pages = Array.from({ length: Math.min(windowSize, pageCount) }, (_, index) => start + index);

  return (
    <nav
      aria-label="Pagination"
      data-slot="numbered-pagination"
      className={cn("flex flex-wrap items-center justify-center gap-1.5", className)}
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-lg"
        disabled={disabled || page <= 1}
        onClick={() => onPageChange(page - 1)}
        aria-label="Previous page"
      >
        <ChevronLeftIcon className="size-4" aria-hidden="true" />
      </Button>
      {pages.map((value) => (
        <Button
          key={value}
          type="button"
          size="sm"
          variant={value === page ? "default" : "outline"}
          className={cn("w-9 rounded-lg tabular", value === page && "pointer-events-none")}
          disabled={disabled}
          aria-current={value === page ? "page" : undefined}
          onClick={() => onPageChange(value)}
        >
          {value}
        </Button>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-lg"
        disabled={disabled || page >= pageCount}
        onClick={() => onPageChange(page + 1)}
        aria-label="Next page"
      >
        <ChevronRightIcon className="size-4" aria-hidden="true" />
      </Button>
    </nav>
  );
}

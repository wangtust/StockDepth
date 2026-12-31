"use client";

import * as React from "react";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export type DataTableColumn<T> = {
  id: string;
  header: React.ReactNode;
  /** Cell renderer; defaults to `String(row[accessor])` when provided. */
  cell?: (row: T, index: number) => React.ReactNode;
  accessor?: (row: T) => unknown;
  /** Raw comparable value for client-side sorting. */
  sortValue?: (row: T) => string | number | null;
  sortable?: boolean;
  align?: "left" | "right" | "center";
  className?: string;
  headerClassName?: string;
};

export type DataTableSort = { columnId: string; direction: "asc" | "desc" } | null;

export type DataTableProps<T> = {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  /** Accessible caption; rendered visually hidden by default. */
  caption?: React.ReactNode;
  /** Skeleton rows while the first load is in flight. */
  loading?: boolean;
  /** Empty-state node (EmptyState) shown when there are no rows. */
  empty?: React.ReactNode;
  /** Controlled sort. Omit for internal (client-side) sorting. */
  sort?: DataTableSort;
  onSortChange?: (sort: DataTableSort) => void;
  /** Minimum table width forcing local horizontal scroll on small screens. */
  minWidth?: number;
  dense?: boolean;
  className?: string;
};

const ALIGN_CLASS = {
  left: "text-left",
  right: "text-right",
  center: "text-center"
} as const;

function compareValues(left: string | number | null, right: string | number | null): number {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left).localeCompare(String(right), "en", { numeric: true });
}

/**
 * Semantic data table with sortable headers, four states (loading / empty /
 * error-free rows), and local horizontal scrolling inside its wrapper so
 * wide tables never break the page layout (CONTRACTS §5.3).
 *
 * Sorting is client-side when `sort`/`onSortChange` are omitted and columns
 * expose `sortValue`; pass controlled props for server-side sorting.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  empty,
  sort,
  onSortChange,
  minWidth,
  dense = false,
  className
}: DataTableProps<T>) {
  const controlled = sort !== undefined;
  const [internalSort, setInternalSort] = React.useState<DataTableSort>(null);
  const activeSort = controlled ? sort : internalSort;

  const sortedRows = React.useMemo(() => {
    if (!activeSort) return rows;
    const column = columns.find((item) => item.id === activeSort.columnId);
    if (!column?.sortValue) return rows;
    const factor = activeSort.direction === "asc" ? 1 : -1;
    // Stable: map with original index, break ties by insertion order.
    return rows
      .map((row, index) => ({ row, index }))
      .sort((left, right) => {
        const comparison = compareValues(
          column.sortValue!(left.row),
          column.sortValue!(right.row)
        );
        return comparison !== 0 ? comparison * factor : left.index - right.index;
      })
      .map((entry) => entry.row);
  }, [rows, activeSort, columns]);

  function handleSort(column: DataTableColumn<T>) {
    if (!column.sortable || !column.sortValue) return;
    const next: DataTableSort =
      activeSort?.columnId !== column.id
        ? { columnId: column.id, direction: "asc" }
        : activeSort.direction === "asc"
          ? { columnId: column.id, direction: "desc" }
          : null;
    if (controlled) onSortChange?.(next);
    else setInternalSort(next);
  }

  const cellPadding = dense ? "px-4 py-2.5" : "px-4 py-3";

  return (
    <div
      data-slot="data-table-scroll"
      className={cn("min-w-0 overflow-x-auto overscroll-x-contain scrollbar-slim", className)}
    >
      <table
        data-slot="data-table"
        className="w-full border-collapse text-sm"
        style={minWidth ? { minWidth } : undefined}
      >
        {caption && (
          <caption className="sr-only">
            {caption}
          </caption>
        )}
        <thead>
          <tr className="border-b border-border">
            {columns.map((column) => {
              const sortable = Boolean(column.sortable && column.sortValue);
              const isActive = activeSort?.columnId === column.id;
              const SortIcon = !sortable
                ? null
                : isActive
                  ? activeSort.direction === "asc"
                    ? ArrowUpIcon
                    : ArrowDownIcon
                  : ArrowUpDownIcon;
              return (
                <th
                  key={column.id}
                  scope="col"
                  aria-sort={
                    isActive
                      ? activeSort.direction === "asc"
                        ? "ascending"
                        : "descending"
                      : sortable
                        ? "none"
                        : undefined
                  }
                  className={cn(
                    "whitespace-nowrap px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground",
                    ALIGN_CLASS[column.align ?? "left"],
                    column.headerClassName
                  )}
                >
                  {sortable ? (
                    <button
                      type="button"
                      className={cn(
                        "inline-flex items-center gap-1 rounded-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
                        isActive && "text-foreground",
                        column.align === "right" && "flex-row-reverse"
                      )}
                      onClick={() => handleSort(column)}
                    >
                      {column.header}
                      {SortIcon && (
                        <SortIcon
                          className={cn("size-3.5", isActive ? "opacity-100" : "opacity-40")}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        {loading ? (
          <tbody aria-hidden="true">
            {Array.from({ length: 5 }, (_, rowIndex) => (
              <tr key={rowIndex} className="border-b border-border/60">
                {columns.map((column) => (
                  <td key={column.id} className={cellPadding}>
                    <Skeleton className={cn("h-3.5", column.align === "right" ? "ml-auto w-16" : "w-24")} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ) : rows.length === 0 ? (
          <tbody>
            <tr>
              <td colSpan={columns.length} className="px-4 py-2">
                {empty ?? (
                  <p className="py-8 text-center text-sm text-muted-foreground">No records.</p>
                )}
              </td>
            </tr>
          </tbody>
        ) : (
          <tbody className="divide-y divide-border/60">
            {sortedRows.map((row, index) => (
              <tr key={rowKey(row)} className="transition-colors hover:bg-muted/40">
                {columns.map((column) => (
                  <td
                    key={column.id}
                    className={cn(
                      "align-top text-foreground",
                      cellPadding,
                      ALIGN_CLASS[column.align ?? "left"],
                      column.className
                    )}
                  >
                    {column.cell
                      ? column.cell(row, index)
                      : column.accessor
                        ? (column.accessor(row) as React.ReactNode)
                        : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        )}
      </table>
    </div>
  );
}

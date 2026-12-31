import Link from "next/link";
import { Globe2, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/page-header";
import { RetryError } from "@/components/retry-error";
import { Select } from "@/components/ui/select";
import type { PublicJobRow } from "../types";

export type PublicJobsListProps = {
  jobs: PublicJobRow[];
  nextCursor?: string | null;
  /** Backend call failed (distinct from an empty result set). */
  failed: boolean;
  filters: { ticker?: string; date?: string; language?: string };
  /** Query string for the next page, already URL-encoded. */
  nextQuery: string;
};

/**
 * Public analyses list: shareable GET filters, anonymous authorship, and
 * cursor pagination. Server-rendered; no session involved.
 */
export function PublicJobsList({
  jobs,
  nextCursor,
  failed,
  filters,
  nextQuery
}: PublicJobsListProps) {
  const hasFilters = Boolean(filters.ticker || filters.date || filters.language);
  return (
    <main className="min-h-[calc(100dvh-65px)] bg-background px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <PageHeader
          title="Public analyses"
          description="Completed research shared by the community. Authors are anonymous. Analysis is not investment advice."
        />

        <form
          className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-soft"
          action="/public/jobs"
        >
          <div className="relative min-w-[160px] flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <label className="sr-only" htmlFor="public-ticker">
              Ticker
            </label>
            <Input
              id="public-ticker"
              name="ticker"
              placeholder="Ticker"
              defaultValue={filters.ticker}
              maxLength={40}
              className="h-10 rounded-lg pl-9 uppercase"
            />
          </div>
          <div className="min-w-[150px]">
            <label className="sr-only" htmlFor="public-date">
              Analysis date
            </label>
            <Input
              id="public-date"
              name="date"
              type="date"
              defaultValue={filters.date}
              className="h-10 rounded-lg"
            />
          </div>
          <div className="w-[170px]">
            <label className="sr-only" htmlFor="public-language">
              Language
            </label>
            <Select
              id="public-language"
              name="language"
              defaultValue={filters.language || ""}
              className="h-10"
            >
              <option value="">All languages</option>
              <option>English</option>
              <option>Chinese</option>
            </Select>
          </div>
          <Button type="submit" variant="brand" className="h-10 rounded-lg">
            Filter
          </Button>
          {hasFilters && (
            <Link
              href="/public/jobs"
              className="h-10 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              Clear
            </Link>
          )}
        </form>

        {failed ? (
          <RetryError message="Public analyses could not be loaded." />
        ) : (
          <div className="space-y-3">
            {jobs.map((job) => (
              <Link
                key={job.publicId}
                href={`/public/jobs/${job.publicId}`}
                className="group block rounded-xl border border-border bg-card p-5 shadow-soft transition-all hover:-translate-y-0.5 hover:border-success/40 hover:shadow-raised focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success">
                      <Globe2 className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-semibold tracking-tight text-foreground">
                        {job.ticker}
                      </h2>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground tabular">
                        <span>{job.tradeDate}</span>
                        <span
                          className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium"
                        >
                          {job.language}
                        </span>
                        <span
                          className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium"
                        >
                          Depth {job.depth}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right text-sm text-muted-foreground">
                    <p>Anonymous</p>
                    <p className="mt-0.5 text-xs tabular">
                      Published{" "}
                      {job.publishedAt
                        ? String(job.publishedAt).slice(0, 10)
                        : ""}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
            {!jobs.length && (
              <EmptyState
                icon={Globe2}
                title="No public analyses found"
                description="No completed reports match these filters yet. Completed analyses can be published from the analysis queue."
              />
            )}
          </div>
        )}

        {nextCursor && !failed && (
          <div className="flex justify-center">
            <Button asChild variant="outline" className="rounded-lg">
              <Link href={`/public/jobs?${nextQuery}`}>Next page →</Link>
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}

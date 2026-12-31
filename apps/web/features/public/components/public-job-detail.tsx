import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import type { PublicJobDetail } from "../types";

export type PublicJobDetailProps = {
  job: PublicJobDetail["job"];
  reports: PublicJobDetail["reports"];
};

/**
 * Public analysis detail: anonymous shared research. Search engines are
 * blocked upstream (metadata robots noindex); sections get stable anchors
 * plus a contents nav for long reports.
 */
export function PublicJobDetailView({ job, reports }: PublicJobDetailProps) {
  return (
    <main className="min-h-[calc(100dvh-65px)] bg-background px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <Link
          href="/public/jobs"
          className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Public analyses
        </Link>

        <header className="rounded-xl border border-border bg-card p-6 shadow-soft sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-3xl font-bold tracking-tight text-foreground">
                {job.ticker} analysis
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-muted-foreground tabular">
                <span>{job.tradeDate}</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                  {job.language}
                </span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                  Depth {job.depth}
                </span>
                <span>· Anonymous</span>
              </p>
            </div>
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success"
            >
              <FileText className="size-5" />
            </span>
          </div>
          <p className="mt-4 rounded-lg bg-muted/50 px-3.5 py-2.5 text-sm text-muted-foreground">
            Shared research, not investment advice.
          </p>
        </header>

        {reports.length > 1 && (
          <nav
            aria-label="Report sections"
            className="rounded-xl border border-border bg-card p-4 shadow-soft"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Contents
            </p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {reports.map((report) => (
                <li key={report.reportKey}>
                  <a
                    href={`#report-${report.reportKey}`}
                    className="inline-flex rounded-full border border-border bg-muted/40 px-3 py-1 text-sm font-medium text-foreground transition-colors hover:border-success/40 hover:bg-success-soft focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {report.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {reports.map((report) => (
          <section
            key={report.reportKey}
            id={`report-${report.reportKey}`}
            className="scroll-mt-24 rounded-xl border border-border bg-card p-6 shadow-soft sm:p-8"
          >
            <h2 className="mb-5 border-b border-border pb-4 text-2xl font-semibold tracking-tight text-foreground">
              {report.title}
            </h2>
            <MarkdownRenderer content={report.content} />
          </section>
        ))}

        {!reports.length && (
          <EmptyState
            icon={FileText}
            title="No final reports available"
            description="This analysis was withdrawn or never produced final report content."
          />
        )}
      </div>
    </main>
  );
}

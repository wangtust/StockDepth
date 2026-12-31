"use client";

/**
 * Dashboard overview: real KPIs (credit balance, queue health), recent
 * analyses, quick entries, invite code, and recently deleted jobs.
 * Replaces the previous thin account card page. `/api/user` and
 * `/api/account` reuse the SSR fallback keys injected by the root layout's
 * DataCache; the queue list accepts an SSR initial payload.
 */

import Link from "next/link";
import useSWR from "swr";
import {
  BarChart3,
  BriefcaseBusiness,
  CandlestickChart,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Coins,
  Globe,
  LoaderCircle,
  WalletCards
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { ErrorPresentation } from "@/components/error-presentation";
import { PageHeader } from "@/components/page-header";
import { RecentlyDeletedJobs } from "@/components/recently-deleted-jobs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SkeletonList } from "@/components/ui/skeleton";
import { StatCard, StatCardGrid } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/empty-state";
import { safeJson } from "@/lib/http/safe-json";
import { useJobsList } from "@/features/analysis/hooks";
import type { JobsPayload } from "@/features/analysis/types";
import { formatAnalysisDate } from "@/features/analysis/format";
import { getDepthLabel } from "@core/analysis/pricing";
import { InviteCodeCard } from "./invite-code-card";

const fetcher = (url: string) => fetch(url).then(safeJson);

type AccountPayload = {
  analysisCredits?: number | null;
};

const QUICK_ACTIONS: Array<{
  href: string;
  icon: LucideIcon;
  label: string;
  description: string;
}> = [
  {
    href: "/dashboard/analysis",
    icon: BarChart3,
    label: "Start analysis",
    description: "Queue a multi-agent research run"
  },
  {
    href: "/dashboard/stocks",
    icon: CandlestickChart,
    label: "Browse markets",
    description: "Quotes, daily prices, decision history"
  },
  {
    href: "/dashboard/portfolio",
    icon: BriefcaseBusiness,
    label: "Paper portfolio",
    description: "Watchlist, trades, and AI decisions"
  },
  {
    href: "/public/jobs",
    icon: Globe,
    label: "Public analyses",
    description: "Community research, anonymous authors"
  },
  {
    href: "/pricing",
    icon: Coins,
    label: "Buy credits",
    description: "One-time packs, no subscription"
  }
];

export function DashboardOverview({
  initialJobs
}: {
  initialJobs: JobsPayload | null;
}) {
  const {
    data: account,
    error: accountError,
    mutate: refreshAccount
  } = useSWR<AccountPayload>("/api/account", fetcher);
  const {
    data: jobsPayload,
    error: jobsError,
    isLoading: jobsLoading,
    mutate: refreshJobs
  } = useJobsList({ fallbackData: initialJobs ?? undefined });

  const jobs = jobsPayload?.jobs ?? [];
  const activeCount = jobs.filter(
    (job) => job.status === "queued" || job.status === "running"
  ).length;
  const failedCount = jobs.filter((job) => job.status === "failed").length;
  const completedCount = jobs.filter((job) => job.status === "complete").length;
  const recentJobs = jobs.slice(0, 5);

  return (
    <section className="min-w-0 flex-1 bg-background p-4 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <PageHeader
          eyebrow="Workspace"
          title="Dashboard"
          description="Credit balance, queue health, and shortcuts to your research tools."
        />

        {accountError && (
          <ErrorPresentation
            error={accountError}
            context="request"
            onRetry={() => void refreshAccount()}
          />
        )}

        <StatCardGrid>
          <StatCard
            label="Credit balance"
            value={account?.analysisCredits ?? "—"}
            detail="Consumed when analysis runs start"
            icon={WalletCards}
            tone="success"
            loading={!account && !accountError}
          />
          <StatCard
            label="Active analyses"
            value={activeCount}
            detail="Queued and running right now"
            icon={LoaderCircle}
            tone="info"
            loading={jobsLoading && !jobsPayload}
          />
          <StatCard
            label="Failed jobs"
            value={failedCount}
            detail="In your recent queue page"
            icon={CircleAlert}
            tone={failedCount > 0 ? "warning" : "default"}
            loading={jobsLoading && !jobsPayload}
          />
          <StatCard
            label="Completed jobs"
            value={completedCount}
            detail="In your recent queue page"
            icon={CheckCircle2}
            tone={completedCount > 0 ? "success" : "default"}
            loading={jobsLoading && !jobsPayload}
          />
        </StatCardGrid>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Card className="py-5">
            <CardHeader className="px-5">
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="text-base">Recent analyses</CardTitle>
                <Link
                  href="/dashboard/analysis"
                  className="rounded-md text-sm font-medium text-success hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  View queue
                </Link>
              </div>
            </CardHeader>
            <CardContent className="px-5">
              {jobsError ? (
                <ErrorPresentation
                  error={jobsError}
                  context="request"
                  onRetry={() => void refreshJobs()}
                />
              ) : jobsLoading && !jobsPayload ? (
                <SkeletonList rows={4} />
              ) : recentJobs.length === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title="No analyses yet"
                  description="Queue your first multi-agent run: pick a ticker, date, and models, and the report will appear here when it completes."
                >
                  <Button asChild variant="brand" className="rounded-lg">
                    <Link href="/dashboard/analysis">Start your first analysis</Link>
                  </Button>
                </EmptyState>
              ) : (
                <ul className="divide-y divide-border/60">
                  {recentJobs.map((job) => (
                    <li key={job.id}>
                      <Link
                        href="/dashboard/analysis"
                        className="group flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-foreground">
                              {job.ticker}
                            </span>
                            <StatusBadge status={job.status} dot />
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground tabular">
                            {formatAnalysisDate(new Date(job.createdAt))} ·{" "}
                            {getDepthLabel(job.depth)} · {job.reportCount || 0} reports
                          </span>
                        </span>
                        <ChevronRight
                          className="size-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-foreground"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card className="py-5">
              <CardHeader className="px-5">
                <CardTitle className="text-base">Quick entries</CardTitle>
              </CardHeader>
              <CardContent className="px-3">
                <ul className="space-y-0.5">
                  {QUICK_ACTIONS.map((action) => (
                    <li key={action.href}>
                      <Link
                        href={action.href}
                        className="group flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors group-hover:bg-success-soft group-hover:text-success">
                          <action.icon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-foreground">
                            {action.label}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {action.description}
                          </span>
                        </span>
                        <ChevronRight
                          className="size-4 shrink-0 text-muted-foreground/60"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <InviteCodeCard />
          </div>
        </div>

        <RecentlyDeletedJobs />
      </div>
    </section>
  );
}

import { ErrorPresentation } from '@/components/error-presentation';
import { PageHeader } from '@/components/page-header';
import { CircleAlert, Coins, ListChecks, LoaderCircle, Users, WalletCards } from 'lucide-react';
import { StatCard, StatCardGrid } from '@/components/ui/stat-card';
import { requirePlatformAdmin } from '@/lib/auth/admin';
import { backendJson } from '@/lib/backend/server-api';
import { formatAdminDateTime } from '@/app/admin/_components/admin-ui';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export const dynamic = 'force-dynamic';

export default async function AdminOverviewPage() {
  await requirePlatformAdmin();

  const data = await backendJson<{
    userCount: number;
    activeUserCount: Array<{ count: number }>;
    jobStatusRows: Array<{ status: string; count: number }>;
    creditRows: Array<{ totalCredits: number }>;
    recentFailures: Array<{ id: number; ticker: string; status: string; errorMessage: string | null; completedAt: string | null; userEmail: string | null }>;
    recentAuditLogs: Array<{ id: number; action: string; targetType: string; targetId: number | null; createdAt: string; adminEmail: string | null }>;
  }>('/api/admin/overview');
  const { userCount = 0, activeUserCount = [], jobStatusRows = [], creditRows = [], recentFailures = [], recentAuditLogs = [] } = data || {};

  const jobCounts = Object.fromEntries(
    jobStatusRows.map((row) => [row.status, row.count])
  );

  // Accounts metric falls back to userCount until the backend adds the
  // additive accountCount field (supervisor ruling, W2 Phase 3).
  const accountsCount =
    (data as { accountCount?: number } | null)?.accountCount ?? userCount;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Platform activity, queue health, and recent admin changes."
      />

      <StatCardGrid>
        <StatCard label="Users" value={userCount} detail={`${activeUserCount[0]?.count ?? 0} active`} icon={Users} tone="info" />
        <StatCard label="Accounts" value={accountsCount} detail="personal wallets" icon={WalletCards} />
        <StatCard label="Queued" value={jobCounts.queued ?? 0} detail="waiting jobs" icon={ListChecks} tone="warning" />
        <StatCard label="Running" value={jobCounts.running ?? 0} detail="active jobs" icon={LoaderCircle} tone="info" />
        <StatCard label="Failed" value={jobCounts.failed ?? 0} detail="needs attention" icon={CircleAlert} tone={(jobCounts.failed ?? 0) > 0 ? 'destructive' : 'default'} />
        <StatCard label="Credits" value={creditRows[0]?.totalCredits ?? 0} detail="available total" icon={Coins} tone="success" />
      </StatCardGrid>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="py-5">
          <CardHeader className="px-6">
            <CardTitle className="text-base">Recent Failures</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 px-6">
            {recentFailures.length ? (
              recentFailures.map((job) => (
                <div key={job.id} className="rounded-lg border border-border bg-muted/40 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-medium text-foreground tabular">
                      #{job.id} {job.ticker}
                    </div>
                    <div className="text-xs text-muted-foreground tabular">
                      {formatAdminDateTime(job.completedAt)}
                    </div>
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {job.userEmail || 'Unknown user'}
                  </div>
                  <div className="mt-2">
                    <ErrorPresentation error={job.errorMessage} jobId={job.id} compact />
                  </div>
                </div>
              ))
            ) : (
              <p className="rounded-lg border border-dashed border-border bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">No failed jobs.</p>
            )}
          </CardContent>
        </Card>

        <Card className="py-5">
          <CardHeader className="px-6">
            <CardTitle className="text-base">Audit Log</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 px-6">
            {recentAuditLogs.length ? (
              recentAuditLogs.map((log) => (
                <div key={log.id} className="rounded-lg border border-border p-3.5 transition-colors hover:border-border/70">
                  <div className="font-medium text-foreground">{log.action}</div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {log.adminEmail} · {log.targetType}
                    {log.targetId ? ` #${log.targetId}` : ''}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground tabular">
                    {formatAdminDateTime(log.createdAt)}
                  </div>
                </div>
              ))
            ) : (
              <p className="rounded-lg border border-dashed border-border bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">No admin actions yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

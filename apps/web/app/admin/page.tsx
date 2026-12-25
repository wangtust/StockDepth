import { ErrorPresentation } from '@/components/error-presentation';
import { desc, eq, sql } from 'drizzle-orm';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/page-header';
import {
  CircleAlert,
  Coins,
  ListChecks,
  LoaderCircle,
  Users,
  WalletCards
} from 'lucide-react';
import { requirePlatformAdmin } from '@/lib/auth/admin';
import { db } from '@core/db/drizzle';
import {
  adminAuditLogs,
  analysisJobs,
  billingAccounts,
  users
} from '@core/db/schema';
import { formatAdminDateTime } from '@/app/admin/_components/admin-ui';

export const dynamic = 'force-dynamic';

async function scalarCount(table: any) {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(table);
  return row?.count ?? 0;
}

export default async function AdminOverviewPage() {
  await requirePlatformAdmin();

  const [
    userCount,
    activeUserCount,
    jobStatusRows,
    creditRows,
    recentFailures,
    recentAuditLogs
  ] = await Promise.all([
    scalarCount(users),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.status, 'active')),
    db
      .select({
        status: analysisJobs.status,
        count: sql<number>`count(*)::int`
      })
      .from(analysisJobs)
      .groupBy(analysisJobs.status)
      .orderBy(analysisJobs.status),
    db
      .select({
        totalCredits: sql<number>`coalesce(sum(${billingAccounts.analysisCredits}), 0)::int`
      })
      .from(billingAccounts),
    db
      .select({
        id: analysisJobs.id,
        ticker: analysisJobs.ticker,
        status: analysisJobs.status,
        errorMessage: analysisJobs.errorMessage,
        completedAt: analysisJobs.completedAt,
        userEmail: users.email
      })
      .from(analysisJobs)
      .leftJoin(users, eq(analysisJobs.userId, users.id))
      .where(eq(analysisJobs.status, 'failed'))
      .orderBy(desc(analysisJobs.completedAt))
      .limit(5),
    db
      .select({
        id: adminAuditLogs.id,
        action: adminAuditLogs.action,
        targetType: adminAuditLogs.targetType,
        targetId: adminAuditLogs.targetId,
        createdAt: adminAuditLogs.createdAt,
        adminEmail: users.email
      })
      .from(adminAuditLogs)
      .leftJoin(users, eq(adminAuditLogs.adminUserId, users.id))
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(8)
  ]);

  const jobCounts = Object.fromEntries(
    jobStatusRows.map((row) => [row.status, row.count])
  );

  const summaryCards = [
    { label: 'Users', value: userCount, detail: `${activeUserCount[0]?.count ?? 0} active`, icon: Users, tone: 'bg-sky-50 text-sky-600' },
    { label: 'Accounts', value: userCount, detail: 'personal wallets', icon: WalletCards, tone: 'bg-violet-50 text-violet-600' },
    { label: 'Queued', value: jobCounts.queued ?? 0, detail: 'waiting jobs', icon: ListChecks, tone: 'bg-amber-50 text-amber-600' },
    { label: 'Running', value: jobCounts.running ?? 0, detail: 'active jobs', icon: LoaderCircle, tone: 'bg-blue-50 text-blue-600' },
    { label: 'Failed', value: jobCounts.failed ?? 0, detail: 'needs attention', icon: CircleAlert, tone: 'bg-red-50 text-red-600' },
    { label: 'Credits', value: creditRows[0]?.totalCredits ?? 0, detail: 'available total', icon: Coins, tone: 'bg-emerald-50 text-emerald-600' }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Platform activity, queue health, and recent admin changes."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {summaryCards.map((item) => (
          <Card key={item.label} className="py-5">
            <CardContent className="px-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-500">
                    {item.label}
                  </p>
                  <div className="mt-1.5 text-3xl font-bold tracking-tight text-slate-950 tabular">{item.value}</div>
                  <p className="mt-1 text-sm text-slate-500">{item.detail}</p>
                </div>
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${item.tone}`}>
                  <item.icon className="size-5" />
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Failures</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentFailures.length ? (
              recentFailures.map((job) => (
                <div key={job.id} className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-medium text-slate-950 tabular">
                      #{job.id} {job.ticker}
                    </div>
                    <div className="text-xs text-slate-500 tabular">
                      {formatAdminDateTime(job.completedAt)}
                    </div>
                  </div>
                  <div className="mt-1 text-sm text-slate-600">
                    {job.userEmail || 'Unknown user'}
                  </div>
                  <div className="mt-2">
                    <ErrorPresentation error={job.errorMessage} jobId={job.id} compact />
                  </div>
                </div>
              ))
            ) : (
              <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center text-sm text-slate-500">No failed jobs.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Audit Log</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {recentAuditLogs.length ? (
              recentAuditLogs.map((log) => (
                <div key={log.id} className="rounded-lg border border-slate-200 p-3.5 transition-colors hover:border-slate-300">
                  <div className="font-medium text-slate-950">{log.action}</div>
                  <div className="mt-1 text-sm text-slate-600">
                    {log.adminEmail} · {log.targetType}
                    {log.targetId ? ` #${log.targetId}` : ''}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular">
                    {formatAdminDateTime(log.createdAt)}
                  </div>
                </div>
              ))
            ) : (
              <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center text-sm text-slate-500">No admin actions yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

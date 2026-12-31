import { readFile } from 'fs/promises';
import net from 'net';
import os from 'os';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/page-header';
import { StatCard, StatCardGrid } from '@/components/ui/stat-card';
import { StatusBadge } from '@/app/admin/_components/admin-ui';
import { requirePlatformAdmin } from '@/lib/auth/admin';
import { backendJson } from '@/lib/backend/server-api';
import { updateAnalysisConcurrencySettings } from '@/app/admin/actions';
import {
  formatAdminDate,
  formatAdminDateTime,
  formatElapsed
} from '@/app/admin/_components/admin-ui';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type PageProps = {
  searchParams: Promise<{ saved?: string }>;
};

type MemInfo = Record<string, number>;

async function readMemInfo(): Promise<MemInfo | null> {
  try {
    const content = await readFile('/proc/meminfo', 'utf8');
    return Object.fromEntries(
      content.split('\n').flatMap((line) => {
        const match = /^([^:]+):\s+(\d+)/.exec(line);
        return match ? [[match[1], Number(match[2])]] : [];
      })
    );
  } catch {
    return null;
  }
}

function formatBytesFromKb(value?: number) {
  if (!value) {
    return '0 B';
  }

  const bytes = value * 1024;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${size.toFixed(size >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

function formatDuration(totalSeconds: number) {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (days > 0) {
    return `${days}d ${hours}h`;
  }

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m`;
}

function envValue(name: string, fallback = 'not set') {
  return process.env[name] || fallback;
}

function positiveIntegerEnvValue(name: string, fallback: number) {
  const value = Number(process.env[name] || fallback);
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : fallback;
}

async function updateAnalysisConcurrencyAction(formData: FormData) {
  'use server';

  await updateAnalysisConcurrencySettings(formData);
  redirect('/admin/system?saved=1');
}

async function tcpStatus(host: string, port: number) {
  return new Promise<'healthy' | 'offline'>((resolve) => {
    const socket = net.createConnection({ host, port, timeout: 1200 });
    socket.once('connect', () => {
      socket.destroy();
      resolve('healthy');
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve('offline');
    });
    socket.once('error', () => resolve('offline'));
  });
}

export default async function AdminSystemPage({ searchParams }: PageProps) {
  await requirePlatformAdmin();
  const { saved } = await searchParams;
  const apiUrl = new URL(envValue('STOCKDEPTH_API_URL', 'http://127.0.0.1:8008'));
  const apiPort = Number(apiUrl.port || (apiUrl.protocol === 'https:' ? 443 : 80));
  const webPort = positiveIntegerEnvValue('PORT', 3000);

  const memInfo = await readMemInfo();
  const systemData = await backendJson<{
    jobStatusRows: Array<{ status: string; count: number }>;
    recentRunningJobs: Array<{ id: number; ticker: string; status: string; externalStatus: string | null; externalPid: number | null; startedAt: string | null; updatedAt: string }>;
    serviceStatuses: Array<'healthy' | 'offline'>;
    concurrencySettings: { systemConcurrency: number; userConcurrency: number; updatedAt: string | null };
  }>('/api/admin/system');
  const jobStatusRows = systemData?.jobStatusRows ?? [];
  const recentRunningJobs = systemData?.recentRunningJobs ?? [];
  const serviceStatuses = systemData?.serviceStatuses ?? ['offline', 'offline', 'offline', 'offline'];
  const concurrencySettings = systemData?.concurrencySettings ?? { systemConcurrency: 4, userConcurrency: 2, updatedAt: null };

  const loadAverage = os.loadavg();
  const memoryTotal = memInfo?.MemTotal;
  const memoryAvailable = memInfo?.MemAvailable;
  const memoryUsed =
    memoryTotal && memoryAvailable ? memoryTotal - memoryAvailable : undefined;
  const swapTotal = memInfo?.SwapTotal;
  const swapFree = memInfo?.SwapFree;
  const swapUsed = swapTotal && swapFree ? swapTotal - swapFree : undefined;
  const jobCounts = Object.fromEntries(
    jobStatusRows.map((row) => [row.status, row.count])
  );

  const resourceCards = [
    {
      label: 'App Uptime',
      value: formatDuration(Math.floor(process.uptime())),
      detail: `Node ${process.version}`
    },
    {
      label: 'CPU',
      value: `${os.cpus().length} cores`,
      detail: `load ${loadAverage.map((value) => value.toFixed(2)).join(' / ')}`
    },
    {
      label: 'Memory',
      value: memoryTotal ? formatBytesFromKb(memoryUsed) : 'Unavailable',
      detail: memoryTotal
        ? `${formatBytesFromKb(memoryAvailable)} available of ${formatBytesFromKb(memoryTotal)}`
        : 'Linux /proc/meminfo not readable'
    },
    {
      label: 'Swap',
      value: swapTotal ? formatBytesFromKb(swapUsed) : 'Unavailable',
      detail: swapTotal
        ? `${formatBytesFromKb(swapFree)} free of ${formatBytesFromKb(swapTotal)}`
        : 'No swap metrics available'
    }
  ];

  const workerConfig = [
    ['Configured global concurrency', String(concurrencySettings.systemConcurrency)],
    ['Per-user concurrency', String(concurrencySettings.userConcurrency)],
    ['Poll interval', `${envValue('ANALYSIS_WORKER_POLL_MS', '5000')} ms`],
    ['Soft timeout', `${envValue('ANALYSIS_WORKER_RUN_TIMEOUT_MS', '2700000')} ms`],
    ['Stall timeout', `${envValue('ANALYSIS_WORKER_STALL_TIMEOUT_MS', '1200000')} ms`],
    ['Hard timeout', `${envValue('ANALYSIS_WORKER_HARD_TIMEOUT_MS', '10800000')} ms`],
    ['Mock mode', envValue('ANALYSIS_WORKER_MOCK', 'false')],
    ['Analysis API', envValue('STOCKDEPTH_API_URL', 'http://127.0.0.1:8008')]
  ];

  const queueCards = [
    { label: 'Queued', value: jobCounts.queued ?? 0 },
    { label: 'Running', value: jobCounts.running ?? 0 },
    { label: 'Complete', value: jobCounts.complete ?? 0 },
    { label: 'Failed', value: jobCounts.failed ?? 0 }
  ];
  const serviceCards = [
    {
      label: 'StockDepth Web',
      status: serviceStatuses[0],
      detail: `Listening on port ${webPort}`
    },
    {
      label: 'Analysis Worker',
      status: serviceStatuses[1],
      detail: 'Managed worker process'
    },
    {
      label: 'Analysis API',
      status: serviceStatuses[2],
      detail: `Connection to ${apiUrl.hostname}:${apiPort}`
    },
    {
      label: 'Paper Trading Worker',
      status: serviceStatuses[3],
      detail: 'Managed worker process'
    }
  ];

  const runningJobColumns: DataTableColumn<
    (typeof recentRunningJobs)[number]
  >[] = [
    {
      id: 'job',
      header: 'Job',
      sortable: true,
      sortValue: (row) => row.id,
      cell: (row) => (
        <div>
          <div className="font-medium text-foreground tabular">
            #{row.id} {row.ticker}
          </div>
          <div className="mt-1"><StatusBadge status={row.status} /></div>
        </div>
      )
    },
    {
      id: 'external',
      header: 'External',
      cell: (row) => (
        <div>
          <div>{row.externalStatus || 'no external status'}</div>
          <div className="text-xs text-muted-foreground tabular">
            {row.externalPid ? `pid ${row.externalPid}` : 'no pid'}
          </div>
        </div>
      )
    },
    {
      id: 'started',
      header: 'Started',
      cell: (row) => (
        <span className="text-muted-foreground tabular">{formatAdminDate(row.startedAt)}</span>
      )
    },
    {
      id: 'updated',
      header: 'Updated',
      cell: (row) => (
        <div className="text-muted-foreground tabular">
          <div>{formatAdminDate(row.updatedAt)}</div>
          <div className="text-xs">{formatElapsed(row.startedAt || row.updatedAt)}</div>
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="System"
        description="Runtime resources, worker configuration, and current queue pressure."
      />

      {saved === '1' && (
        <div role="status" className="rounded-xl border border-success/30 bg-success-soft px-4 py-3 text-sm font-medium text-success-soft-foreground">
          Concurrency settings saved successfully.
        </div>
      )}

      <Card className="py-5">
        <CardHeader className="px-6">
          <CardTitle className="text-base">Concurrency Limits</CardTitle>
        </CardHeader>
        <CardContent className="px-6">
          <form action={updateAnalysisConcurrencyAction} className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="systemConcurrency"
                  className="block text-xs font-medium uppercase tracking-wide text-muted-foreground"
                >
                  System max concurrent analyses
                </label>
                <Input
                  id="systemConcurrency"
                  name="systemConcurrency"
                  type="number"
                  min={1}
                  max={1000}
                  step={1}
                  defaultValue={concurrencySettings.systemConcurrency}
                  className="mt-2"
                  required
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  Stored in the database and applied automatically to newly scheduled jobs.
                </p>
              </div>

              <div>
                <label
                  htmlFor="userConcurrency"
                  className="block text-xs font-medium uppercase tracking-wide text-muted-foreground"
                >
                  Per-user concurrent analyses
                </label>
                <Input
                  id="userConcurrency"
                  name="userConcurrency"
                  type="number"
                  min={1}
                  max={1000}
                  step={1}
                  defaultValue={concurrencySettings.userConcurrency}
                  className="mt-2"
                  required
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  Limits how many jobs one user can have running at the same time.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-muted-foreground">
                Last updated {formatAdminDateTime(concurrencySettings.updatedAt)}
              </div>
              <Button type="submit">Save Limits</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <StatCardGrid>
        {resourceCards.map((item) => (
          <StatCard key={item.label} label={item.label} value={item.value} detail={item.detail} />
        ))}
      </StatCardGrid>

      <Card className="py-5">
        <CardHeader className="px-6">
          <CardTitle className="text-base">Service Health</CardTitle>
        </CardHeader>
        <CardContent className="px-6">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {serviceCards.map((service) => (
              <div
                key={service.label}
                className="rounded-lg border border-border bg-muted/40 p-4 transition-colors hover:border-border/70"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="font-medium text-foreground">{service.label}</div>
                  <StatusBadge status={service.status} />
                </div>
                <div className="mt-2 text-xs text-muted-foreground">{service.detail}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card className="py-5">
          <CardHeader className="px-6">
            <CardTitle className="text-base">Worker Configuration</CardTitle>
          </CardHeader>
          <CardContent className="px-6">
            <div className="divide-y divide-border">
              {workerConfig.map(([label, value]) => (
                <div
                  key={label}
                  className="grid gap-2 py-3 text-sm sm:grid-cols-[220px_1fr]"
                >
                  <div className="font-medium text-muted-foreground">{label}</div>
                  <div className="break-all text-foreground tabular">{value}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="py-5">
          <CardHeader className="px-6">
            <CardTitle className="text-base">Queue Snapshot</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 px-6">
            {queueCards.map((item) => (
              <StatCard key={item.label} label={item.label} value={item.value} />
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="py-5">
        <CardHeader className="px-6">
          <CardTitle className="text-base">Running Jobs</CardTitle>
        </CardHeader>
        <CardContent className="px-6">
          {recentRunningJobs.length ? (
            <DataTable
              columns={runningJobColumns}
              rows={recentRunningJobs}
              rowKey={(row) => row.id}
              caption="Currently running analysis jobs"
              minWidth={760}
              dense
            />
          ) : (
            <p className="rounded-lg border border-dashed border-border bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">No running jobs.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

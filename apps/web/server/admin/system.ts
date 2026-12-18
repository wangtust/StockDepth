import 'server-only';
import { readFile } from 'fs/promises';
import net from 'net';
import { desc, eq, sql } from 'drizzle-orm';
import { getAnalysisConcurrencySettings } from '@stockdepth/core/analysis/runtime/concurrency-settings';
import { db } from '@stockdepth/core/db/drizzle';
import { analysisJobs } from '@stockdepth/core/db/schema';
import { managedWorkerStatus } from '@/lib/service-health';

function envValue(name: string, fallback = 'not set') {
  return process.env[name] || fallback;
}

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

function positiveIntegerEnvValue(name: string, fallback: number) {
  const value = Number(process.env[name] || fallback);
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : fallback;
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

export async function getAdminSystem() {
  const apiUrl = new URL(envValue('STOCKDEPTH_API_URL', 'http://127.0.0.1:8008'));
  const apiPort = Number(apiUrl.port || (apiUrl.protocol === 'https:' ? 443 : 80));
  const webPort = positiveIntegerEnvValue('PORT', 3000);

  const [memInfo, jobStatusRows, recentRunningJobs, serviceStatuses, concurrencySettings] =
    await Promise.all([
    readMemInfo(),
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
        id: analysisJobs.id,
        ticker: analysisJobs.ticker,
        status: analysisJobs.status,
        externalStatus: analysisJobs.externalStatus,
        externalPid: analysisJobs.externalPid,
        startedAt: analysisJobs.startedAt,
        updatedAt: analysisJobs.updatedAt
      })
      .from(analysisJobs)
      .where(eq(analysisJobs.status, 'running'))
      .orderBy(desc(analysisJobs.updatedAt))
      .limit(10)
    ,
    Promise.all([
      tcpStatus('127.0.0.1', webPort),
      managedWorkerStatus('analysis'),
      tcpStatus(apiUrl.hostname, apiPort),
      managedWorkerStatus('paper')
    ]),
    getAnalysisConcurrencySettings()
  ]);

  return { memInfo, jobStatusRows, recentRunningJobs, serviceStatuses, concurrencySettings, webPort, apiUrl, apiPort };
}

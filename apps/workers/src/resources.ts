import { readFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import { execFile } from 'node:child_process';

type Runner = { pid: number; start: string; rssKb?: number };

const IS_LINUX = process.platform === 'linux';

function psScan(): Promise<Runner[]> {
  // macOS/BSD fallback: discover analysis runners through `ps`.
  return new Promise((resolve) => {
    execFile('ps', ['-eo', 'pid=,rss=,args='], { maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => {
      if (error) return resolve([]);
      const found: Runner[] = [];
      for (const line of stdout.split('\n')) {
        if (!line.includes('analysis_runner.py')) continue;
        const match = line.trim().match(/^(\d+)\s+(\d+)\s+/);
        if (!match) continue;
        found.push({ pid: Number(match[1]), start: '', rssKb: Number(match[2]) });
      }
      resolve(found);
    });
  });
}

// Full discovery is bounded independently of job completions and metric logs.
export class ResourceMonitor {
  private discoveredAt = -Infinity;
  private runners: Runner[] = [];
  scans = 0;
  constructor(private intervalMs = 30000) {}
  async track(pid: number) {
    if (!IS_LINUX) return; // ps-based discovery covers non-Linux hosts.
    try {
      const args = (await readFile(`/proc/${pid}/cmdline`, 'utf8')).split('\0');
      if (!args.some(arg => arg.endsWith('/analysis_runner.py'))) return;
      const stat = await readFile(`/proc/${pid}/stat`, 'utf8');
      const start = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
      this.runners = this.runners.filter(runner => runner.pid !== pid);
      this.runners.push({ pid, start });
    } catch { /* Runner exited before the sample. */ }
  }
  async snapshot() {
    let availableMb: number | undefined;
    if (IS_LINUX) {
      try {
        const memory = await readFile('/proc/meminfo', 'utf8');
        availableMb = Math.round(Number(memory.match(/MemAvailable:\s+(\d+)/)?.[1] || 0) / 1024);
      } catch { availableMb = undefined; }
    }
    if (availableMb === undefined) {
      // Portable fallback for hosts without /proc (macOS dev machines).
      // os.freemem() undercounts macOS "available" memory, so approximate
      // Activity Monitor's figure from vm_stat (free + inactive + purgeable).
      try {
        const stat = await new Promise<string>((resolve, reject) => {
          execFile('vm_stat', (error, stdout) => error ? reject(error) : resolve(stdout));
        });
        const pageSize = Number(stat.match(/page size of (\d+) bytes/)?.[1] || 16384);
        const page = (name: string) => Number(stat.match(new RegExp(`${name}:\\s+(\\d+)`))?.[1] || 0);
        availableMb = Math.round(((page('Pages free') + page('Pages inactive') + page('Pages purgeable')) * pageSize) / 1024 / 1024);
      } catch {
        availableMb = Math.round(os.freemem() / 1024 / 1024);
      }
    }
    if (performance.now() - this.discoveredAt >= this.intervalMs) {
      let found: Runner[] = [];
      if (IS_LINUX) {
        try {
          for (const pid of (await readdir('/proc')).filter(value => /^\d+$/.test(value))) {
            try {
              const args = (await readFile(`/proc/${pid}/cmdline`, 'utf8')).split('\0');
              if (!args.some(arg => arg.endsWith('/analysis_runner.py'))) continue;
              const stat = await readFile(`/proc/${pid}/stat`, 'utf8');
              found.push({ pid: Number(pid), start: stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] });
            } catch { /* Process exited. */ }
          }
        } catch { /* /proc unavailable. */ }
      } else {
        found = await psScan();
      }
      this.runners = found; this.discoveredAt = performance.now(); this.scans++;
    }
    let runnerRssMb = 0;
    for (const runner of this.runners) {
      try {
        if (IS_LINUX) {
          const stat = await readFile(`/proc/${runner.pid}/stat`, 'utf8');
          if (stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] !== runner.start) continue;
          const status = await readFile(`/proc/${runner.pid}/status`, 'utf8');
          runnerRssMb += Number(status.match(/VmRSS:\s+(\d+)/)?.[1] || 0) / 1024;
        } else {
          runnerRssMb += (runner.rssKb || 0) / 1024;
        }
      } catch { /* No stale PID reuse. */ }
    }
    return { availableMb,
      runnerRssMb: Math.round(runnerRssMb), workerRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      runnerSampleAgeMs: Math.round(performance.now() - this.discoveredAt), discoveryScans: this.scans };
  }
}

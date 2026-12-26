import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';

const WORKER_SCRIPTS = {
  analysis: 'analysis-worker.ts',
  paper: 'paper-trader-worker.ts',
} as const;

function psRunningWorkers(): Promise<Set<keyof typeof WORKER_SCRIPTS>> {
  // Discover worker processes by command line on any platform (covers manual starts).
  return new Promise((resolve) => {
    execFile('ps', ['-ww', '-eo', 'args='], { maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => {
      if (error) return resolve(new Set());
      const lines = stdout.split('\n');
      const found = new Set<keyof typeof WORKER_SCRIPTS>();
      for (const service of Object.keys(WORKER_SCRIPTS) as Array<keyof typeof WORKER_SCRIPTS>) {
        if (lines.some(line => line.includes(WORKER_SCRIPTS[service]))) found.add(service);
      }
      resolve(found);
    });
  });
}

export async function managedWorkerStatus(service: 'analysis' | 'paper') {
  try {
    if ((await psRunningWorkers()).has(service)) return 'healthy';
    if (process.platform !== 'linux') return 'offline';
    const root = process.env.DOTENV_CONFIG_PATH
      ? path.dirname(path.resolve(process.env.DOTENV_CONFIG_PATH))
      : path.resolve(process.cwd(), '../..');
    const records = JSON.parse(await readFile(path.join(root, 'var/processes.json'), 'utf8'));
    const record = records[service];
    if (!record || !Number.isSafeInteger(record.pid) || record.pid <= 0 || typeof record.start !== 'string') {
      return 'offline';
    }
    const stat = await readFile(`/proc/${record.pid}/stat`, 'utf8');
    // The process name in parentheses can contain spaces; fields begin after it.
    const fields = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
    return fields[0] !== 'Z' && fields[0] !== 'X' && fields[19] === record.start
      ? 'healthy'
      : 'offline';
  } catch {
    return 'offline';
  }
}

import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';

const IS_LINUX = process.platform === 'linux';

function psCommand(pid: number): Promise<string> {
  // Portable fallback: read one process command line through ps (-ww avoids truncation).
  return new Promise((resolve) => {
    execFile('ps', ['-ww', '-p', String(pid), '-o', 'command='], { maxBuffer: 1024 * 1024 }, (error, stdout) => {
      resolve(error ? '' : stdout.trim());
    });
  });
}

export async function isAnalysisRunner(pid: number, runId: string) {
  if (!Number.isSafeInteger(pid) || pid <= 0 || !runId) return false;
  try {
    const args = IS_LINUX
      ? (await readFile(`/proc/${pid}/cmdline`, 'utf8')).split('\0').filter(Boolean)
      : (await psCommand(pid)).split(/\s+/).filter(Boolean);
    const runIndex = args.indexOf('--run-id');
    return args.some(arg => arg.endsWith('/analysis_runner.py')) && runIndex >= 0 && args[runIndex + 1] === runId;
  } catch { return false; }
}

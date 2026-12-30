// Resilient sequential poll loop (CONTRACTS §7): the common shape of the
// paper/market workers — tick, sleep(interval), repeat; tick failures are
// logged and retried after the same interval instead of ending the process.
//
// The analysis worker is a concurrent claim orchestrator and does not use this
// loop verbatim; it composes the same primitives (logger/heartbeat/metrics/
// shutdown/backoff) around its existing loop structure, keeping its polling
// cadence and error rhythm unchanged.

import { sleep } from './backoff';
import type { Logger } from './logger';

export interface PollLoopContext {
  isShuttingDown(): boolean;
  /** Ticks completed so far (1-based after each successful/failed tick). */
  tick: number;
}

export interface PollLoopOptions {
  logger: Logger;
  /** Error event name; defaults to 'polling_failed'. */
  errorEvent?: string;
  intervalMs: number | (() => number);
  tick(context: PollLoopContext): Promise<void>;
  /** Additional stop condition evaluated before each tick and after errors. */
  shouldStop?: () => boolean;
}

export async function runPollLoop(options: PollLoopOptions): Promise<void> {
  let tick = 0;
  const intervalOf = () => (typeof options.intervalMs === 'function' ? options.intervalMs() : options.intervalMs);
  const stopped = () => options.shouldStop?.() === true;
  while (!stopped()) {
    tick += 1;
    try {
      await options.tick({ isShuttingDown: stopped, tick });
    } catch (error) {
      options.logger.error(options.errorEvent ?? 'polling_failed', {
        tick,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    if (stopped()) break;
    await sleep(intervalOf());
  }
}

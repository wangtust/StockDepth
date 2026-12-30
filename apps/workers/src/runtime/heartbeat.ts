// Lease heartbeat (CONTRACTS §7): renew a worker lease on a fixed interval
// with re-entrancy protection, reporting ownership loss through a callback.
//
// This generalizes the identical pattern each worker already ran inline:
//   setInterval(async () => { if (renewing) return; renewing = true;
//     try { await renew(); } catch { /* ownership lost */ } finally { renewing = false; } },
//     Math.floor(leaseMs / 3))
// Callers keep their own loss semantics (e.g. the analysis worker's `lost`
// flag checked before processing); onLost is invoked for every failed renew.

import type { Logger } from './logger';

export interface HeartbeatOptions {
  intervalMs: number;
  renew: () => Promise<unknown>;
  /** Invoked when renew rejects. Default: log a warning with the given fields. */
  onLost?: (error: unknown) => void;
  logger?: Logger;
  event?: string;
  fields?: Record<string, unknown>;
}

export interface Heartbeat {
  stop(): void;
  /** True until stop() is called; mirrors the historical interval lifetime. */
  readonly running: boolean;
}

export function startHeartbeat(options: HeartbeatOptions): Heartbeat {
  let renewing = false;
  let running = true;
  const timer = setInterval(async () => {
    if (renewing || !running) return;
    renewing = true;
    try {
      await options.renew();
    } catch (error) {
      if (options.onLost) {
        options.onLost(error);
      } else {
        options.logger?.warn(options.event ?? 'lease_renew_failed', { ...options.fields, error: error instanceof Error ? error.message : String(error) });
      }
    } finally {
      renewing = false;
    }
  }, options.intervalMs);
  // Never hold the event loop open: shutdown must not wait on heartbeats.
  timer.unref?.();
  return {
    stop() {
      running = false;
      clearInterval(timer);
    },
    get running() {
      return running;
    },
  };
}

// Historical lease interval: a third of the lease, floored to whole milliseconds.
export function leaseHeartbeatIntervalMs(leaseMs: number): number {
  return Math.floor(leaseMs / 3);
}

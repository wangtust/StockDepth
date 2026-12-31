// Graceful shutdown coordination (CONTRACTS §7): SIGTERM/SIGINT stop new
// claims, in-flight work keeps running (its leases keep renewing) until it
// settles or a bounded grace expires; afterwards the process exits and any
// unfinished leases expire for recovery — the same recovery path as a crash.
//
// Behavior notes:
// - First signal: flag + handlers + grace countdown start.
// - Second signal during grace: immediate exit (operator override).
// - Timers/handles are unref'd so a settled worker can still exit naturally.

import type { Logger } from './logger';

export interface ShutdownCoordinator {
  isShuttingDown(): boolean;
  /** Resolves with the first signal received. */
  whenShutdown(): Promise<{ signal: NodeJS.Signals; at: Date }>;
  /** Resolves when the grace period after the first signal expires. */
  graceExpired(): Promise<void>;
  /** Register a callback invoked once on the first signal. */
  onSignal(callback: (signal: NodeJS.Signals) => void): void;
  /**
   * Wait for in-flight work to settle, or for the grace to expire, whichever
   * comes first; then exit 0. Safe to call once shutdown has started.
   */
  exitWhenIdle(inFlight: () => Promise<unknown>): Promise<never>;
}

export interface ShutdownOptions {
  worker: string;
  logger: Logger;
  /** Default 10s: bounded wait mirroring the backend graceful-shutdown budget. */
  graceMs?: number;
  signals?: NodeJS.Signals[];
  /** Override for tests; default process.exit. */
  exit?: (code: number) => never;
}

const DEFAULT_GRACE_MS = 10_000;

export function createShutdownCoordinator(options: ShutdownOptions): ShutdownCoordinator {
  const graceMs = options.graceMs ?? DEFAULT_GRACE_MS;
  const signals = options.signals ?? (['SIGTERM', 'SIGINT'] as NodeJS.Signals[]);
  const exit = options.exit ?? ((code: number) => process.exit(code));
  const handlers: Array<(signal: NodeJS.Signals) => void> = [];
  let shutdownAt: Date | null = null;
  let firstSignal: NodeJS.Signals | null = null;
  const shutdownResolvers: Array<(value: { signal: NodeJS.Signals; at: Date }) => void> = [];
  const graceResolvers: Array<() => void> = [];
  let graceTimer: NodeJS.Timeout | null = null;

  function startGraceCountdown() {
    graceTimer = setTimeout(() => {
      graceTimer = null;
      for (const resolve of graceResolvers.splice(0)) resolve();
    }, graceMs);
    graceTimer.unref?.();
  }

  function graceExpired(): Promise<void> {
    return new Promise(resolve => {
      if (!graceTimer && firstSignal) resolve();
      else graceResolvers.push(resolve);
    });
  }

  for (const signal of signals) {
    process.on(signal, () => {
      if (!firstSignal) {
        firstSignal = signal;
        shutdownAt = new Date();
        options.logger.warn('shutdown_requested', { signal, graceMs });
        for (const handler of handlers.splice(0)) {
          try { handler(signal); } catch (error) { options.logger.error('shutdown_handler_failed', { error: error instanceof Error ? error.message : String(error) }); }
        }
        for (const resolve of shutdownResolvers.splice(0)) resolve({ signal, at: shutdownAt });
        startGraceCountdown();
        return;
      }
      // Second signal: operator override, leave immediately.
      options.logger.warn('shutdown_forced', { signal });
      exit(0);
    });
  }

  const coordinator: ShutdownCoordinator = {
    isShuttingDown: () => firstSignal !== null,
    whenShutdown: () => new Promise(resolve => {
      if (firstSignal && shutdownAt) resolve({ signal: firstSignal, at: shutdownAt });
      else shutdownResolvers.push(resolve);
    }),
    graceExpired,
    onSignal: callback => {
      if (firstSignal) {
        try { callback(firstSignal); } catch { /* handler failures must not block shutdown */ }
        return;
      }
      handlers.push(callback);
    },
    exitWhenIdle: async inFlight => {
      await Promise.race([inFlight().catch(() => undefined), graceExpired()]);
      options.logger.info('shutdown_complete', { inFlightSettled: !graceTimer });
      if (graceTimer) clearTimeout(graceTimer);
      return exit(0);
    },
  };
  return coordinator;
}

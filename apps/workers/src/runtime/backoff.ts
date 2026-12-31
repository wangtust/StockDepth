// Exponential backoff with jitter (CONTRACTS §7).
//
// Mirrors the historical request.ts delay(): base * factor^attempt plus a
// uniform jitter term, clamped by a cap, with an optional lower bound from a
// server-provided Retry-After. Kept expression-identical so call sites that
// migrate here keep their exact timing behavior.

export interface BackoffOptions {
  baseMs?: number;
  factor?: number;
  capMs?: number;
  jitterMs?: number;
  /** Lower bound (e.g. parsed Retry-After); never below it unless cap is lower. */
  retryMs?: number;
}

const DEFAULTS = { baseMs: 500, factor: 2, capMs: 15_000, jitterMs: 250 };

export function backoffDelay(attempt: number, options: BackoffOptions = {}): number {
  const { baseMs, factor, capMs, jitterMs } = { ...DEFAULTS, ...options };
  const bounded = Math.min(capMs, Math.max(baseMs * factor ** attempt + Math.random() * jitterMs, options.retryMs ?? 0));
  return bounded;
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Chunked sleep so shutdown flags and signals are noticed promptly during long
// waits (the market worker's historical 500ms chunking, generalized).
export async function sleepInterruptible(ms: number, isStopped: () => boolean, chunkMs = 500): Promise<void> {
  const until = Date.now() + ms;
  while (!isStopped() && Date.now() < until) {
    await sleep(Math.min(chunkMs, until - Date.now()));
  }
}

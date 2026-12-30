import { AppError } from './errors';
import { log } from './logger';

/**
 * In-memory sliding-window rate limiter (foundation per CONTRACTS §6).
 *
 * Each policy keeps an independent per-key timestamp log plus an independent
 * process-wide ("global") cap, so one endpoint's traffic never consumes
 * another's budget and policies may use different windows/caps. State is
 * process-local; a multi-instance deployment would move this to shared
 * storage without changing the call sites.
 */

export interface RateLimitPolicy {
  /** Scope name used for log fields and bucket isolation. */
  name: string;
  windowMs: number;
  max: number;
  /** Optional whole-process cap across all keys in the window. */
  globalMax?: number;
}

interface Window {
  hits: number[];
  windowMs: number;
}

const keyWindows = new Map<string, Window>();
const globalWindows = new Map<string, Window>();
let sweeper: NodeJS.Timeout | undefined;

function prune(hits: number[], windowMs: number, now: number): number[] {
  const oldest = now - windowMs;
  let start = 0;
  while (start < hits.length && hits[start] <= oldest) start++;
  return start === 0 ? hits : hits.slice(start);
}

function ensureSweeper(): void {
  if (sweeper) return;
  sweeper = setInterval(() => {
    const now = Date.now();
    for (const [key, window] of keyWindows) {
      window.hits = prune(window.hits, window.windowMs, now);
      if (window.hits.length === 0) keyWindows.delete(key);
    }
    for (const [name, window] of globalWindows) {
      window.hits = prune(window.hits, window.windowMs, now);
      if (window.hits.length === 0) globalWindows.delete(name);
    }
    if (keyWindows.size === 0 && globalWindows.size === 0 && sweeper) {
      clearInterval(sweeper);
      sweeper = undefined;
    }
  }, 60_000);
  sweeper.unref?.();
}

export interface RateLimitVerdict {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

/**
 * Record one hit for `key` and decide whether it is allowed. Throws
 * AppError.rateLimited (429 + Retry-After) when the policy is exhausted.
 */
export function enforceRateLimit(policy: RateLimitPolicy, key: string): RateLimitVerdict {
  const now = Date.now();
  const scopeKey = `${policy.name}:${key}`;

  let keyWindow = keyWindows.get(scopeKey);
  if (!keyWindow) {
    keyWindow = { hits: [], windowMs: policy.windowMs };
    keyWindows.set(scopeKey, keyWindow);
  }
  keyWindow.hits = prune(keyWindow.hits, policy.windowMs, now);

  let globalWindow = globalWindows.get(policy.name);
  if (!globalWindow) {
    globalWindow = { hits: [], windowMs: policy.windowMs };
    globalWindows.set(policy.name, globalWindow);
  }
  globalWindow.hits = prune(globalWindow.hits, policy.windowMs, now);

  const keyRemaining = policy.max - keyWindow.hits.length;
  const globalRemaining = policy.globalMax == null ? Infinity : policy.globalMax - globalWindow.hits.length;
  const effectiveRemaining = Math.min(keyRemaining, globalRemaining);

  if (effectiveRemaining <= 0) {
    let untilMs = policy.windowMs;
    if (keyRemaining <= 0 && keyWindow.hits[0] != null) {
      untilMs = keyWindow.hits[0] + policy.windowMs - now;
    } else if (globalRemaining <= 0 && globalWindow.hits[0] != null) {
      untilMs = globalWindow.hits[0] + policy.windowMs - now;
    }
    const retryAfterSeconds = Math.max(1, Math.ceil(untilMs / 1000));
    log('warn', 'rate_limited', { scope: policy.name, key, retryAfterSeconds });
    throw AppError.rateLimited('Too many requests', retryAfterSeconds);
  }

  keyWindow.hits.push(now);
  globalWindow.hits.push(now);
  ensureSweeper();
  return { allowed: true, retryAfterSeconds: 0, remaining: effectiveRemaining };
}

/** Test/teardown helper: drop all state. */
export function resetRateLimits(): void {
  keyWindows.clear();
  globalWindows.clear();
  if (sweeper) {
    clearInterval(sweeper);
    sweeper = undefined;
  }
}
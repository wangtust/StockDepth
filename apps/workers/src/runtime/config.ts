// Centralized, typed worker environment (CONTRACTS §7).
//
// Historical semantics are preserved exactly — these readers reproduce the
// clamping rules each worker already applied, value-for-value:
//   - positiveIntegerFromEnv: `Number(env || fallback)`, finite and >= 1 →
//     floored, otherwise the fallback (analysis/paper workers).
//   - boundedFromEnv: integer and > 0 → min(value, max), otherwise
//     min(10, max) (market worker's bounded()).
// Startup validation (fail-fast) covers structural requirements whose absence
// is already fatal or dangerous today; present-but-invalid numeric knobs keep
// their historical fallback so deployments cannot regress from a quiet default
// to a crash loop (recorded decision, PROGRESS 2026-12-31).

export function positiveIntegerFromEnv(name: string, fallback: number): number {
  const value = Number(process.env[name] || fallback);
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : fallback;
}

export function boundedFromEnv(name: string, fallback: number, max: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? Math.min(value, max) : Math.min(10, max);
}

export function booleanFlagFromEnv(name: string): boolean {
  return process.env[name] === 'true';
}

/** Lease knobs: historical minimum 3000ms, default 90000ms (both workers). */
export function leaseMsFromEnv(name: string): number {
  const configured = Number(process.env[name] || 90_000);
  return Number.isFinite(configured) && configured >= 3000 ? Math.floor(configured) : 90_000;
}

export interface StartupEnvCheck {
  /** Environment variable name, when the check maps to one. */
  variable?: string;
  message: string;
  ok: boolean;
}

/**
 * Fail-fast startup validation. Only structural requirements are checked —
 * things that are already fatal (missing POSTGRES_URL, enforced by the DB
 * module) or would silently disable safety behavior. Throws with every failed
 * check listed, before any worker loop starts.
 */
export function assertStartupEnv(checks: StartupEnvCheck[]): void {
  const failures = checks.filter(check => !check.ok);
  if (failures.length) {
    const details = failures.map(check => `${check.variable ? check.variable + ': ' : ''}${check.message}`).join('; ');
    throw new Error(`Worker startup validation failed — ${details}`);
  }
}

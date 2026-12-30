import fs from 'node:fs';
import { startTestBackend, type TestBackend, type SessionClient } from './harness';

// ---------------------------------------------------------------------------
// Wire snapshot tool: captures the frozen response shape (status + body +
// selected headers) for a curated list of endpoints, so a Phase 2 domain
// refactor can be diffed byte-for-byte before/after. Run directly with tsx:
//   tsx snapshot.ts capture <out.json>
//   tsx snapshot.ts compare <before.json> <after.json>
// ---------------------------------------------------------------------------

interface SnapshotRequest {
  key: string;
  method: string;
  path: string;
  auth?: 'member' | 'admin';
  body?: unknown;
  headers?: Record<string, string>;
}

interface SnapshotEntry {
  key: string;
  method: string;
  path: string;
  status: number;
  body: unknown;
  headers: Record<string, string>;
}

const CAPTURED_HEADERS = ['content-type', 'cache-control', 'retry-after', 'location', 'etag'];

const REQUESTS: SnapshotRequest[] = [
  // core
  { key: 'health', method: 'GET', path: '/api/health' },
  { key: 'ready', method: 'GET', path: '/api/health/ready' },
  { key: 'not-found', method: 'GET', path: '/api/nope' },
  // auth (anonymous + failures are side-effect free)
  { key: 'auth-session-anon', method: 'GET', path: '/api/auth/session' },
  { key: 'auth-signin-wrong', method: 'POST', path: '/api/auth/sign-in', body: { email: 'ghost@example.com', password: 'WrongPassword-123' } },
  { key: 'auth-signin-invalid', method: 'POST', path: '/api/auth/sign-in', body: { email: 'nope' } },
  { key: 'auth-signin-cross-origin', method: 'POST', path: '/api/auth/sign-in', body: { email: 'ghost@example.com', password: 'WrongPassword-123' }, headers: { Origin: 'http://evil.example.com' } },
  { key: 'auth-signout-anon', method: 'POST', path: '/api/auth/sign-out' },
  { key: 'user-anon', method: 'GET', path: '/api/user' },
  { key: 'account-anon', method: 'GET', path: '/api/account' },
  // account (member)
  { key: 'account-session', method: 'GET', path: '/api/auth/session', auth: 'member' },
  { key: 'account-user', method: 'GET', path: '/api/user', auth: 'member' },
  { key: 'account-me', method: 'GET', path: '/api/account', auth: 'member' },
  { key: 'account-activity', method: 'GET', path: '/api/account/activity', auth: 'member' },
  { key: 'account-update-invalid', method: 'POST', path: '/api/account/update', auth: 'member', body: { name: '' } },
  { key: 'account-password-invalid', method: 'POST', path: '/api/account/password', auth: 'member', body: { currentPassword: 'x', newPassword: 'y', confirmPassword: 'z' } },
  { key: 'account-delete-invalid', method: 'POST', path: '/api/account/delete', auth: 'member', body: { password: 'x' } },
  // analysis (member) — failing creates are side-effect free
  { key: 'analysis-jobs-list', method: 'GET', path: '/api/analysis/jobs', auth: 'member' },
  { key: 'analysis-jobs-deleted', method: 'GET', path: '/api/analysis/jobs/deleted', auth: 'member' },
  { key: 'analysis-job-detail-404', method: 'GET', path: '/api/analysis/jobs/999999', auth: 'member' },
  { key: 'analysis-job-create-invalid', method: 'POST', path: '/api/analysis/jobs', auth: 'member', body: { ticker: 'AAPL', depth: 2 } },
  { key: 'analysis-job-create-nomodel', method: 'POST', path: '/api/analysis/jobs', auth: 'member', body: { ticker: 'AAPL', depth: 1 } },
  { key: 'analysis-jobs-anon', method: 'GET', path: '/api/analysis/jobs' },
  // market (member)
  { key: 'market-instruments', method: 'GET', path: '/api/market/instruments', auth: 'member' },
  { key: 'market-instrument-404', method: 'GET', path: '/api/market/instruments/999999', auth: 'member' },
  { key: 'market-decisions-404', method: 'GET', path: '/api/market/instruments/999999/decisions', auth: 'member' },
  { key: 'market-instruments-anon', method: 'GET', path: '/api/market/instruments' },
  // paper (member)
  { key: 'paper-overview', method: 'GET', path: '/api/paper', auth: 'member' },
  { key: 'paper-portfolio-invalid', method: 'POST', path: '/api/paper/portfolio', auth: 'member', body: { initialCash: -5 } },
  { key: 'paper-settings-invalid', method: 'PATCH', path: '/api/paper/portfolio/settings', auth: 'member', body: {} },
  { key: 'paper-trades-invalid', method: 'POST', path: '/api/paper/trades', auth: 'member', body: {} },
  { key: 'paper-watchlist-delete-invalid', method: 'DELETE', path: '/api/paper/watchlist?id=abc', auth: 'member' },
  { key: 'paper-anon', method: 'GET', path: '/api/paper' },
  // admin (admin) + guards
  { key: 'admin-overview', method: 'GET', path: '/api/admin/overview', auth: 'admin' },
  { key: 'admin-users', method: 'GET', path: '/api/admin/users', auth: 'admin' },
  { key: 'admin-accounts', method: 'GET', path: '/api/admin/accounts', auth: 'admin' },
  { key: 'admin-jobs', method: 'GET', path: '/api/admin/jobs', auth: 'admin' },
  { key: 'admin-jobs-activity', method: 'GET', path: '/api/admin/jobs/activity', auth: 'admin' },
  { key: 'admin-models', method: 'GET', path: '/api/admin/models', auth: 'admin' },
  { key: 'admin-system', method: 'GET', path: '/api/admin/system', auth: 'admin' },
  { key: 'admin-pricing', method: 'GET', path: '/api/admin/pricing', auth: 'admin' },
  { key: 'admin-job-detail-404', method: 'GET', path: '/api/admin/jobs/999999', auth: 'admin' },
  { key: 'admin-overview-anon', method: 'GET', path: '/api/admin/overview' },
  { key: 'admin-users-member', method: 'GET', path: '/api/admin/users', auth: 'member' },
  // stripe (degraded: no keys configured in the harness env)
  { key: 'stripe-checkout-anon', method: 'POST', path: '/api/stripe/checkout', body: { packId: 'x' } },
  { key: 'stripe-checkout-member', method: 'POST', path: '/api/stripe/checkout', auth: 'member', body: { packId: 'x' } },
  { key: 'stripe-webhook', method: 'POST', path: '/api/stripe/webhook', body: {} },
  { key: 'stripe-checkout-get-nosession', method: 'GET', path: '/api/stripe/checkout' }
];

async function capture(): Promise<SnapshotEntry[]> {
  const be: TestBackend = await startTestBackend();
  const clients: Record<'member' | 'admin', SessionClient> = {
    member: await be.login(be.member.email, be.member.password),
    admin: await be.login(be.admin.email, be.admin.password)
  };
  const entries: SnapshotEntry[] = [];
  try {
    for (const request of REQUESTS) {
      const client = request.auth ? clients[request.auth] : undefined;
      const headers = new Headers(request.headers);
      if (request.body !== undefined) headers.set('content-type', 'application/json');
      const response = client
        ? await client.req(request.path, { method: request.method, headers, body: request.body === undefined ? undefined : JSON.stringify(request.body) })
        : await be.req(request.path, { method: request.method, headers, body: request.body === undefined ? undefined : JSON.stringify(request.body) });
      const captured: Record<string, string> = {};
      for (const name of CAPTURED_HEADERS) {
        const value = response.headers.get(name);
        if (value !== null) captured[name] = value;
      }
      let body: unknown = null;
      const text = await response.text();
      try { body = text ? JSON.parse(text) : null; } catch { body = text; }
      entries.push({ key: request.key, method: request.method, path: request.path, status: response.status, body, headers: captured });
    }
  } finally {
    await be.cleanup();
  }
  return entries;
}

const VOLATILE_TS = new Set([
  'updatedAt', 'updated_at', 'createdAt', 'created_at', 'publishedAt', 'published_at',
  'completedAt', 'completed_at', 'startedAt', 'started_at', 'expiresAt', 'expires_at',
  'timestamp', 'lastSentAt', 'last_sent_at'
]);

/** Recursively replace volatile timestamp values with a placeholder (keep keys). */
function placeholderTimestamps(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(placeholderTimestamps);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = VOLATILE_TS.has(key) ? '<ts>' : placeholderTimestamps(item);
    }
    return out;
  }
  return value;
}

function normalize(entries: SnapshotEntry[]): Record<string, SnapshotEntry> {
  const out: Record<string, SnapshotEntry> = {};
  for (const entry of entries) {
    const clone: SnapshotEntry = { ...entry, body: placeholderTimestamps(JSON.parse(JSON.stringify(entry.body ?? null))) as unknown, headers: { ...entry.headers } };
    if (clone.key === 'account-session' || clone.key === 'account-user' || clone.key === 'account-me') {
      const user = clone.body as Record<string, unknown> | null;
      if (user && typeof user === 'object') {
        // Per-run random/sequential identifiers are not wire-relevant.
        for (const volatile of ['id', 'inviteCode', 'invite_code']) delete user[volatile];
      }
    }
    if (clone.key === 'admin-overview' || clone.key === 'admin-users' || clone.key === 'admin-accounts' || clone.key === 'admin-jobs') {
      clone.body = summarize(clone.body);
    }
    // admin/system serviceStatuses reflect live system state (machine-wide `ps`
    // worker scan + TCP probes), not a deterministic wire property; normalize
    // to shape so the diff stays focused on refactor-relevant fields.
    if (clone.key === 'admin-system') {
      const body = clone.body as { serviceStatuses?: unknown } | null;
      if (body && Array.isArray(body.serviceStatuses)) {
        body.serviceStatuses = body.serviceStatuses.map(() => '<status>');
      }
    }
    out[clone.key] = clone;
  }
  return out;
}

function summarize(body: unknown): unknown {
  if (body && typeof body === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(body)) {
      out[key] = Array.isArray(value) ? `[array:${value.length}]` : typeof value === 'object' && value !== null ? '[object]' : value;
    }
    return out;
  }
  return body;
}

function compare(beforePath: string, afterPath: string): number {
  const before = normalize(JSON.parse(fs.readFileSync(beforePath, 'utf8')) as SnapshotEntry[]);
  const after = normalize(JSON.parse(fs.readFileSync(afterPath, 'utf8')) as SnapshotEntry[]);
  const diffs: string[] = [];
  for (const key of Object.keys(before)) {
    if (!(key in after)) { diffs.push(`${key}: MISSING after refactor`); continue; }
    const a = JSON.stringify(before[key]);
    const b = JSON.stringify(after[key]);
    if (a !== b) diffs.push(`${key}:\n  before: ${a}\n  after:  ${b}`);
  }
  for (const key of Object.keys(after)) {
    if (!(key in before)) diffs.push(`${key}: NEW after refactor (additive?)`);
  }
  if (diffs.length === 0) {
    console.log(`WIRE DIFF CLEAN — ${Object.keys(before).length} endpoints identical.`);
    return 0;
  }
  console.log(`WIRE DIFFS (${diffs.length}):\n` + diffs.join('\n'));
  return 1;
}

async function main(): Promise<void> {
  const [, , mode, arg1, arg2] = process.argv;
  if (mode === 'capture' && arg1) {
    const entries = await capture();
    fs.writeFileSync(arg1, JSON.stringify(entries, null, 2));
    console.log(`captured ${entries.length} endpoint snapshots → ${arg1}`);
  } else if (mode === 'compare' && arg1 && arg2) {
    process.exitCode = compare(arg1, arg2);
  } else {
    console.error('usage: snapshot.ts capture <out.json> | compare <before.json> <after.json>');
    process.exitCode = 2;
  }
}

void main();
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID } from 'node:crypto';
import { encryptModelKey } from '@core/security/model-key';

// ---------------------------------------------------------------------------
// Integration harness: boots the real backend against a disposable database on
// the shared CI PostgreSQL facility, seeds users, and exposes fetch helpers.
// Every suite gets its own database and backend process; teardown drops both.
// ---------------------------------------------------------------------------

const here = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(here, '..', '..');
const root = path.resolve(backendRoot, '..', '..');

const requireCore = createRequire(path.join(root, 'packages/core', 'package.json'));
const postgres = requireCore('postgres') as typeof import('postgres');
const { drizzle } = requireCore('drizzle-orm/postgres-js') as typeof import('drizzle-orm/postgres-js');
const { migrate } = requireCore('drizzle-orm/postgres-js/migrator') as typeof import('drizzle-orm/postgres-js/migrator');
const { hash } = requireCore(path.join(backendRoot, 'node_modules', 'bcryptjs')) as { hash: (value: string, rounds: number) => Promise<string> };

const CI_ADMIN_URL =
  process.env.W2_IT_CI_URL ||
  'postgres://stockdepth_ci:ci-disposable-password@127.0.0.1:25432/stockdepth_ci_admin';

export const AUTH_SECRET = 'integration-test-auth-secret-not-a-real-deployment-key';

export interface SeededUser {
  id: number;
  email: string;
  password: string;
  role: string;
}

export interface TestBackend {
  baseUrl: string;
  dbName: string;
  admin: SeededUser;
  member: SeededUser;
  /** Unauthenticated fetch helper. */
  req: (path: string, init?: RequestInit) => Promise<Response>;
  /** Fetch helper carrying a session cookie captured by login(). */
  login: (email: string, password: string) => Promise<SessionClient>;
  sql: ReturnType<typeof postgres>;
  cleanup: () => Promise<void>;
}

export interface SessionClient {
  req: (path: string, init?: RequestInit) => Promise<Response>;
  cookie: string;
  json: <T = Record<string, unknown>>(path: string, init?: RequestInit) => Promise<T>;
}

function makeSessionClient(baseUrl: string, cookie: string): SessionClient {
  const req = async (p: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (cookie) headers.set('cookie', cookie);
    return fetch(`${baseUrl}${p}`, { ...init, headers, redirect: 'manual' });
  };
  return {
    cookie,
    req,
    json: async <T,>(p: string, init?: RequestInit) => (await req(p, init)).json() as Promise<T>
  };
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

async function connectWithRetry(url: string, attempts = 5): Promise<ReturnType<typeof postgres>> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const client = postgres(url, { max: 1, connect_timeout: 5, onnotice() {} });
      await client`select 1`;
      return client;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  throw lastError;
}

/** Seed a user mirroring initialize-admin.cjs (billing row is trigger-created). */
export async function seedUser(
  sql: ReturnType<typeof postgres>,
  email: string,
  password: string,
  role: 'member' | 'admin' | 'super_admin',
  credits: number
): Promise<SeededUser> {
  const passwordHash = await hash(password, 10);
  await sql.begin(async (tx) => {
    const [created] = await tx`insert into users (email, password_hash, role) values (${email}, ${passwordHash}, ${role}) returning id`;
    await tx`select user_id from billing_accounts where user_id = ${created.id} for update`;
    await tx`insert into credit_transactions (user_id, amount, reason, ledger_sequence, balance_after, operation_key)
      values (${created.id}, ${credits}, 'test_seed', 1, ${credits}, ${`test-seed:${created.id}`})`;
    await tx`update billing_accounts set analysis_credits = ${credits}, ledger_sequence = 1, updated_at = now() where user_id = ${created.id}`;
  });
  const [row] = await sql`select id from users where email = ${email}`;
  return { id: row.id, email, password, role };
}

export interface SeedJobOptions {
  userId: number;
  status?: string;
  ticker?: string;
  visibility?: string;
  hidden?: boolean;
  completed?: boolean;
}

/** Insert an analysis_jobs row directly (bypasses the create flow). */
export async function seedJob(sql: ReturnType<typeof postgres>, options: SeedJobOptions): Promise<number> {
  const {
    userId,
    status = 'queued',
    ticker = 'AAPL',
    visibility = 'private',
    hidden = false,
    completed = false
  } = options;
  const [row] = await sql`
    insert into analysis_jobs (run_id, user_id, ticker, trade_date, analysts, status, visibility, hidden_at, completed_at)
    values (${'saas-job-' + randomUUID()}, ${userId}, ${ticker}, '2026-10-15', '[]', ${status}, ${visibility},
      ${hidden ? new Date().toISOString() : null}, ${completed ? new Date().toISOString() : null})
    returning id`;
  return row.id as number;
}

/** Insert an analysis_reports row for a job (for report/ETag characterization). */
export async function seedReport(sql: ReturnType<typeof postgres>, jobId: number, userId: number, reportKey = 'market'): Promise<number> {
  const [row] = await sql`
    insert into analysis_reports (job_id, user_id, report_key, title, content)
    values (${jobId}, ${userId}, ${reportKey}, 'Market report', '# report body')
    returning id`;
  return row.id as number;
}

export interface SeedInstrumentOptions {
  symbol?: string;
  exchange?: string;
  currency?: string;
  timezone?: string;
  syncEnabled?: boolean;
}

/** Insert an instruments row directly (symbol+exchange required; status unresolved). */
export async function seedInstrument(sql: ReturnType<typeof postgres>, options: SeedInstrumentOptions = {}): Promise<number> {
  const { symbol = 'AAPL', exchange = 'NASDAQ', currency = 'USD', timezone = 'America/New_York', syncEnabled = true } = options;
  const [row] = await sql`
    insert into instruments (symbol, exchange, name, currency, timezone, status, sync_enabled)
    values (${symbol}, ${exchange}, ${symbol}, ${currency}, ${timezone}, 'unresolved', ${syncEnabled})
    returning id`;
  return row.id as number;
}

export interface SeedModelConfigOptions {
  name?: string;
  modelName?: string;
}

/**
 * Seed an active quick+deep model config with an executable version, using the
 * same shape the admin save path produces. The version's api key is encrypted
 * with the harness keyring (set on process.env by startTestBackend and shared
 * with the backend subprocess), satisfying the `sdkey:%` check constraint and
 * letting the create flow's ensureModelVersion decrypt it — no network.
 */
export async function seedModelConfig(sql: ReturnType<typeof postgres>, options: SeedModelConfigOptions = {}): Promise<number> {
  const name = options.name ?? 'Synthetic Test Model';
  const modelName = options.modelName ?? 'synthetic-model';
  const encryptedApiKey = encryptModelKey('synthetic-fixture-key');
  const [config] = await sql`
    insert into llm_model_configs (name, is_active, quick_enabled, deep_enabled, is_default)
    values (${name}, true, true, true, false) returning id`;
  const [version] = await sql`
    insert into llm_model_config_versions (config_id, version, provider, base_url, model_name, encrypted_api_key)
    values (${config.id}, 1, 'mock', 'http://127.0.0.1:1', ${modelName}, ${encryptedApiKey}) returning id`;
  await sql`update llm_model_configs set current_version_id = ${version.id} where id = ${config.id}`;
  return config.id as number;
}

/**
 * Insert a regular-session price snapshot for an instrument (satisfies the
 * price_snapshots check constraint: priceType='regular_unadjusted',
 * session='regular', price>0). Used to exercise latestQuote summaries.
 */
export async function seedPriceSnapshot(sql: ReturnType<typeof postgres>, instrumentId: number, price = '123.45', currency = 'USD', source = 'yahoo'): Promise<number> {
  const [row] = await sql`
    insert into price_snapshots (instrument_id, price, currency, quoted_at, source, price_type, session)
    values (${instrumentId}, ${price}, ${currency}, now(), ${source}, 'regular_unadjusted', 'regular')
    returning id`;
  return row.id as number;
}

export async function startTestBackend(): Promise<TestBackend> {
  // Shared model-key ring: set on this process (seedModelConfig encrypts with
  // it via encryptModelKey) and passed to the backend subprocess (the create
  // flow's ensureModelVersion decrypts with it). Synthetic; no network.
  const keyId = 'it';
  const keyring = JSON.stringify({ [keyId]: randomBytes(32).toString('base64url') });
  process.env.STOCKDEPTH_MODEL_KEY_ID = keyId;
  process.env.STOCKDEPTH_MODEL_KEYRING = keyring;

  const adminClient = await connectWithRetry(CI_ADMIN_URL);
  const dbName = `stockdepth_w2_it_${randomBytes(6).toString('hex')}`;
  await adminClient.unsafe(`create database "${dbName}"`);
  const suiteUrl = new URL(CI_ADMIN_URL);
  suiteUrl.pathname = `/${dbName}`;
  const suiteURLString = suiteUrl.toString();

  const sql = postgres(suiteURLString, { max: 3, onnotice() {} });
  let backend: ChildProcess | undefined;
  let baseUrl = '';

  const cleanup = async () => {
    const proc = backend;
    if (proc && proc.exitCode === null) {
      proc.kill('SIGTERM');
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => { try { proc.kill('SIGKILL'); } catch {} resolve(); }, 12_000);
        proc.once('exit', () => { clearTimeout(timer); resolve(); });
      });
    }
    await sql.end({ timeout: 3 }).catch(() => {});
    await adminClient.unsafe(`drop database if exists "${dbName}" with (force)`).catch(() => {});
    await adminClient.end({ timeout: 3 }).catch(() => {});
  };

  try {
    await migrate(drizzle(sql), { migrationsFolder: path.join(root, 'apps/web/lib/db/migrations') });

    const password = 'Integration-Pass-123';
    // Fixed synthetic emails: each run uses a fresh disposable database, so
    // there is no collision risk and snapshot captures stay deterministic.
    const admin = await seedUser(sql, 'w2-admin-it@example.com', password, 'super_admin', 500);
    const member = await seedUser(sql, 'w2-member-it@example.com', password, 'member', 100);

    const port = await freePort();
    baseUrl = `http://127.0.0.1:${port}`;
    const tsxBin = path.join(root, 'apps/workers/node_modules/.bin/tsx');

    backend = spawn(tsxBin, [path.join(backendRoot, 'src/server.ts')], {
      cwd: backendRoot,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        TSX_TSCONFIG_PATH: path.join(backendRoot, 'tsconfig.json'),
        POSTGRES_URL: suiteURLString,
        BACKEND_PORT: String(port),
        BACKEND_HOST: '127.0.0.1',
        AUTH_SECRET,
        BASE_URL: 'http://localhost:3102',
        ANALYSIS_WORKER_MOCK: 'true',
        STOCKDEPTH_LOG_LEVEL: 'error',
        STOCKDEPTH_API_URL: 'http://127.0.0.1:1',
        STOCKDEPTH_MODEL_KEY_ID: keyId,
        STOCKDEPTH_MODEL_KEYRING: keyring,
        STOCKDEPTH_MAX_BODY_BYTES: '1048576'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });

    const backendLogs: string[] = [];
    backend.stdout?.on('data', (chunk) => backendLogs.push(String(chunk)));
    backend.stderr?.on('data', (chunk) => backendLogs.push(String(chunk)));

    // Wait for readiness (also proves the DB pool connects).
    const deadline = Date.now() + 20_000;
    let ready = false;
    while (Date.now() < deadline) {
      try {
        const response = await fetch(`${baseUrl}/api/health/ready`);
        if (response.ok) { ready = true; break; }
      } catch { /* not up yet */ }
      if (backend.exitCode !== null) {
        throw new Error(`backend exited early (code ${backend.exitCode}):\n${backendLogs.join('')}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (!ready) {
      throw new Error(`backend not ready in time:\n${backendLogs.join('')}`);
    }

    const req = async (p: string, init: RequestInit = {}) =>
      fetch(`${baseUrl}${p}`, { ...init, redirect: 'manual' });

    return {
      baseUrl,
      dbName,
      admin,
      member,
      req,
      login: async (email, pw) => {
        const response = await req('/api/auth/sign-in', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: pw })
        });
        assert.equal(response.status, 200, `login failed for ${email}: ${response.status}`);
        const cookies = response.headers.getSetCookie();
        const session = cookies.map((c) => c.split(';')[0]).join('; ');
        return makeSessionClient(baseUrl, session);
      },
      sql,
      cleanup
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

/** Skip helper when the shared CI PostgreSQL facility is unreachable. */
export async function ciFacilityAvailable(): Promise<boolean> {
  try {
    const admin = await connectWithRetry(CI_ADMIN_URL, 2);
    await admin.end({ timeout: 2 });
    return true;
  } catch {
    return false;
  }
}
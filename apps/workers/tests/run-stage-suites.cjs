// W3 local runner for the worker stage suites (stage1/stage2/stage3/ci-crash-recovery).
//
// Relationship to scripts/ci/test-integration.cjs (owned by W4): that harness runs
// the full integration matrix against a dedicated CI PostgreSQL server and is the
// canonical CI gate. This runner executes only the apps/workers/tests stage suites
// locally for W3's refactor loop, with the same disposable-database discipline:
// each suite gets a uniquely named database (suite prefix from the test's own
// assertion), drizzle migrations are applied, the suite runs under tsx with the
// CI harness's environment overrides, and the database is dropped in finally.
//
// Admin connection: prefers CI_POSTGRES_URL or the shared local CI facility
// (127.0.0.1:25432, stockdepth_ci/stockdepth_ci_admin — the interface
// test-integration.cjs asserts, being built by W4); falls back to the worker's
// own tunnel database (.env POSTGRES_URL) when the facility is unreachable.
'use strict';
const { createRequire } = require('node:module');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '../../..');
const workersDir = path.join(root, 'apps/workers');
const requireCore = createRequire(path.join(root, 'packages/core/package.json'));
const postgres = requireCore('postgres');
const { drizzle } = requireCore('drizzle-orm/postgres-js');
const { migrate } = requireCore('drizzle-orm/postgres-js/migrator');

// Load the root .env the same way the runtime does (dotenv does not override set vars).
requireCore('dotenv').config({ path: path.join(root, '.env') });

const CI_FACILITY_DEFAULT = 'postgres://stockdepth_ci@127.0.0.1:25432/stockdepth_ci_admin';

function isDatabaseUrl(value) {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'postgres:' || protocol === 'postgresql:';
  } catch {
    return false;
  }
}

async function reachable(url) {
  const probe = postgres(url.toString(), { max: 1, connect_timeout: 4, onnotice() {} });
  try { await probe`select 1`; return true; } catch { return false; } finally { await probe.end({ timeout: 1 }).catch(() => {}); }
}

async function pickAdminUrl() {
  const preferred = new URL(process.env.CI_POSTGRES_URL || CI_FACILITY_DEFAULT);
  if (await reachable(preferred)) return preferred;
  console.error('[w3-stage-suites] CI facility unreachable (auth or down); trying tunnel');
  const fallbackValue = process.env.POSTGRES_URL || '';
  if (isDatabaseUrl(fallbackValue) && (await reachable(new URL(fallbackValue)))) {
    return new URL(fallbackValue);
  }
  throw new Error('Neither the CI facility nor the tunnel database is reachable');
}

const tsxBin = path.join(workersDir, 'node_modules/.bin/tsx');
const runtimeBin = fs.mkdtempSync(path.join(os.tmpdir(), 'w3-stage-bin-'));
fs.symlinkSync(tsxBin, path.join(runtimeBin, 'tsx'));
// Stage suites spawn "$STOCKDEPTH_RUNTIME_BIN/python" for the fake analysis runner.
const pythonRequested = process.env.PYTHON_BIN || 'python3';
const pythonReal = execFileSync('bash', ['-lc', `command -v ${pythonRequested}`], { encoding: 'utf8' }).trim();
fs.symlinkSync(pythonReal, path.join(runtimeBin, 'python'));

const suites = [
  { name: 'worker-stability', file: 'apps/workers/tests/stage1-stability.ts', prefix: 'stockdepth_stage1_' },
  { name: 'worker-report-sync', file: 'apps/workers/tests/stage2-sync.ts', prefix: 'stockdepth_stage2_worker_' },
  { name: 'worker-crash-recovery', file: 'apps/workers/tests/ci-crash-recovery.ts', prefix: 'stockdepth_ci_crash_' },
  { name: 'worker-admission', file: 'apps/workers/tests/stage3-admission.ts', prefix: 'stockdepth_stage3_worker_' },
];

// Optional positional filters: `node run-stage-suites.cjs worker-stability …`
const selected = process.argv.slice(2);
const activeSuites = selected.length ? suites.filter(suite => selected.includes(suite.name)) : suites;
if (selected.length && activeSuites.length !== selected.length) {
  console.error('[w3-stage-suites] unknown suite filter; known:', suites.map(suite => suite.name).join(', '));
  process.exit(2);
}

const results = [];
async function main() {
  const adminUrl = await pickAdminUrl();
  // The tunnel can drop mid-run (watchdog outside our control). A dead admin
  // connection would otherwise leave `create database` pending forever with an
  // empty event loop — node would exit 0 silently. Every admin operation
  // reconnects once on failure, and a referenced watchdog guarantees the run
  // always reports.
  const watchdog = setTimeout(() => {
    console.error('[w3-stage-suites] WATCHDOG: run exceeded its budget; failing');
    process.exit(1);
  }, Number(process.env.W3_STAGE_WATCHDOG_MS || 40 * 60 * 1000));
  let admin = postgres(adminUrl.toString(), { max: 1, connect_timeout: 10, idle_timeout: 0, onnotice() {} });
  async function withAdmin(operation) {
    try {
      return await operation(admin);
    } catch (error) {
      console.error('[w3-stage-suites] admin connection failed; reconnecting:', error instanceof Error ? error.message : String(error));
      try { await admin.end({ timeout: 2 }); } catch { /* dead already */ }
      admin = postgres(adminUrl.toString(), { max: 1, connect_timeout: 10, idle_timeout: 0, onnotice() {} });
      return await operation(admin);
    }
  }
  try {
    for (const suite of activeSuites) {
      const database = suite.prefix + randomUUID().replaceAll('-', '');
      const started = Date.now();
      await withAdmin(connection => connection.unsafe(`create database "${database}"`));
      const suiteUrl = new URL(adminUrl); suiteUrl.pathname = '/' + database;
      const client = postgres(suiteUrl.toString(), { max: 1, idle_timeout: 0, onnotice() {} });
      try {
        await migrate(drizzle(client), { migrationsFolder: path.join(root, 'apps/web/lib/db/migrations') });
        await client.end();
        const stageOutput = path.join(runtimeBin, `${suite.name}.json`);
        const run = spawnSync(tsxBin, [path.join(root, suite.file)], {
          cwd: workersDir,
          env: {
            ...process.env,
            POSTGRES_URL: suiteUrl.toString(),
            STOCKDEPTH_RUNTIME_BIN: runtimeBin,
            TSX_TSCONFIG_PATH: path.join(workersDir, 'tsconfig.json'),
            STAGE1_TEST_OUTPUT: stageOutput,
            // Mirror scripts/ci/test-integration.cjs: unreachable engine URL,
            // fast model timeout for hang-mode assertions, no auto execution.
            STOCKDEPTH_API_URL: 'http://127.0.0.1:1',
            PAPER_TRADER_AUTO_EXECUTE: 'false',
            PAPER_TRADER_MODEL_TIMEOUT_MS: '500',
          },
          stdio: 'inherit',
          timeout: 15 * 60 * 1000,
        });
        const status = run.status === 0 ? 'passed' : 'failed';
        results.push({ name: suite.name, status, durationMs: Date.now() - started });
        console.error(`[w3-stage-suites] ${suite.name}: ${status} (${results[results.length - 1].durationMs}ms)`);
      } finally {
        try { await client.end(); } catch { /* already closed */ }
        try { await withAdmin(connection => connection.unsafe(`drop database if exists "${database}" with (force)`)); } catch (error) { console.error(`[w3-stage-suites] drop failed:`, error instanceof Error ? error.message : error); }
      }
    }
  } finally {
    clearTimeout(watchdog);
    try { await admin.end(); } catch { /* already closed */ }
    try { fs.rmSync(runtimeBin, { recursive: true, force: true }); } catch { /* best effort */ }
    console.log(JSON.stringify({ suite: 'w3-stage-suites', results }, null, 2));
    if (results.some((result) => result.status !== 'passed')) process.exitCode = 1;
    else if (results.length !== activeSuites.length) process.exitCode = 1;
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });

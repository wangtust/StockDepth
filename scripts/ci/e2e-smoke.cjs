#!/usr/bin/env node
// E2E smoke orchestrator (W4 Phase 4b) — single reproducible command:
//
//   node scripts/ci/e2e-smoke.cjs [--reuse-build]
//
// Pipeline (all against the worker scratch DB in .env, ports per W4 allocation):
//   1. scripts/initialize-database.cjs   (migrations + schema-scan validation + admin)
//   2. scripts/ci/e2e-seed.ts            (admin credits + mock model config)
//   3. backend   tsx apps/backend/src/server.ts        on 127.0.0.1:8104
//   4. web       next build (skippable) + next start   on 127.0.0.1:3104
//   5. analysis worker, ANALYSIS_WORKER_MOCK=true      (no engine, no model calls)
//   6. scripts/ci/e2e-playwright.cjs     (login -> job -> report -> portfolio -> trade -> watchlist)
//   7. teardown: only processes this script started are signalled.
//
// Requirements: root .env (POSTGRES_URL of a stockdepth_wN scratch DB), Node 22+
// on PATH, and for the browser step optionally FRONTEND_CHROMIUM / LD_LIBRARY_PATH
// (see docs/refactor/notes/w4-baseline.md §0 on hosts with missing Chromium libs).
// Never prints credentials; never calls external models or SMTP.
const { spawn, spawnSync } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs');

const root = path.resolve(__dirname, '../..');
const BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT || 8104);
const WEB_PORT = Number(process.env.E2E_WEB_PORT || 3104);
const BASE_URL = process.env.E2E_BASE_URL || `http://127.0.0.1:${WEB_PORT}`;
const reuseBuild = process.argv.includes('--reuse-build');
const tsxCli = path.join(root, 'apps/workers/node_modules/tsx/dist/cli.mjs');
const nextBin = path.join(root, 'apps/web/node_modules/next/dist/bin/next');
const shotDir = process.env.E2E_SHOT_DIR || path.join(root, 'docs/refactor/notes/w4-shots');

const children = [];
const steps = [];

function record(name, started, extra) {
  steps.push({ name, ok: true, ms: Date.now() - started, ...(extra || {}) });
  console.log(`[e2e] PASS ${name} (${Date.now() - started}ms)`);
}

function spawnTracked(command, args, options) {
  const child = spawn(command, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], ...options });
  children.push(child);
  return child;
}

async function stopAll() {
  const alive = children.filter((child) => child.exitCode === null && child.signalCode === null);
  for (const child of alive) {
    try { child.kill('SIGTERM'); } catch { /* already gone */ }
  }
  await Promise.all(alive.map((child) => new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch { /* ignore */ }
      resolve();
    }, 8000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
  })));
}

function portFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => resolve(false));
    probe.once('listening', () => probe.close(() => resolve(true)));
    probe.listen(port, '127.0.0.1');
  });
}

function httpOk(url, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const req = http.get(url, (response) => {
      response.resume();
      resolve(response.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(timeoutMs, () => { req.destroy(); resolve(false); });
  });
}

async function waitFor(label, predicate, timeoutMs, intervalMs = 500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`timed out waiting for ${label}`);
}

function waitForLog(child, pattern, timeoutMs) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => { cleanup(); reject(new Error(`timed out waiting for log pattern ${pattern}`)); }, timeoutMs);
    const onData = (chunk) => {
      buffer += chunk.toString();
      if (pattern.test(buffer)) { cleanup(); resolve(); }
    };
    const onExit = (code) => { cleanup(); reject(new Error(`process exited early (code ${code}) while waiting for ${pattern}`)); };
    const cleanup = () => { clearTimeout(timer); child.stdout.off('data', onData); child.stderr.off('data', onData); child.off('exit', onExit); };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.once('exit', onExit);
  });
}

function runSync(command, args, options) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', timeout: 20 * 60 * 1000, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed (status ${result.status})`);
}

async function main() {
  for (const [label, port] of [['backend', BACKEND_PORT], ['web', WEB_PORT]]) {
    if (!(await portFree(port))) {
      throw new Error(`port ${port} (${label}) is already in use; stop the foreign process or set E2E_${label.toUpperCase()}_PORT`);
    }
  }
  fs.mkdirSync(shotDir, { recursive: true });

  // 1) Database initialization (idempotent; also validates the schema scan).
  let started = Date.now();
  runSync(process.execPath, [path.join(root, 'scripts/initialize-database.cjs')]);
  record('initialize-database', started);

  // 2) Seed fixtures.
  started = Date.now();
  const seed = spawnSync(process.execPath, [tsxCli, path.join(root, 'scripts/ci/e2e-seed.ts')],
    { cwd: root, encoding: 'utf8', timeout: 3 * 60 * 1000 });
  if (seed.status !== 0) throw new Error(`seed failed: ${(seed.stderr || seed.stdout || '').slice(-800)}`);
  const seedLine = (seed.stdout || '').split('\n')
    .map((line) => line.trim())
    .find((line) => line.startsWith('{') && line.includes('E2E_SEED_RESULT'));
  if (!seedLine) throw new Error(`seed produced no result line; stdout tail: ${(seed.stdout || '').slice(-400)}`);
  const seedResult = JSON.parse(seedLine);
  console.log('[e2e] seed:', JSON.stringify(seedResult));
  record('seed', started, { dbName: seedResult.dbName, modelConfigId: seedResult.modelConfigId });

  // 3) Backend.
  started = Date.now();
  spawnTracked(process.execPath, [tsxCli, 'src/server.ts'], {
    cwd: path.join(root, 'apps/backend'),
    env: { ...process.env, BACKEND_HOST: '127.0.0.1', BACKEND_PORT: String(BACKEND_PORT) },
  });
  await waitFor('backend /api/health', () => httpOk(`http://127.0.0.1:${BACKEND_PORT}/api/health`), 60_000);
  record('backend-ready', started, { port: BACKEND_PORT });

  // 4) Web build (production) + start.
  started = Date.now();
  const buildId = path.join(root, 'apps/web/.next/BUILD_ID');
  if (reuseBuild && fs.existsSync(buildId)) {
    console.log('[e2e] reusing existing web build (--reuse-build)');
  } else {
    runSync(process.execPath, [nextBin, 'build'], { cwd: path.join(root, 'apps/web') });
  }
  record('web-build', started, { reused: reuseBuild && fs.existsSync(buildId) });

  started = Date.now();
  spawnTracked(process.execPath, [nextBin, 'start', '-H', '127.0.0.1', '-p', String(WEB_PORT)], {
    cwd: path.join(root, 'apps/web'),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      // Integration fix (supervisor, gate matrix): pin the rewrite target to the
      // backend port this orchestrator spawned. Without an explicit value the
      // next.config.ts rewrite can fall back to the default :8009 when .env
      // evaluation timing differs from the server-side fetch path.
      STOCKDEPTH_BACKEND_URL: `http://127.0.0.1:${BACKEND_PORT}`,
    },
  });
  await waitFor('web /sign-in', () => httpOk(`${BASE_URL}/sign-in`), 90_000);
  record('web-ready', started, { url: BASE_URL });

  // 5) Analysis worker in mock mode (no engine process, no model calls).
  started = Date.now();
  const worker = spawnTracked(process.execPath, [tsxCli, 'src/analysis-worker.ts'], {
    cwd: path.join(root, 'apps/workers'),
    env: { ...process.env, ANALYSIS_WORKER_MOCK: 'true', ANALYSIS_WORKER_POLL_MS: '1000' },
  });
  // Adapted at integration: W3's shared runtime replaced the free-form
  // "mock mode" banner with structured JSON logging (CONTRACTS §7, fixed key
  // order event->payload). This pattern keeps the original assertion
  // strength: worker started AND mock mode confirmed active.
  await waitForLog(worker, /analysis_worker_started.*"mockMode":true/, 60_000);
  record('worker-ready', started);

  // 6) Browser flow. Credentials travel only through the child environment.
  started = Date.now();
  const dotenv = require(path.join(root, 'packages/core/node_modules/dotenv'));
  const envFile = dotenv.config({ path: path.join(root, '.env') });
  const adminEmail = envFile.parsed?.STOCKDEPTH_ADMIN_EMAIL;
  const adminPassword = envFile.parsed?.STOCKDEPTH_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) throw new Error('STOCKDEPTH_ADMIN_EMAIL/PASSWORD missing from .env');
  const browser = spawnSync(process.execPath, [path.join(root, 'scripts/ci/e2e-playwright.cjs')], {
    cwd: root,
    stdio: 'inherit',
    timeout: 8 * 60 * 1000,
    env: {
      ...process.env,
      E2E_BASE_URL: BASE_URL,
      E2E_EMAIL: adminEmail,
      E2E_PASSWORD: adminPassword,
      E2E_MODEL_CONFIG_ID: String(seedResult.modelConfigId),
      E2E_SHOT_DIR: shotDir,
    },
  });
  if (browser.error) throw browser.error;
  if (browser.status !== 0) throw new Error('playwright flow failed (see output above)');
  record('browser-flow', started);
}

main()
  .then(() => {
    console.log(JSON.stringify({ status: 'passed', steps }, null, 2));
  })
  .catch((error) => {
    console.error(JSON.stringify({ status: 'failed', error: error.message, steps }, null, 2));
    process.exitCode = 1;
  })
  .finally(async () => {
    await stopAll();
  });
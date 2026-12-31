#!/usr/bin/env node
// Browser flow for the E2E smoke (W4 Phase 4b), driven by
// scripts/ci/e2e-smoke.cjs (or standalone with E2E_* env set).
//
// Design: the UI is exercised for login and every verification surface;
// mutations go through same-origin /api/* fetches from the page context
// (session cookie included). The backend contract is frozen (CONTRACTS §1),
// so this flow survives frontend rewrites. No external model/SMTP calls:
// the analysis worker runs with ANALYSIS_WORKER_MOCK=true.
//
// Coverage: admin login -> create analysis task (mock engine completes it)
// -> task list visible -> task detail shows the mock report -> portfolio
// create -> manual trade -> watchlist add + remove.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const root = path.resolve(__dirname, '../..');
const webRequire = createRequire(path.join(root, 'apps/web/package.json'));
const { chromium } = webRequire('playwright');

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:3104';
const EMAIL = process.env.E2E_EMAIL;
const PASSWORD = process.env.E2E_PASSWORD;
const MODEL_CONFIG_ID = Number(process.env.E2E_MODEL_CONFIG_ID);
const SHOT_DIR = process.env.E2E_SHOT_DIR || path.join(root, 'var/e2e-shots');
if (!EMAIL || !PASSWORD || !Number.isInteger(MODEL_CONFIG_ID)) {
  console.error('E2E_EMAIL / E2E_PASSWORD / E2E_MODEL_CONFIG_ID are required');
  process.exit(2);
}
fs.mkdirSync(SHOT_DIR, { recursive: true });

const steps = [];
let page;

async function step(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    steps.push({ name, ok: true, ms: Date.now() - started, ...(detail || {}) });
    console.log(`[e2e-browser] PASS ${name} (${Date.now() - started}ms)`);
  } catch (error) {
    steps.push({ name, ok: false, ms: Date.now() - started, error: error.message });
    try { await page.screenshot({ path: path.join(SHOT_DIR, 'failure.png') }); } catch { /* best effort */ }
    console.error(JSON.stringify({ status: 'failed', failedStep: name, error: error.message, steps }, null, 2));
    process.exit(1);
  }
}

async function shot(name) {
  await page.screenshot({ path: path.join(SHOT_DIR, name) });
}

// Same-origin API call from the page context (carries the session cookie).
async function api(method, url, body) {
  return page.evaluate(async ({ method, url, body }) => {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let json = null;
    try { json = await response.json(); } catch { /* non-JSON */ }
    return { status: response.status, json };
  }, { method, url, body });
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.FRONTEND_CHROMIUM || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
  page = await context.newPage();
  page.setDefaultTimeout(20_000);

  try {
    await step('login', async () => {
      await page.goto('/sign-in');
      await page.waitForSelector('input[name="email"]');
      await page.fill('input[name="email"]', EMAIL);
      await page.fill('input[name="password"]', PASSWORD);
      await page.click('button[type="submit"]');
      // Admin accounts land on /admin; regular members on /dashboard.
      await page.waitForURL((url) => /\/(dashboard|admin)/.test(url.pathname), { timeout: 30_000 });
      await shot('01-login-landing.png');
      return { url: new URL(page.url()).pathname };
    });

    await step('session', async () => {
      const result = await api('GET', '/api/auth/session');
      if (result.status !== 200) throw new Error(`session status ${result.status}`);
      return { status: result.status };
    });

    let jobId;
    await step('create-analysis-job', async () => {
      const result = await api('POST', '/api/analysis/jobs', {
        ticker: 'AAPL',
        depth: 1,
        language: 'English',
        quickModelConfigId: MODEL_CONFIG_ID,
        deepModelConfigId: MODEL_CONFIG_ID,
      });
      if (result.status !== 201 || !result.json?.job?.id) {
        throw new Error(`create job status ${result.status}: ${JSON.stringify(result.json)}`);
      }
      jobId = result.json.job.id;
      return { jobId, chargedCredits: result.json.job.chargedCredits };
    });

    await step('wait-mock-completion', async () => {
      const deadline = Date.now() + 90_000;
      let last = 'unknown';
      while (Date.now() < deadline) {
        const result = await api('GET', `/api/analysis/jobs/${jobId}`);
        const job = result.json?.job ?? result.json;
        last = job?.status ?? `http${result.status}`;
        if (last === 'complete') return { jobId, status: last };
        if (last === 'failed') throw new Error(`job failed: ${job?.errorMessage || 'no message'}`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      throw new Error(`job not complete within 90s (last status: ${last})`);
    });

    await step('ui-analysis-list', async () => {
      await page.goto('/dashboard/analysis');
      await page.waitForSelector('text=AAPL', { timeout: 20_000 });
      const cardCount = await page.locator('button[aria-pressed]', { hasText: 'AAPL' }).count();
      if (cardCount < 1) throw new Error('no AAPL job card rendered');
      await shot('02-analysis-list.png');
      return { cards: cardCount };
    });

    await step('ui-analysis-detail-report', async () => {
      await page.locator('button[aria-pressed]', { hasText: 'AAPL' }).first().click();
      await page.waitForSelector('text=Mock report for AAPL', { timeout: 25_000 });
      await shot('03-analysis-report.png');
      return { reportVisible: true };
    });

    let portfolioId;
    let portfolioName = 'E2E Smoke Portfolio';
    await step('create-portfolio', async () => {
      const created = await api('POST', '/api/paper/portfolio', { name: portfolioName, initialCash: 10000 });
      if (created.status === 201 && created.json?.portfolio?.id) {
        portfolioId = created.json.portfolio.id;
        return { portfolioId, reused: false, portfolioName };
      }
      // Re-runs (or pre-existing data): an active portfolio already exists — reuse it.
      const overview = await api('GET', '/api/paper');
      portfolioId = overview.json?.portfolio?.id;
      if (!portfolioId) throw new Error(`portfolio create failed (${created.status}) and no active portfolio found`);
      portfolioName = overview.json?.portfolio?.name || portfolioName;
      return { portfolioId, reused: true, portfolioName };
    });

    await step('ui-portfolio', async () => {
      await page.goto('/dashboard/portfolio');
      // Loaded portfolio state renders metric cards; the portfolio name itself
      // only appears in the creation form (shown while no portfolio exists),
      // so assert the loaded-state surfaces.
      await page.waitForSelector('text=Total Value', { timeout: 25_000 });
      await page.waitForSelector('text=Cash', { timeout: 10_000 });
      await shot('04-portfolio.png');
      return { portfolioId, portfolioName };
    });

    await step('manual-trade', async () => {
      const result = await api('POST', '/api/paper/trades', {
        portfolioId,
        ticker: 'AAPL',
        side: 'buy',
        quantity: 10,
        price: 100,
        note: 'e2e smoke manual trade',
      });
      if (result.status !== 201) throw new Error(`trade status ${result.status}: ${JSON.stringify(result.json)}`);
      await page.reload();
      await page.waitForSelector('text=AAPL', { timeout: 20_000 });
      await shot('05-portfolio-trade.png');
      return { tradeId: result.json?.trade?.id ?? result.json?.id };
    });

    let watchlistItemId;
    await step('watchlist-add', async () => {
      const result = await api('POST', '/api/paper/watchlist', { ticker: 'MSFT', name: 'E2E watchlist fixture' });
      if (result.status !== 201 || !result.json?.item?.id) {
        throw new Error(`watchlist add status ${result.status}: ${JSON.stringify(result.json)}`);
      }
      watchlistItemId = result.json.item.id;
      await page.reload();
      await page.waitForSelector('text=MSFT', { timeout: 20_000 });
      await shot('06-watchlist-added.png');
      return { itemId: watchlistItemId };
    });

    await step('watchlist-remove', async () => {
      // Exercise the real UI removal path (no confirmation dialog by design).
      await page.locator('button[aria-label="Remove MSFT"]').click();
      const deadline = Date.now() + 20_000;
      while (Date.now() < deadline) {
        if ((await page.locator('text=MSFT').count()) === 0) break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if ((await page.locator('text=MSFT').count()) !== 0) throw new Error('MSFT still visible after removal');
      await shot('07-watchlist-removed.png');
      return { itemId: watchlistItemId, method: 'ui-button' };
    });

    console.log(JSON.stringify({ status: 'passed', steps, shotDir: SHOT_DIR }, null, 2));
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ status: 'failed', error: error.message, steps }, null, 2));
  process.exit(1);
});
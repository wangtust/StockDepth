// Domain unit tests: jobs page query builder — pagination cursor and the
// single-round-trip projection shape (pure SQL construction, no database).
import test from 'node:test';
import assert from 'node:assert/strict';

import { jobsPageQuery, JOB_PAGE_SIZE } from '@core/analysis/jobs-page-query';

// Drizzle 0.45 SQL objects carry queryChunks (StringChunk arrays, raw param
// values, nested SQL). Render them for structural assertions without a driver.
function render(query: unknown): { text: string; params: unknown[] } {
  const out = { text: '', params: [] as unknown[] };
  function walk(node: unknown): void {
    if (typeof node === 'number') { out.params.push(node); out.text += `$${out.params.length}`; return; }
    if (typeof node === 'string') { out.text += node; return; }
    if (Array.isArray(node)) { for (const item of node) walk(item); return; }
    if (node && typeof node === 'object') {
      const anyNode = node as Record<string, unknown>;
      if ('queryChunks' in anyNode) { walk(anyNode.queryChunks); return; }
      if ('value' in anyNode) {
        const value = anyNode.value;
        if (Array.isArray(value)) { for (const part of value) if (typeof part === 'string') out.text += part; return; }
        out.params.push(value); out.text += `$${out.params.length}`;
      }
    }
  }
  walk(query);
  return out;
}

test('JOB_PAGE_SIZE is the frozen page constant', () => {
  assert.equal(JOB_PAGE_SIZE, 20);
});

test('jobsPageQuery fetches one extra row to detect more pages', () => {
  const { text, params } = render(jobsPageQuery(42));
  assert.match(text, /order by id desc limit \$\d+/);
  assert.ok(params.includes(JOB_PAGE_SIZE + 1), 'limit must be page size + 1');
});

test('jobsPageQuery binds the user id everywhere it filters ownership', () => {
  const { params } = render(jobsPageQuery(42));
  // billing_accounts.credits, jobs page, reportCount and defaultReportKey.
  assert.equal(params.filter(value => value === 42).length, 4);
});

test('jobsPageQuery adds the id cursor only when a before value is given', () => {
  const without = render(jobsPageQuery(42));
  assert.ok(!without.text.includes('and id <'));
  assert.ok(!without.params.includes(100));

  const withCursor = render(jobsPageQuery(42, 100));
  assert.ok(withCursor.text.includes('and id <'));
  assert.ok(withCursor.params.includes(100), 'cursor bound as a parameter, never inlined');
  assert.ok(!withCursor.text.includes('100'), 'cursor value must not appear literally in SQL text');
});

test('jobsPageQuery keeps credentials, bodies and runner logs out of the projection', () => {
  const { text } = render(jobsPageQuery(42));
  for (const forbidden of ['content', 'raw_usage', 'error_message', 'worker_owner', 'encrypted_api_key', 'runner_log']) {
    assert.ok(!text.includes(forbidden), `projection must not expose ${forbidden}`);
  }
  for (const required of ['billing_accounts', 'analysis_pricing', 'llm_model_configs', 'analysis_jobs', 'analysis_reports', 'analysis_job_legacy_configs']) {
    assert.ok(text.includes(required), `projection must read ${required}`);
  }
  // Legacy evidence is display-only fallback, never an execution input.
  assert.ok(text.includes("evidence->>'quickModel'"));
});

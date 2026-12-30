// Fixture unit tests for the shared schema-table scanner (W4, 2026-12).
// Run directly: node scripts/tests/schema-tables.test.cjs
// Covers both schema layouts (legacy single file, W3 modular barrel) plus the
// mixed/transition case and the zero-table guard that prevents silent
// empty-inventory validation.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { extractTableNames, collectSchemaTableNames } = require('../lib/schema-tables.cjs');

function makeTemp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'schema-tables-'));
}

test('extractTableNames handles single-line, multi-line and both quote styles', () => {
  const source = [
    "export const users = pgTable('users', {",
    "export const jobs = pgTable(",
    "  'analysis_jobs', {",
    "export const prices = pgTable(\"daily_prices\", {",
    "// pgTable('commented_out') inside a comment still matches text scans",
  ].join('\n');
  assert.deepEqual(extractTableNames(source), ['users', 'analysis_jobs', 'daily_prices', 'commented_out']);
});

test('legacy single-file layout scans schema.ts', () => {
  const dir = makeTemp();
  fs.writeFileSync(path.join(dir, 'schema.ts'), [
    "export const users = pgTable('users', {",
    "export const jobs = pgTable(",
    "  'analysis_jobs', {",
  ].join('\n'));
  assert.deepEqual(collectSchemaTableNames(dir), ['users', 'analysis_jobs']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('modular barrel layout merges schema/*.ts (recursively)', () => {
  const dir = makeTemp();
  fs.writeFileSync(path.join(dir, 'schema.ts'),
    "export * from './schema/users-billing';\nexport * from './schema/analysis';\n");
  fs.mkdirSync(path.join(dir, 'schema'));
  fs.writeFileSync(path.join(dir, 'schema', 'analysis.ts'), "export const jobs = pgTable('analysis_jobs', {});\n");
  fs.mkdirSync(path.join(dir, 'schema', 'nested'));
  fs.writeFileSync(path.join(dir, 'schema', 'nested', 'deep.ts'), "export const extra = pgTable('nested_table', {});\n");
  fs.writeFileSync(path.join(dir, 'schema', 'relations.ts'), '// relations aggregate tables; no pgTable here\n');
  fs.writeFileSync(path.join(dir, 'schema', 'users-billing.ts'),
    "export const users = pgTable('users', {});\nexport const credits = pgTable('credit_transactions', {});\n");
  assert.deepEqual(collectSchemaTableNames(dir).sort(),
    ['analysis_jobs', 'credit_transactions', 'nested_table', 'users']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('mixed layout de-duplicates in first-seen order', () => {
  const dir = makeTemp();
  fs.writeFileSync(path.join(dir, 'schema.ts'), "export const users = pgTable('users', {});\n");
  fs.mkdirSync(path.join(dir, 'schema'));
  fs.writeFileSync(path.join(dir, 'schema', 'users-billing.ts'),
    "export const users = pgTable('users', {});\nexport const extra = pgTable('signup_email_limits', {});\n");
  assert.deepEqual(collectSchemaTableNames(dir), ['users', 'signup_email_limits']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('empty scan throws instead of passing silently', () => {
  const dir = makeTemp();
  fs.writeFileSync(path.join(dir, 'schema.ts'), '// barrel or stub without table definitions\n');
  assert.throws(() => collectSchemaTableNames(dir), /no pgTable definitions/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('missing schema source throws', () => {
  const dir = makeTemp();
  assert.throws(() => collectSchemaTableNames(dir), /Schema source not found/);
  fs.rmSync(dir, { recursive: true, force: true });
});
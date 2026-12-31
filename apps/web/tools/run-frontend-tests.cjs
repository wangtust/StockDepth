#!/usr/bin/env node
// W1 local runner for the frozen frontend CI suites (scripts/tests/frontend-*.cjs).
//
// Why this exists: scripts/ci/test-frontend.cjs wraps the suites with a
// clean-checkout gate (Node 22 only, no root .env). Worker worktrees run
// Node 24 with a required .env, and scripts/ is owned by W4, so we invoke
// the underlying suites directly with the same arguments the wrapper uses
// (`after` mode). See docs/refactor/notes/w1-audit.md §1.3.
//
// Chromium system libraries: playwright's chromium needs libnspr4/libnss3
// etc. On this host they live outside the default loader path; point
// CHROME_LIB_DIR at an extracted directory if chrome fails to launch.
'use strict';
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const root = path.resolve(__dirname, '../../..');
const output = process.env.FRONTEND_TEST_OUTPUT || '/tmp/opencode/w1-frontend-test-output';
fs.mkdirSync(output, { recursive: true });

const SUITES = [
  'frontend-admin-forms-stage4.cjs',
  'frontend-admin-interactions-stage4.cjs',
  'frontend-admin-model-save-stage2.cjs',
  'frontend-admin-navigation-stage3.cjs',
  'frontend-admin-race-stage4.cjs',
  'frontend-admin-report-stage3.cjs',
  'frontend-admin-stage3.cjs',
  'frontend-coordinator-admin-extra-stage3.cjs',
  'frontend-coordinator-interactions-stage4.cjs',
  'frontend-coordinator-stage3.cjs',
  'frontend-experience-interactions-stage4.cjs',
  'frontend-experience-pages-stage4.cjs',
  'frontend-experience-stage4.cjs'
];

const only = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
const suites = only.length ? SUITES.filter((name) => only.some((arg) => name.includes(arg))) : SUITES;
if (!suites.length) {
  console.error('No suites matched:', only.join(', '));
  process.exit(2);
}

// Chromium system libraries: playwright's chromium needs libnspr4/libnss3
// etc. On this host they live outside the default loader path; point
// CHROME_LIB_DIR at an extracted directory if chrome fails to launch.
// Prepend to any existing LD_LIBRARY_PATH (suites hang forever without a
// working browser, so this must win over inherited values).
const libDir = process.env.CHROME_LIB_DIR || '/tmp/opencode/w4-setup/chrome-libs/root/usr/lib/x86_64-linux-gnu';

const results = [];
for (const suite of suites) {
  const started = Date.now();
  process.stdout.write(`\n=== ${suite} ===\n`);
  // Each suite treats FRONTEND_TEST_OUTPUT as its own directory (the CI
  // wrapper does the same per-suite join), so give every suite a fresh dir.
  const suiteOutput = path.join(output, suite.replace(/\.cjs$/, ''));
  fs.mkdirSync(suiteOutput, { recursive: true });
  const env = {
    ...process.env,
    FRONTEND_TEST_OUTPUT: suiteOutput,
    LD_LIBRARY_PATH: fs.existsSync(libDir)
      ? (process.env.LD_LIBRARY_PATH ? `${libDir}:${process.env.LD_LIBRARY_PATH}` : libDir)
      : process.env.LD_LIBRARY_PATH
  };
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/tests', suite), 'after'], {
    cwd: root,
    stdio: 'inherit',
    env,
    timeout: 600000
  });
  const ok = result.status === 0;
  results.push({ suite, ok, seconds: Math.round((Date.now() - started) / 1000) });
  if (!ok) break;
}

console.log('\n=== summary ===');
for (const item of results) {
  console.log(`${item.ok ? 'PASS' : 'FAIL'} ${item.suite} (${item.seconds}s)`);
}
const failed = results.filter((item) => !item.ok);
process.exit(failed.length ? 1 : 0);

// StockDepth root ESLint flat config (W4, 2026-12 refactor).
// Proposal: docs/refactor/notes/w4-lint-proposal.md
//
// Ratchet model: every rule below is 'warn'; the root `lint` script caps the
// total with --max-warnings <BASELINE>. New violations fail CI; fixing
// violations lowers the cap (never raise it). When the baseline reaches 0,
// severities get promoted to 'error' in a single chore commit.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import next from '@next/eslint-plugin-next';
import globals from 'globals';

// Lint scope: the four TypeScript packages only. scripts/** (legacy CJS CI
// tooling) and apps/api (Python) are deliberate follow-ups, not noise now.
const TS_PACKAGES = [
  'apps/web/**/*.{ts,tsx}',
  'apps/backend/**/*.{ts,tsx}',
  'apps/workers/**/*.{ts,tsx}',
  'packages/core/**/*.{ts,tsx}',
];

const nextRuleNames = Object.keys(next.configs.recommended.rules);
const toWarn = (names) => Object.fromEntries(names.map((name) => [name, 'warn']));

const tsRecommendedRuleNames = [
  ...Object.keys(js.configs.recommended.rules ?? {}),
  ...tseslint.configs.recommended.flatMap((config) => Object.keys(config.rules ?? {})),
];

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/.next-dev/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      'var/**',
      'apps/web/public/**',
      'apps/web/lib/db/migrations/**',
      '**/*.d.ts',
    ],
  },
  {
    files: TS_PACKAGES,
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    // Ratchet: recommended severities are demoted to warn so the
    // --max-warnings budget expresses the measured baseline.
    rules: {
      ...toWarn(tsRecommendedRuleNames),
      // typescript-eslint guidance: the base rule false-positives on
      // type-space identifiers (RequestInit, ResponseInit, NodeJS, UMD React)
      // that the TypeScript compiler already checks.
      'no-undef': 'off',
      // The TS-aware variant (@typescript-eslint/no-unused-vars, kept on)
      // supersedes the base rule; running both double-reports and misflags
      // type-only usage in .ts/.tsx files.
      'no-unused-vars': 'off',
    },
  },
  {
    // apps/web is a Next.js app: core-web-vitals rules on top of the base set.
    files: ['apps/web/**/*.{ts,tsx}'],
    ...next.flatConfig.coreWebVitals,
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser },
    },
    rules: {
      ...toWarn(nextRuleNames),
      // App-router project: the rule assumes a pages/ directory to cross-check
      // <a href> targets against, which does not exist here.
      '@next/next/no-html-link-for-pages': 'off',
    },
  },
);
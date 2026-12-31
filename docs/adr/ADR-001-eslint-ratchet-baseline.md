# ADR-001: ESLint ratchet baseline instead of immediate enforcement

- Status: Accepted (2026-12-31)
- Deciders: W4 (platform quality), approved in direction by supervisor
- Scope: `eslint.config.mjs`, root `package.json` `lint` script, `.github/workflows/ci.yml`

## Context

The repository had no linter. Introducing one with `error` severities over a
mature codebase (≈190 TS files across four packages) would either block every
PR until hundreds of historical violations are fixed at once, or force a
whole-tree formatting/fix commit — both forbidden by the refactor's
"no giant diffs, existing CI stays green" rules (CONTRACTS §8 leaves the
ratchet strategy to W4's proposal).

## Decision

1. Single root flat config (`eslint.config.mjs`) covering the four TypeScript
   packages: `@eslint/js` recommended + `typescript-eslint` recommended +
   `@next/eslint-plugin-next` core-web-vitals for `apps/web`.
2. All rules run at **warn** severity; the root `lint` script caps the total
   with `--max-warnings <BASELINE>` (recorded baseline: **48**). New
   violations push the count above the cap and fail CI; fixing violations
   lowers the cap. The number only ever goes down.
3. Base `no-undef` and `no-unused-vars` are off for TS files (the
   TS-aware variants and the compiler already cover them; the base rules
   double-report and misflag type-space usage). The pages-router-specific
   `@next/next/no-html-link-for-pages` is off for the app-router web app.
4. Scope excludes `scripts/**` (legacy CJS) and `apps/api` (Python) initially;
   extension paths are listed in the proposal doc.
5. Dependencies pinned: eslint 9.39.5 (maintenance line, not the new 10.x),
   typescript-eslint 8.79.0, `@next/eslint-plugin-next` **15.5.28** — exactly
   matching `next`. The unscoped `eslint-plugin-next` package is a
   0.0.0 placeholder in the registry and must not be installed (supply-chain
   caution).
6. Prettier is **not** introduced (avoids whole-tree reformat; supervisor
   decision reserved).

## Consequences

- CI gets a fast (~4s) lint job wired into the required gate; adoption cost
  per developer is zero (no new editor setup beyond the standard ESLint
  integration).
- The baseline number is debt made visible and monotonically decreasing; when
  it reaches 0, severities are promoted to `error` in one chore commit.
- Two auto-fixable `prefer-const` violations sit in `apps/web` (W1 ownership);
  owners ratchet the cap down as they fix their packages' items.
- Risk: a package could "fix" violations by loosening rules inline — the
  ratchet cap plus supervisor inspection of config diffs is the mitigation.
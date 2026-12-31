# ADR-003: CI script runtime gates (Node 22, clean checkout) and local reproduction

- Status: Accepted (2026-12-31) — records the current constraint and the
  approved local reproduction procedure; long-term relaxation is a deliberate
  future decision, not a default.
- Deciders: supervisor (approval round 1/2), W4 (documentation)
- Scope: `scripts/ci/runtime.cjs`, `scripts/ci/build-web.cjs`,
  `scripts/ci/test-python.py`, developer machines

## Context

Several existing CI scripts enforce hard runtime gates:

- `runtime.cjs cleanCheckout()` / `build-web.cjs`: Node **exactly 22**
  (`process.versions.node` major check) and **no `.env` / `.env.*` files** in
  the repo root, `apps/web`, or `apps/workers` (`.env.example` allowed).
- `test-python.py` / `env-check.py` / `env-install.py`: Python **exactly 3.11**
  (and `env-install.py` also demands the clean checkout plus no existing
  `.env`).

The gates exist so CI reproduces the published workflow exactly (locked
runtimes, no ambient credentials leaking into "clean" test runs). But worker
machines legitimately run newer Node (v24 here, per the refactor plan's
"ignore engines warning") and **must** hold a root `.env` (each worker's DB
URL and service credentials). Running the scripts as-is therefore fails on
environment, not code.

## Decision

Keep the gates as-is (they are part of the frozen CI surface; loosening them
would change what CI guarantees) and standardize a **local reproduction
procedure** that satisfies them without touching the scripts:

1. Runtimes: conda-forge Python 3.11 env (`sd311`, hash-locked deps from
   `apps/api/requirements-ci.lock`) and Node 22 (official tarball; the conda
   node22 route failed on this host with a pkgs-cache `.partial` rename error)
   placed at the front of `PATH`.
2. `.env`: moved **outside the repository** for the duration of a run and
   restored via `trap` — the hold file must not live in the tree, because
   `.env.baseline-hold` itself matches the `.env.*` clean-checkout pattern
   (learned the hard way; documented in `docs/refactor/notes/w4-baseline.md`).
3. Host gaps that the scripts assume away (missing Chromium system libs, no
   root apt, no Docker) are bridged in user space: deb extraction +
   `FRONTEND_CHROMIUM` wrapper for the browser suites; the conda PG16
   facility (ADR-002) for integration.

## Consequences

- Baseline runs stay faithful to CI semantics; every W4 baseline result in
  `docs/refactor/notes/w4-baseline.md` was produced this way.
- The procedure is machine-specific glue (documented, reproducible), not a
  repo change — zero risk to other workers' gates.
- Cost: new contributors on non-22 Node need the same setup. If this becomes
  painful, the conservative evolution is a repo-provided `scripts/ci/local-env.sh`
  that assembles the PATH/holds automatically — deliberately **not** done now
  to keep the frozen scripts untouched.
# ADR-002: Userland conda PostgreSQL 16 for CI integration tests

- Status: Accepted (2026-12-31, supervisor-directed)
- Deciders: supervisor (direction), W4 (implementation)
- Scope: `scripts/ci/pg16-local.sh`, `docs/refactor/notes/w4-ci-pg.md`, CI_POSTGRES_URL consumers (W2/W3)

## Context

`scripts/ci/test-integration.cjs` hard-asserts its `CI_POSTGRES_URL`: user
`stockdepth_ci`, database `stockdepth_ci_admin`, PostgreSQL ≥16 <17, explicit
non-5432 port — it creates and drops disposable suite databases on that
server. Worker scratch databases (`joe@stockdepth_wN` via the dev tunnel)
cannot satisfy those asserts, and writing to any remote cluster outside the
worker scratch DB is a red line. Docker would have been the natural host for
a disposable `postgres:16` container, but the Docker daemon socket is not
accessible to the dev user (no docker group, no passwordless sudo).

## Decision

Run a **userland PostgreSQL 16 from conda-forge** (`sdpg16` env) as the shared
CI facility on this machine:

- Listen `127.0.0.1:25432` only; role `stockdepth_ci` (superuser on this
  disposable instance), password `ci-disposable-password` (matches the repo's
  GitHub Actions container convention), database `stockdepth_ci_admin`,
  `scram-sha-256` host auth.
- Data/logs/socket under `~/.cache/stockdepth-ci-tools/` — stable across
  sessions, outside any worktree and outside the conda env (env rebuilds never
  touch data).
- Managed by the idempotent `scripts/ci/pg16-local.sh`
  (`start` skips when healthy; `stop`/`status`/`restart`/`url`): healthy-skip
  start, fresh `initdb` path verified in isolation, provisioning (password,
  database) re-runnable.
- The CI scripts themselves are **not** modified — the facility satisfies the
  frozen asserts natively (CONTRACTS §4 convention, supervisor main be81a50).

## Consequences

- W2/W3/W4 can all run `test-integration.cjs` (and stage suites) against one
  known-good PG16; verified 11/11 suites end-to-end on 2026-12-31.
- The instance is test-only: application databases must never point at it, and
  it must never forward to any remote cluster. Stray suite databases are
  dropped by the suites; worst case is a full data-dir rebuild (`stop`, delete
  `pgdata/`, `start`).
- No system-level autostart: after a machine reboot the facility must be
  started again (`scripts/ci/pg16-local.sh start`). A systemd/user service is
  a possible future improvement if the supervisor wants persistence.
- Earlier ad-hoc cluster (session scratch dir, trust auth) was migrated to the
  stable location and scram auth on 2026-12-31; wrong passwords are rejected
  (verified both directions).
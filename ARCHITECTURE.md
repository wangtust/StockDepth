# StockDepth Architecture

StockDepth is a multi-agent stock research and paper-trading platform. The
codebase is a pnpm monorepo split into a **frontend** (Next.js), a **backend
API service** (Node/Hono), an **analysis engine** (Python), and **background
workers** (TypeScript), sharing one domain layer (`packages/core`) and one
PostgreSQL database.

This document is the current architecture reference. Historical round notes
live under `docs/` (background only); the 2026-12 refactor's binding
constraints are `docs/refactor/2026-12-plan.md` and
`docs/refactor/CONTRACTS.md`. Operational procedures live in
[`docs/runbook.md`](docs/runbook.md); key decisions are recorded in
[`docs/adr/`](docs/adr/).

## 1. Services

```mermaid
flowchart LR
    Browser[Browser] -->|same-origin /api/*| Web[Frontend · Next.js :3000]
    Web -->|rewrites proxy + server actions| Backend[Backend API · Node/Hono :8009]
    Web -->|SSR server components fetch| Backend
    Backend --> Core[packages/core domain layer]
    Workers[Workers · analysis / market / paper] --> Core
    Core --> DB[(PostgreSQL — also the job queue)]
    Workers -->|POST /api/start · poll /api/run| Engine[Analysis engine · Python :8008]
    Engine --> Providers[Model providers · rate-limited]
    Engine --> DataVendors[Market/news adapters]
    Engine --> Files[Report & checkpoint files · ~/.stockdepth]
    Workers -->|sync reports / decisions / usage| DB
```

| Service | Directory | Runtime | Default port | Responsibility |
| --- | --- | --- | --- | --- |
| Frontend | `apps/web` | Next.js 15 (App Router) | 3000 | UI, server-rendered pages, same-origin `/api/*` rewrite proxy, session middleware, admin pages |
| Backend | `apps/backend` | Node + Hono | 8009 (`BACKEND_HOST`/`BACKEND_PORT`) | REST API, auth/session, admin mutations, Stripe, all database writes |
| Analysis engine | `apps/api` | Python 3.11 (stdlib HTTP) | 8008 (`STOCKDEPTH_WEB_HOST`/`STOCKDEPTH_WEB_PORT`) | Agent workflow execution, model calls, checkpoints, report/usage persistence |
| Workers | `apps/workers` | tsx (Node 22) | – (no listen port) | Claim DB queue jobs: analysis orchestration, market sync, paper trading |
| Core | `packages/core` | shared TS | – | Drizzle schema/client, domain logic, security helpers shared by backend and workers |

The frontend never talks to PostgreSQL directly: pages and server actions
reach the backend over HTTP (`apps/web/lib/backend/server-api.ts`), and client
components call same-origin `/api/*` which Next rewrites to the backend
(`apps/web/next.config.ts`). The backend owns the database through
`packages/core`.

## 2. Request paths

1. **Static page** – browser → Next renders a server component; the page
   forwards the session cookie to the backend (`backendFetch`) and renders the
   JSON it receives.
2. **Client data** – browser `fetch('/api/...')` → Next rewrite → backend →
   core → PostgreSQL. Cookies stay same-origin, so the session cookie flows
   unchanged.
3. **Server actions** – forms submit server actions; the actions are thin
   proxies that forward `FormData`/JSON to backend endpoints and revalidate
   Next routes on success. All validation and mutation logic lives in the
   backend. Admin writes follow this pattern (`apps/web/app/admin/actions.ts`).
4. **Analysis queue** – the analysis worker claims a job row (SKIP LOCKED),
   POSTs `/api/start` to the engine (fire-once, no replay), then polls
   `/api/run/status` (cheap) and `/api/run` (full, on `report_version`
   change). The engine spawns `analysis_runner.py` per run, streams reports to
   disk, and the worker persists reports/decisions/usage back to the database.
   The engine's `RunnerRegistry` guarantees at most one runner process per job
   key (durable `runner_exit.json` marker), so run-scoped files (`usage.json`,
   reports, checkpoints) have a single writer by construction — no file locks
   (audit finding F10). Wire shapes are frozen (CONTRACTS §2); the inventory
   is documented in `docs/refactor/notes/w4-python-audit.md` §2.
5. **Model probe** – the backend spawns `python -m stockdepth.api.model_probe`
   (stdin JSON → `STOCKDEPTH_PROBE_RESULT=` stdout line) for the admin
   "test model" action; 35s caller-side kill, 25s probe timeout.

## 3. Auth and sessions

- Sessions are HS256 JWTs in an `HttpOnly` `session` cookie, signed with
  `AUTH_SECRET` (shared by frontend and backend).
- The frontend middleware verifies the token locally and reads the `role`
  claim for route gating; tokens minted before the role claim existed fall
  back to one backend session lookup.
- The backend is the authority on user status and role for every API call;
  revoked or disabled users are rejected server-side even if their cookie is
  still valid.
- The engine (`:8008`) uses HTTP Basic (`STOCKDEPTH_WEB_USERNAME/PASSWORD`),
  separate from website accounts; workers present `STOCKDEPTH_API_*`. An empty
  engine password disables engine auth — never deploy that way.
- Model API keys are stored encrypted (AES-256-GCM, `sdkey:` envelopes) and
  decrypted only inside the backend and workers using
  `STOCKDEPTH_MODEL_KEYRING`/`STOCKDEPTH_MODEL_KEY_ID`.

## 4. Data model overview

PostgreSQL is the single source of truth and the persistent job queue. Schema:
`packages/core/src/db/schema.ts` — since the 2026-12 refactor a barrel over
domain modules in `packages/core/src/db/schema/` (users-billing, analysis,
market, paper, platform, relations); the named-export surface is frozen
(CONTRACTS §3). Migrations: Drizzle, `apps/web/lib/db/migrations`
(0000–0048 at baseline; new migrations are additive only, from 0049).

The 32 application tables by domain:

| Domain (schema module) | Tables |
| --- | --- |
| users-billing (4) | users, billing_accounts, credit_transactions, activity_logs |
| analysis (11) | analysis_jobs, analysis_reports, analysis_decisions, analysis_job_resumptions, analysis_retry_schedule, analysis_job_legacy_configs, analysis_worker_settings, analysis_pricing, analysis_model_calls, llm_model_configs, llm_model_config_versions |
| market (6) | instruments, instrument_sources, price_snapshots, daily_prices, market_sync_state, market_sync_runs |
| paper (8) | watchlist_items, paper_portfolios, paper_positions, paper_trades, paper_trade_requests, paper_trade_decisions, paper_analysis_runs, paper_model_calls |
| platform (3) | admin_audit_logs, signup_email_verifications, signup_email_limits |

Conventions (see `docs/design/database-v2.md` for the full design): money is
`cents` (BigInt-safe integers, BigInt intermediate math); immutable model
config versions pin execution identity; the queue uses lease columns with
`SKIP LOCKED` claiming; trigger-maintained `updated_at` and credit-check
triggers are part of the frozen semantics. Detailed per-table design is in
`docs/design/database-v2.md`; ER sketch in `docs/database-er.mmd`.

## 5. Ports and environment

All services read the root `.env` (one file, mode 600, never committed).

| Variable | Used by | Purpose |
| --- | --- | --- |
| `POSTGRES_URL` | backend, workers, engine (indirect), scripts | database connection |
| `AUTH_SECRET` | frontend, backend | session JWT signing |
| `BASE_URL` | frontend, backend | public origin (cookies, Stripe) |
| `STOCKDEPTH_BACKEND_URL` | frontend | backend base for rewrites/proxy (default `http://127.0.0.1:8009`) |
| `BACKEND_PORT` / `BACKEND_HOST` | backend | listen address (default `127.0.0.1:8009`) |
| `STOCKDEPTH_API_URL` | workers, backend | engine base URL (default `http://127.0.0.1:8008`) |
| `STOCKDEPTH_WEB_HOST/PORT` | engine | listen address (default `127.0.0.1:8008`, loopback-only since W4 F11; containers/remote deployments set `STOCKDEPTH_WEB_HOST=0.0.0.0` explicitly — the Dockerfile does) |
| `STOCKDEPTH_WEB_USERNAME/PASSWORD`, `STOCKDEPTH_API_USERNAME/PASSWORD` | engine, workers | engine Basic auth |
| `STOCKDEPTH_RUNTIME_BIN` | `bin/stockdepth`, backend probes | runtime bin dir (python/node/pnpm/tsx) |
| `STOCKDEPTH_MODEL_KEY_ID` / `STOCKDEPTH_MODEL_KEYRING` | backend, workers | model key encryption material |
| `STOCKDEPTH_RESULTS_DIR` / `STOCKDEPTH_CACHE_DIR` / `STOCKDEPTH_MEMORY_LOG_PATH` | engine, runner | run outputs, checkpoints, memory log (default `~/.stockdepth/...`) |
| `ANALYSIS_WORKER_*` | analysis worker | poll/run/stall/hard timeouts, `ANALYSIS_WORKER_MOCK` |
| `STOCKDEPTH_PROVIDER_*_RPM`, `STOCKDEPTH_MODEL_MAX_RETRIES`, `STOCKDEPTH_ANALYST_CONCURRENCY`, `STOCKDEPTH_MAX_TOOL_ROUNDS` | engine | rate limits and run budgets (validated at startup — `apps/api/stockdepth/runtime_env.py`) |
| `MARKET_*` | market worker | sync batch/concurrency/poll limits |
| `SMTP_*`, `EMAIL_SENDER` | backend | registration verification email |
| `STRIPE_*` | backend | payments |
| `DATABASE_SYNC_*` | `bin/sync-database` | optional daily mirror to a dedicated backup DB |

**Parallel dev allocations** (2026-12 refactor, plan §6): each worker gets its
own database (`stockdepth_wN` via a local tunnel `127.0.0.1:15432` → remote
`5432`) and port band — supervisor 3100/8100/8108, W1 3101/8101, W2 8102
(web 3102), W4 3104/8104/8109. CI integration tests use a separate local
PostgreSQL 16 facility (`127.0.0.1:25432`, `scripts/ci/pg16-local.sh`,
role `stockdepth_ci`), never an application database.

## 6. Running and deployment

```bash
# local development
pnpm --dir apps/backend dev        # backend  :8009
pnpm --dir apps/web dev            # frontend :3000 (proxies /api/*)
tsx apps/workers/src/analysis-worker.ts    # workers / engine per role

# managed stack (single host; fresh or journaled database)
./bin/stockdepth build
./bin/stockdepth start api web analysis market paper
./bin/stockdepth status api web analysis market paper
```

`bin/stockdepth` (→ `scripts/manage.py`) requires `STOCKDEPTH_RUNTIME_BIN`,
runs `scripts/initialize-database.cjs` (advisory-locked migrations + schema
verification + initial admin) before `start`, tracks PIDs in `var/`, logs to
`var/<service>.log`, and probes the engine's readiness on `:8008`.

> Legacy databases created before the Drizzle journal existed have no
> `__drizzle_migrations` table; `bin/stockdepth start` refuses to guess and
> exits. Start the services manually or baseline the journal deliberately.

Production: systemd unit templates in `deploy/systemd/` (analysis worker,
daily database sync timer); the engine additionally ships `apps/api/Dockerfile`
(python:3.11-slim). Backup/rollback/tunnel operations: [`docs/runbook.md`](docs/runbook.md).

## 7. Tests and quality gates

| Gate | Command | Notes |
| --- | --- | --- |
| Types | `pnpm check:all` | web/workers/backend `tsc --noEmit` |
| Lint ratchet | `pnpm lint` | ESLint flat config, `--max-warnings` baseline (ADR-001); new violations fail |
| Python engine | `scripts/ci/test-python.py` | 399 offline tests (sd311 runtime; no network) |
| Frontend suites | `scripts/ci/test-frontend.cjs` | 13 CDP suites against esbuild-bundled real pages |
| Security regression | `scripts/ci/test-security.cjs` | key encryption, admin init, worker retry semantics |
| DB integration | `scripts/ci/test-integration.cjs` | 11 suites; requires the CI PG16 facility (`CI_POSTGRES_URL`) |
| Production build | `scripts/ci/build-web.cjs` | clean-checkout `next build` |
| E2E smoke | `scripts/ci/e2e-smoke.*` | see runbook §6 (added in the 2026-12 refactor) |

CI workflows: `.github/workflows/ci.yml` (types/lint/python/frontend/build/
integration/security/dependencies/secrets) + `integration.yml`,
`phase0-audit.yml`, `phase1-reproducibility.yml`. The CI scripts hard-require
Node 22 and a clean checkout without `.env` files — local reproduction needs
the runtime workarounds documented in `docs/refactor/notes/w4-baseline.md`
and ADR-003.

## 8. Troubleshooting

- **Database unreachable**: the dev tunnel `127.0.0.1:15432` is supervisor-
  maintained with a watchdog. Retry; if still down, report BLOCKED-db and keep
  working on non-DB tasks. Runbook §5 covers tunnel checks.
- **Engine readiness**: `bin/stockdepth start` probes `http://127.0.0.1:8008`
  (an auth challenge counts as "listening"). Check `var/api.log`; engine
  startup now fails fast with named invalid env vars (ADR-004/F5).
- **Analysis jobs stuck**: check `analysis_jobs.external_status`/`external_pid`
  and `var/analysis.log`; the engine's `web_runner.log` tail (surfaced via
  `/api/run/status` on failure) carries the failure marker and category.
- **Schema verification failures** ("数据库结构不完整，缺少表…"): the table
  inventory is scanned from schema sources (single file or modular barrel,
  ADR-005); a zero-table scan is treated as a broken checkout and fails loudly.
- **Model key errors**: missing `STOCKDEPTH_MODEL_KEYRING` material blocks
  encrypted reads/writes before any provider call; rotate per README §Keys.
- **Rate limits / quota**: engine classifies failures (quota / rate_limit /
  upstream / validation / internal); quota-exhausted models become unavailable
  in Admin → Models and can be tested/restored after replenishing.

More detail and decision rationale: `docs/adr/`, `docs/runbook.md`,
`docs/refactor/notes/w4-*.md`.
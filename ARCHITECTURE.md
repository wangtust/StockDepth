# StockDepth Architecture

StockDepth is a multi-agent stock research and paper-trading platform. The
codebase is split into a **frontend** (Next.js), a **backend API service**
(Node.js), an **analysis engine** (Python), and **background workers**
(TypeScript), sharing one domain layer (`packages/core`) and one PostgreSQL
database.

```mermaid
flowchart LR
    Browser[Browser] -->|same-origin /api/*| Web[Frontend · Next.js :3000]
    Web -->|rewrites proxy + server actions| Backend[Backend API · Node/Hono :8009]
    Web -->|SSR server components fetch| Backend
    Backend --> Core[packages/core domain layer]
    Workers[Workers · analysis / market / paper] --> Core
    Core --> DB[(PostgreSQL)]
    Workers --> Engine[Analysis engine · Python FastAPI :8008]
    Engine --> Providers[Model providers]
    Engine --> Files[Report & checkpoint files]
    Workers -->|sync reports / decisions| DB
```

## Services

| Service | Directory | Runtime | Port | Responsibility |
| --- | --- | --- | --- | --- |
| Frontend | `apps/web` | Next.js 15 | 3000 | UI, server-rendered pages, same-origin `/api/*` proxy, session middleware |
| Backend | `apps/backend` | Node + Hono | 8009 | REST API, auth/session, admin mutations, Stripe, all DB writes |
| Analysis engine | `apps/api` | Python 3.11 | 8008 | Agent workflow, model calls, checkpoints |
| Workers | `apps/workers` | tsx (Node 22) | – | Claim jobs from the DB queue; analysis, market sync, paper trading |
| Core | `packages/core` | shared TS | – | DB schema/client, domain logic shared by backend and workers |

The frontend never talks to PostgreSQL directly: pages and server actions
reach the backend over HTTP (`apps/web/lib/backend/server-api.ts`), and client
components call same-origin `/api/*` which Next rewrites to the backend
(`apps/web/next.config.ts`). The backend owns the database through
`packages/core`.

## Request paths

1. **Static page** – browser → Next renders a server component; the page
   forwards the session cookie to the backend (`backendFetch`) and renders the
   JSON it receives.
2. **Client data** – browser `fetch('/api/...')` → Next rewrite → backend →
   core → PostgreSQL. Cookies stay same-origin, so the session cookie flows
   unchanged.
3. **Server actions** – forms still submit server actions; the actions are thin
   proxies that forward `FormData`/JSON to backend endpoints and revalidate
   Next routes on success. All validation and mutation logic lives in the
   backend.

## Auth and sessions

- Sessions are HS256 JWTs in an `HttpOnly` `session` cookie, signed with
  `AUTH_SECRET` (shared by frontend and backend).
- The frontend middleware verifies the token locally and reads the `role`
  claim for route gating; tokens minted before the role claim existed fall back
  to one backend session lookup.
- The backend is the authority on user status and role for every API call;
  revoked or disabled users are rejected server-side even if their cookie is
  still valid.

## Database

PostgreSQL is the single source of truth and the persistent job queue. The
schema lives in `packages/core/src/db/schema.ts` with Drizzle migrations in
`apps/web/lib/db/migrations`. Model API keys are stored encrypted
(AES-256-GCM, `sdkey:` envelopes) and decrypted only inside the backend and
workers using `STOCKDEPTH_MODEL_KEYRING`.

## Environment

All services read the root `.env`. Key variables:

| Variable | Used by | Purpose |
| --- | --- | --- |
| `POSTGRES_URL` | backend, workers, engine | database connection |
| `AUTH_SECRET` | frontend, backend | session JWT signing |
| `BASE_URL` | frontend, backend | public origin (cookies, Stripe) |
| `STOCKDEPTH_BACKEND_URL` | frontend | backend base for rewrites/proxy (default `http://127.0.0.1:8009`) |
| `BACKEND_PORT` / `BACKEND_HOST` | backend | listen address (default `127.0.0.1:8009`) |
| `STOCKDEPTH_RUNTIME_BIN` | `bin/stockdepth` | runtime bin dir (python/node/pnpm/tsx) |
| `STOCKDEPTH_MODEL_KEYRING` / `STOCKDEPTH_MODEL_KEY_ID` | backend, workers | model key encryption material |
| `STRIPE_*` | backend | payments |

## Running

```bash
# local development
pnpm --dir apps/backend dev        # backend  :8009
pnpm --dir apps/web dev            # frontend :3000 (proxies /api/*)

# workers / engine (conda or any runtime with tsx / python)
tsx apps/workers/src/market-worker.ts
...

# managed stack (fresh database only; requires the drizzle migration journal)
./bin/stockdepth start api backend web analysis market paper
```

> Legacy databases created before the Drizzle journal existed have no
> `__drizzle_migrations` table; `bin/stockdepth start` refuses to guess and
> exits. Start the services manually (commands above) or baseline the journal
> deliberately.

## Tests

- `scripts/ci/test-frontend.cjs` – 13 component/SSR suites (esbuild bundles of
  real pages + headless Chromium + synthetic fixtures; no database).
- `scripts/ci/build-web.cjs` – production build of the frontend.
- `scripts/ci/test-security.cjs`, `test-integration.cjs` – backend security and
  database integration suites.
- `pnpm --dir apps/<pkg> exec tsc --noEmit` – per-package type checks.

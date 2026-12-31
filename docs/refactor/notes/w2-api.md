# StockDepth Backend API Reference (W2)

Human-readable guide to the `apps/backend` REST API. The exhaustive machine-readable
contract is **`apps/backend/openapi.yaml`** (OpenAPI 3.1, all 58 frozen endpoints +
the additive readiness probe). This document summarises conventions and the endpoint
map; it is intended for archiving to `docs/api.md` at integration (W4/supervisor).

Backend: Node + Hono, default `http://127.0.0.1:8009` (`BACKEND_PORT`/`BACKEND_HOST`).
The frontend reaches it via same-origin `/api/*` rewrites; the backend owns the
database through `packages/core`.

## 1. Frozen wire conventions (CONTRACTS §1)

- **Error shape** — every error is `{ "error": string }` + HTTP status. Optional
  additive `code` / `details` may appear; clients must tolerate their absence.
  Error text never leaks stack traces, paths, SQL, or keys.
- **Status semantics** — `400` invalid input · `401` unauthenticated · `403` not
  permitted · `404` not found · `409` conflict · `422` out-of-range monetary value ·
  `429` rate limited · `5xx` internal.
- **Request id** — every response carries `x-request-id` (a safe inbound value is
  echoed verbatim; otherwise a UUID is minted). Unsafe/oversized inbound values are
  replaced (log-injection defense).
- **Auth** — HS256 JWT `session` HttpOnly cookie (`AUTH_SECRET` shared with the
  frontend; `SameSite=lax`). The backend is authoritative on user status/role for
  every API call (revoked/disabled/deleted users are rejected server-side).
- **CSRF** — `ensureTrustedOrigin` guards session/mail endpoints (sign-in, sign-up,
  visibility). Server-to-server proxies send no Origin and pass through.
- **Rate limiting** — sensitive endpoints return `429` + `Retry-After` (in-memory
  sliding window, per-IP + global cap): sign-in 60/min/IP, sign-up 30/min/IP,
  public jobs 60/min/client (core limiter).
- **Form-style endpoints** — sign-up, account mutations, and admin mutations render
  *expected business failures* as `200` + `{ "error": string }` (the frontend server
  actions read `result.error` / `result.success`). Guard failures are still proper
  4xx; unexpected errors are `500`.
- **Caching** — user-data success responses carry `Cache-Control: private, no-store`;
  public endpoints `no-store` + rate-limit headers.

### Adjudicated semantics (D-01…D-04, supervisor-approved "preserve current")

| ID | Endpoint | Semantics |
| --- | --- | --- |
| D-01 | `PATCH /api/market/instruments/{id}/sync` | admin **+** super_admin (not super-only) |
| D-02 | `GET /api/stripe/checkout` | **public** (Stripe browser-redirect landing); degrades to a redirect, never crashes, when unconfigured |
| D-03 | `/api/admin/*` | **403** for anonymous callers (not 401) |
| D-04 | form-style endpoints | `200` + `{error}` for business failures |

Note: `PATCH /api/market/instruments/{id}/sync` is the one admin-ish endpoint that
returns **401** for anonymous (historical), unlike the `/api/admin/*` family (403).

## 2. Endpoint map

Auth levels: `public` · `session` · `admin` (admin/super_admin) · `super` · `sig`.

### Health
| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Liveness `{ ok: true }` |
| GET | `/api/health/ready` | public | **Additive** readiness: DB `select 1` (2s timeout), 200 or 503 |

### Auth & account
| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/api/auth/sign-in` | public | `{ redirect: /admin\|/dashboard }` or `{ stripeUrl }`; 401 `{error,email}`; rate limited |
| POST | `/api/auth/sign-up` | public | email-code flow; form-style 200+`{error,email}`; rate limited |
| POST | `/api/auth/sign-out` | session | `{ ok: true }`, clears cookie |
| GET | `/api/auth/session` | public | SessionUser or `200 null` |
| POST | `/api/auth/signup-code` | public | strict origin; 429/503 on limits |
| GET | `/api/user` | session | SessionUser or `200 null` |
| GET | `/api/account` | session | account (credits/billing) or `200 null` |
| POST | `/api/account/update` | session | form-style; 409 duplicate email |
| POST | `/api/account/password` | session | form-style |
| POST | `/api/account/delete` | session | form-style; soft delete + `{ redirect: /sign-in }` |
| GET | `/api/account/activity` | session | `{ logs }` (max 100) |

### Public analysis
| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/public/jobs` | public | shared list (author anonymized); rate limited |
| GET | `/api/public/jobs/{publicId}` | public | shared detail; 404; rate limited |

### Analysis jobs
| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/api/analysis/jobs` | session | create (charges credits); 201 `{job}`; 402 insufficient |
| GET | `/api/analysis/jobs` | session | `{ credits, pricing, models, jobs, nextCursor }` |
| GET | `/api/analysis/jobs/{id}` | session | detail; `?report=key` → single report with ETag/304 |
| DELETE | `/api/analysis/jobs/{id}` | session | soft-delete (hide) |
| PATCH | `/api/analysis/jobs/{id}/visibility` | session | public/private; only complete jobs public (409) |
| POST | `/api/analysis/jobs/{id}/retry` | session | continue failed job; 409/422/503 |
| POST | `/api/analysis/jobs/{id}/restore` | session | unhide |
| GET | `/api/analysis/jobs/deleted` | session | recently hidden (max 50) |

### Market
| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/market/instruments` | session | catalogue; **additive** `?include=quote` → `latestQuote` per item (batched, no N+1) |
| GET | `/api/market/instruments/{id}` | session | detail (quote/daily/sync) |
| GET | `/api/market/instruments/{id}/decisions` | session | decisions + price chart (`basis`, `from`, `to`; ≤10y) |
| PATCH | `/api/market/instruments/{id}/sync` | admin+super | toggle sync (D-01); 401 anon |

### Paper trading
| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/paper` | session | full overview; 422 amount out of range |
| POST | `/api/paper/portfolio` | session | create/reset portfolio; P-09 (known→400, unknown→500) |
| PATCH | `/api/paper/portfolio/settings` | session | auto-trade toggle; 404 not found |
| POST | `/api/paper/analyze` | session | batch analysis (charges per item); 402/404/422 |
| POST | `/api/paper/trades` | session | manual trade (`Idempotency-Key`); malformed body→400 `Trade failed.` |
| POST/DELETE | `/api/paper/watchlist` | session | add (upsert) / remove (`?id=`) |
| POST | `/api/paper/decisions/{id}/execute` | session | execute decision; 400 invalid id |

### Stripe
| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/stripe/checkout` | public | redirect landing (D-02); degrades to redirect |
| POST | `/api/stripe/checkout` | session | `{ url }`; **503 `Payments are not configured.`** when unconfigured |
| POST | `/api/stripe/webhook` | sig | signature-verified; **503** when unconfigured |

### Admin (all `403` for anonymous — D-03)
| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/admin/overview` | admin | **additive** `accountCount` |
| GET | `/api/admin/users` · `/accounts` · `/jobs` · `/models` · `/system` · `/pricing` | admin | list/detail reads |
| GET | `/api/admin/jobs/{id}` · `/jobs/{id}/details` · `/jobs/activity` | admin | job detail / calls / aggregate |
| POST | `/api/admin/jobs/retry` · `/jobs/cancel` | admin | form-style |
| POST/PATCH/DELETE | `/api/admin/model-configs` | admin | form-style (create probes the model) |
| PATCH | `/api/admin/model-configs/availability` | admin | form-style re-probe |
| PUT/GET | `/api/admin/pricing` | admin | form-style update / list |
| PUT | `/api/admin/system/concurrency` | admin | form-style |
| PATCH | `/api/admin/users/status` | admin | form-style; self-disable blocked |
| PATCH | `/api/admin/users/role` | **super** | form-style; last-super-admin guard |
| POST | `/api/admin/accounts/credits` | admin | form-style; core ledger adjustment |

## 3. Additive fields (approved, W1)

- `GET /api/admin/overview` → `accountCount` (billing-account count).
- `GET /api/market/instruments?include=quote` → `latestQuote` per item (opt-in; the
  default response is byte-identical to the frozen baseline).
- `GET /api/health/ready` → readiness probe.

## 4. Error & observability internals

- Global error handler maps `AppError` / zod / domain errors (`PaperTradeError`,
  `ModelSelectionError`, `AmountRangeError`) / unique-violation (`23505`→409) to the
  frozen `{error}` shape; unknown errors → generic 500 (internals logged, never returned).
- Structured JSON logs (`ts/level/msg/requestId/method/path/status/durationMs/userId?`);
  sensitive fields (cookie/token/secret/api_key/report/body) are redacted.
- Graceful shutdown: SIGTERM/SIGINT stop accepting, drain in-flight (≤10s), close the DB pool.
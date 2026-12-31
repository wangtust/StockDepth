# ADR-004: Conservative hardening policy for the frozen-wire Python engine

- Status: Accepted (2026-12-31)
- Deciders: W4 (policy proposal), supervisor (adjudication #5, rounds 1–2)
- Scope: `apps/api/**`, CONTRACTS §2 compliance

## Context

`apps/api` (the :8008 analysis engine) is adapted from TradingAgents and is
consumed by the TypeScript workers over a frozen wire protocol (CONTRACTS §2):
endpoint paths, request/response field semantics, the `{error}` shape, and the
failure-marker strings inside `web_runner.log` (consumed by the server's own
run-status logic) are all frozen. The engine also has no type checker and only
an offline test suite (399 tests). The refactor brief allows internal
restructuring and hardening but forbids wire changes and business-logic
rewrites.

## Decision

Harden strictly additively, in supervisor-approved order
(F1→F4→F3→F5→F7→F6→F9, plus adjudicated F2/F8), with `test-python.py` green
after every step:

1. **Network bounds everywhere outbound**: Alpha Vantage gains a (5s, 30s)
   timeout plus one bounded transient retry; all four LLM client families gain
   a `timeout=600` fallback default for direct construction (explicit caller
   values win; the runner path was already bounded and stays a no-op).
2. **Startup fail-fast**: `stockdepth/runtime_env.py` validates the env vars
   the service path reads (ports, budgets, dirs, RPMs) with one consolidated
   named error at `server.main`/`analysis_runner.main`; `default_config`
   coercion errors now name the offending variable. Unknown vars stay accepted
   (forward compatibility).
3. **Input bounds**: `/api/start` bodies capped at 2 MiB (HTTP/1.0 close
   semantics make the undrained remainder safe); static serving blacklist-
   narrowed away from `.py`/bytecode/hidden entries (judged on the
   served-relative path only); handler socket timeout 60s.
4. **Error handling**: internal classification (quota → rate_limit → upstream
   → validation → internal). Internal failures return a generalized sentence
   and log category/type/detail server-side; validation and provider-facing
   messages pass through unchanged; the runner's failure log gains an additive
   `(category=…)` suffix while preserving the `Analysis failed:` marker.
5. **Observability within bounds**: one-line access logs (timestamp, request
   line, status, bytes, duration — never bodies/headers/credentials). Runner
   JSON-lines logging deliberately **deferred**: `web_runner.log` is a
   consumed artifact and the "no secrets/prompt bodies in logs" requirement is
   already met by existing redaction and the usage-recorder design.

Explicitly out of scope: agent/workflow business logic, `REPORT_ORDER`/
`REPORT_MAP`, `usage.json` structure, `execution.json` freeze semantics, any
endpoint/field change. Evidence for each step lives in commit messages and
`docs/refactor/notes/w4-python-audit.md` §7/§9.

## Consequences

- The engine is materially harder to hang, leak internals through, or
  misconfigure silently — with zero wire-protocol risk to workers/backend.
- 39 new unit tests lock the new behavior (runtime env, error classification,
  static narrowing); the suite grew 360 → 399, all offline.
- Two findings remain deliberately open pending supervisor input: F11
  (code-default `STOCKDEPTH_WEB_HOST=0.0.0.0` vs documented `127.0.0.1` — a
  deployment-visible behavior change) and the static-serving allowlist
  (blacklist approved for now; an allowlist would need its own ADR).
- Future engine work inherits the same policy: additive, bounded,
  test-proven, wire-frozen.
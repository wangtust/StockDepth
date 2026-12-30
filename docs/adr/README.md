# Architecture Decision Records

Index of decisions for the 2026-12 commercial-grade refactor (W4 platform
quality track). Format: context → decision → consequences. Binding
constraints remain `docs/refactor/2026-12-plan.md` and
`docs/refactor/CONTRACTS.md`; this folder explains *why* for the key choices.

| ADR | Title | Status |
| --- | --- | --- |
| [001](ADR-001-eslint-ratchet-baseline.md) | ESLint ratchet baseline instead of immediate enforcement | Accepted |
| [002](ADR-002-local-ci-postgres-facility.md) | Userland conda PostgreSQL 16 for CI integration tests | Accepted |
| [003](ADR-003-ci-script-runtime-gates.md) | CI script runtime gates (Node 22, clean checkout) and local reproduction | Accepted |
| [004](ADR-004-python-engine-hardening-policy.md) | Conservative hardening policy for the frozen-wire Python engine | Accepted |
| [005](ADR-005-layout-robust-schema-inventory.md) | Layout-robust text scanning for the schema table inventory | Accepted |
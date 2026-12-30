# ADR-005: Layout-robust text scanning for the schema table inventory

- Status: Accepted (2026-12-31, supervisor task round 2)
- Deciders: supervisor (spec), W4 (implementation)
- Scope: `scripts/lib/schema-tables.cjs`, `scripts/initialize-database.cjs`,
  `scripts/tests/database-v2.ts`, `scripts/tests/database-integrity.ts`

## Context

Three scripts verify the database against the declared schema by regex-scanning
`packages/core/src/db/schema.ts` for `pgTable('name'` definitions and
comparing the extracted table list with `pg_tables`:

- `scripts/initialize-database.cjs` — startup completeness check;
- `scripts/tests/database-v2.ts` / `database-integrity.ts` — integration
  suites asserting a fresh init creates every declared table.

The W3 schema split (branch `refactor/w3-core`) turns `schema.ts` into a pure
barrel and moves the 32 definitions into `packages/core/src/db/schema/*.ts`
(CONTRACTS §3 permits the split; the export surface is frozen). The old
single-file scan would then extract **zero** tables — validation would
silently degrade to `expectedTables = []` and the suites would fail (or worse,
pass vacuously).

## Decision

Extract the scanning into one reusable module, `scripts/lib/schema-tables.cjs`:

1. **Merged scan**: `schema.ts` (when present) **plus** every `.ts` file under
   `schema/` (recursive), de-duplicated in first-seen order. Robust to the
   legacy single-file layout, the modular barrel layout, and any transitional
   mix of both.
2. **Same matching semantics** as before: `/pgTable\(\s*['"]([^'"]+)['"]/g`
   (multiline-tolerant, both quote styles) — no behavior change for either
   layout.
3. **Fail loud, not silent**: a scan finding zero table definitions, or no
   schema source at all, throws. A broken scanner can never masquerade as "all
   tables present".
4. Callers keep their own ordering needs (the integration suites sort before
   comparing); the module itself stays order-stable.

Fixture unit tests (`scripts/tests/schema-tables.test.cjs`, node:test) cover
both layouts, nesting, de-duplication, and the two failure modes.

## Consequences

- The W3 split merges without breaking startup validation or the two
  integration suites; verified three ways: fixture tests (6/6), the legacy
  layout's full integration run (11/11), and the W3 layout materialized via
  `git show refactor/w3-core` (32 tables, set-identical to the legacy scan).
- The scanner remains a text scan by design: it needs no DB connection, no TS
  compilation, and no runtime import of `packages/core` (which would drag
  drizzle/dotenv into standalone scripts). Its limitation — it cannot see
  tables defined through indirection (e.g., a helper wrapping `pgTable`) — is
  accepted because the codebase defines tables literally, and the zero-table
  guard catches the realistic regression (definitions moving out of scan
  range).
- If the schema ever gains generated/indirect tables, the upgrade path is to
  scan the compiled drizzle metadata instead; that would be a new ADR.
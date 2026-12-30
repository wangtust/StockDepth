// Shared schema-table scanner (W4, 2026-12 refactor).
//
// The application table inventory is extracted from the TypeScript schema
// sources by text scan — no database connection, no TS compilation. It must
// stay correct for both schema layouts:
//   - legacy single file: packages/core/src/db/schema.ts holds every pgTable()
//   - modular (W3 split): schema.ts is a pure barrel and the table definitions
//     live in packages/core/src/db/schema/*.ts
// Both may coexist during the transition; names are de-duplicated in first
// seen order. A scan that finds zero tables means a broken scanner or a
// broken checkout, so it throws instead of silently validating callers
// against an empty inventory (the regression this module prevents).
const fs = require('node:fs');
const path = require('node:path');

// First string argument of a pgTable( call; \s spans newlines so multi-line
// definitions match. Keep in sync with the drizzle pgTable usage in core.
const PG_TABLE_PATTERN = /pgTable\(\s*['"]([^'"]+)['"]/g;

function extractTableNames(source) {
  return [...source.matchAll(PG_TABLE_PATTERN)].map((match) => match[1]);
}

function listSchemaModuleFiles(schemaDir) {
  // Recursive *.ts under db/schema/ so future sub-domains are covered;
  // deterministic order keeps results stable across platforms.
  const found = [];
  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.ts')) found.push(full);
    }
  };
  walk(schemaDir);
  return found;
}

function collectSchemaTableNames(dbDir) {
  const schemaFile = path.join(dbDir, 'schema.ts');
  const schemaDir = path.join(dbDir, 'schema');
  const sources = [];
  if (fs.existsSync(schemaFile)) sources.push(fs.readFileSync(schemaFile, 'utf8'));
  if (fs.existsSync(schemaDir)) {
    for (const file of listSchemaModuleFiles(schemaDir)) sources.push(fs.readFileSync(file, 'utf8'));
  }
  if (!sources.length) {
    throw new Error(`Schema source not found under ${dbDir} (expected schema.ts and/or schema/*.ts)`);
  }
  const names = [];
  const seen = new Set();
  for (const source of sources) {
    for (const name of extractTableNames(source)) {
      if (!seen.has(name)) {
        seen.add(name);
        names.push(name);
      }
    }
  }
  if (!names.length) {
    throw new Error(`Schema scan found no pgTable definitions under ${dbDir}; refusing to validate against an empty table inventory`);
  }
  return names;
}

module.exports = { extractTableNames, collectSchemaTableNames };
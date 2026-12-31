// E2E smoke seed (W4 Phase 4b): deterministic fixture data in a worker
// scratch database. Run via tsx from the repository root:
//   node apps/workers/node_modules/tsx/dist/cli.mjs scripts/ci/e2e-seed.ts
// (the orchestrator scripts/ci/e2e-smoke.cjs normally invokes it)
//
// Seeds exactly what the smoke flow needs and nothing else:
//   1. initial administrator (idempotent; credentials come from .env)
//   2. admin analysis credits topped up to a fixed target (ledger-consistent)
//   3. one mock model config (identity + current version, synthetic key
//      encrypted with the repo keyring) usable as Quick and Deep
//
// Red lines: refuses to run against any database other than stockdepth_wN;
// never prints credentials; no network beyond the configured database.
import path from 'node:path';
import { createRequire } from 'node:module';
import postgres from '../../packages/core/node_modules/postgres';
import dotenv from '../../packages/core/node_modules/dotenv';
import { encryptModelKey } from '../../packages/core/src/security/model-key';

const require = createRequire(import.meta.url);
const bcrypt = require('../../apps/backend/node_modules/bcryptjs') as {
  hash: (secret: string, rounds: number) => Promise<string>;
};
const { initializeAdmin } = require('../initialize-admin.cjs') as {
  initializeAdmin: (sql: unknown, config: Record<string, string | undefined>) => Promise<void>;
};

const root = path.resolve(import.meta.dirname, '../..');
dotenv.config({ path: path.join(root, '.env') });

const MODEL_NAME = 'E2E Mock Model';
const CREDIT_TARGET = 1000;

const url = process.env.POSTGRES_URL;
if (!url) throw new Error('POSTGRES_URL required');
const dbName = new URL(url).pathname.slice(1);
if (!/^stockdepth_w\d+$/.test(dbName)) {
  throw new Error(
    `Refusing to seed database '${dbName}': the E2E seed only allows stockdepth_wN worker scratch databases`,
  );
}

const sql = postgres(url, { max: 1, onnotice() {} });

async function main() {
  // 1) Administrator (skips when any admin already exists).
  await initializeAdmin(sql, process.env);
  const [admin] = await sql`select id from users where role in ('admin', 'super_admin') and deleted_at is null order by id limit 1`;
  if (!admin) throw new Error('no administrator present after initializeAdmin');

  // 2) Top the admin up to the credit target (ledger-consistent, idempotent).
  const [account] = await sql`select analysis_credits, ledger_sequence from billing_accounts where user_id = ${admin.id}`;
  if (!account) throw new Error('billing account missing for the administrator');
  if (account.analysis_credits < CREDIT_TARGET) {
    const delta = CREDIT_TARGET - account.analysis_credits;
    const sequence = account.ledger_sequence + 1;
    await sql.begin(async (tx) => {
      await tx`insert into credit_transactions (user_id, amount, reason, ledger_sequence, balance_after, operation_key)
        values (${admin.id}, ${delta}, 'e2e_smoke_grant', ${sequence}, ${CREDIT_TARGET}, ${`e2e-topup:${admin.id}:${Date.now()}`})`;
      await tx`update billing_accounts set analysis_credits = ${CREDIT_TARGET}, ledger_sequence = ${sequence}, updated_at = now()
        where user_id = ${admin.id}`;
    });
  }

  // 3) Mock model config (Quick + Deep capable). The synthetic key is only
  //    ever decrypted by pinModelVersions' sanity check; mock-mode workers
  //    never call a provider with it.
  let configId: number;
  let versionId: number;
  const [existing] = await sql`select id, current_version_id from llm_model_configs where name = ${MODEL_NAME} limit 1`;
  if (!existing) {
    const encrypted = encryptModelKey('e2e-synthetic-key-not-real');
    const created = await sql.begin(async (tx) => {
      const [row] = await tx`insert into llm_model_configs (name, quick_enabled, deep_enabled, is_default, is_active)
        values (${MODEL_NAME}, true, true, false, true) returning id`;
      const [version] = await tx`insert into llm_model_config_versions
        (config_id, version, provider, base_url, model_name, model_options, encrypted_api_key, provenance)
        values (${row.id}, 1, 'openai-compatible', 'http://127.0.0.1:1/v1', 'e2e-mock-model', '{}'::jsonb, ${encrypted}, 'configured')
        returning id`;
      await tx`update llm_model_configs set current_version_id = ${version.id}, updated_at = now() where id = ${row.id}`;
      return [row, version] as const;
    });
    configId = created[0].id;
    versionId = created[1].id;
  } else {
    configId = existing.id;
    if (!existing.current_version_id) throw new Error(`model config '${MODEL_NAME}' exists without a current version`);
    versionId = existing.current_version_id;
  }

  console.log(JSON.stringify({
    event: 'E2E_SEED_RESULT',
    dbName,
    adminUserId: admin.id,
    adminCredits: CREDIT_TARGET,
    modelConfigId: configId,
    modelVersionId: versionId,
    modelName: MODEL_NAME,
  }));
}

main()
  .catch((error) => {
    console.error('E2E seed failed:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(() => {
    sql.end({ timeout: 2 }).catch(() => {});
  });
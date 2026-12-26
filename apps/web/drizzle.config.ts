import type { Config } from 'drizzle-kit';
import dotenv from 'dotenv';

dotenv.config({ path: '../../.env' });

export default {
  // The schema lives in the shared domain layer; migrations stay in this
  // package's lib/db/migrations and are applied by scripts/initialize-database.cjs.
  schema: '../../packages/core/src/db/schema.ts',
  out: './lib/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.POSTGRES_URL!,
  },
} satisfies Config;

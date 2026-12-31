import '../env';
import { client } from '@core/db/drizzle';
import { queueMarketScope, runMarketBatch } from '@core/market/sync';
import { validateProvider, type MarketProvider } from '@core/market/provider';
import { readFile } from 'node:fs/promises';
import { boundedFromEnv } from './runtime/config';
import { createLogger } from './runtime/logger';
import { createShutdownCoordinator } from './runtime/shutdown';
import { createMetrics } from './runtime/metrics';
import { sleepInterruptible } from './runtime/backoff';

const once = process.argv.includes('--once');
const logger = createLogger('market');
// SIGTERM/SIGINT stop the loop after the current batch (historical `stopping`
// flag semantics); a second signal exits immediately (operator override).
const shutdown = createShutdownCoordinator({ worker: 'market', logger });
const metrics = createMetrics();

async function main() {
  let provider: MarketProvider | undefined;
  if (process.env.MARKET_MOCK_FILE) {
    // Mock writes cannot accept production URLs; assert the server identity too.
    const url = new URL(process.env.POSTGRES_URL!);
    if (url.hostname !== '127.0.0.1' || url.port !== '55483' || !/^\/stockdepth_round4_backend_[a-z0-9_]+$/.test(url.pathname)) throw new Error('mock_requires_private_database');
    const identity = await client`select current_database() as name,inet_server_addr()::text as host,inet_server_port() as port`;
    if (identity[0].name !== url.pathname.slice(1) || identity[0].host !== '127.0.0.1/32' || identity[0].port !== 55483) throw new Error('mock_database_identity_mismatch');
    const fixture = JSON.parse(await readFile(process.env.MARKET_MOCK_FILE, 'utf8'));
    provider = async symbol => validateProvider(fixture[symbol], symbol);
  }
  if (process.argv.includes('--initialize-catalog')) {
    logger.info('market_catalog_initialized', { initialized: await queueMarketScope(boundedFromEnv('MARKET_CATALOG_INIT_LIMIT', 100, 500)) });
    return;
  }
  do {
    const result = await runMarketBatch({ limit: boundedFromEnv('MARKET_SYNC_BATCH_SIZE', 10, 100), concurrency: boundedFromEnv('MARKET_PROVIDER_CONCURRENCY', 2, 4), provider });
    if (result.claimed) {
      metrics.inc('claimed', result.claimed);
      metrics.inc('completed', result.succeeded);
      metrics.inc('failed', result.failed);
      logger.info('market_batch', { ...result, cumulative: metrics.snapshot() });
    } else if (once) {
      logger.info('market_batch', { ...result, cumulative: metrics.snapshot() });
    }
    if (once) break;
    const until = Date.now() + boundedFromEnv('MARKET_WORKER_POLL_MS', 60_000, 300_000);
    // 500ms chunking keeps shutdown responsive during the idle wait (as before).
    while (!shutdown.isShuttingDown() && Date.now() < until) {
      await sleepInterruptible(until - Date.now(), () => shutdown.isShuttingDown());
    }
  } while (!shutdown.isShuttingDown());
}
main().catch(() => { logger.error('market_worker_failed'); process.exitCode = 1; }).finally(() => client.end());

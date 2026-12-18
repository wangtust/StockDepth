import assert from 'node:assert/strict';
import { eq } from '../../packages/core/node_modules/drizzle-orm';
import { getPortfolioTargets } from '../../packages/core/src/paper/analysis-targets';
import { supportsModelPair } from '../../packages/core/src/analysis/models/selection';
import { enqueueAnalysisJobs } from '../../packages/core/src/analysis/jobs/enqueue';
import { db, client } from '../../packages/core/src/db/drizzle';
import {
  users, billingAccounts, analysisJobs, creditTransactions, paperPortfolios,
  paperAnalysisRuns, watchlistItems
} from '../../packages/core/src/db/schema';
import { createModelFixture } from './model-fixture';

async function main() {
  const [identity] = await client`select current_database() as name`;
  assert.match(identity.name, /^stockdepth_ci_enqueue_/);
  const [{ id: userId }] = await db.insert(users).values({
    email: 'enqueue@example.test', passwordHash: 'fixture'
  }).returning();
  await db.update(billingAccounts).set({ analysisCredits: 9, ledgerOpeningBalance: 9 })
    .where(eq(billingAccounts.userId, userId));
  const model = await createModelFixture(db, { name: 'Enqueue fixture' });
  assert.equal(await supportsModelPair(model.id, model.id), true);
  assert.equal(await supportsModelPair(model.id, -1), false);
  const request = {
    userId, quickModelId: model.id, deepModelId: model.id, tradeDate: '2026-10-12',
    depth: 1, creditCost: 2, realtimeData: false, language: 'English', analysts: ['market']
  };
  const single = await enqueueAnalysisJobs({ ...request, targets: [{ ticker: 'ONE' }] });
  assert.equal(single?.remainingCredits, 7);
  assert.equal(single?.jobs[0].quickModelVersionId, model.currentVersionId);
  const [portfolio] = await db.insert(paperPortfolios).values({
    userId, initialCashCents: 10000, cashCents: 10000
  }).returning();
  const items = await db.insert(watchlistItems).values([{ userId, ticker: 'TWO' }, { userId, ticker: 'THREE' }]).returning();
  const ids = items.map(item => item.id);
  assert.equal((await getPortfolioTargets(-1, portfolio.id, ids)).error, 'portfolio_missing');
  assert.equal((await getPortfolioTargets(userId, portfolio.id, [-1])).error, 'watchlist_changed');
  const { targets } = await getPortfolioTargets(userId, portfolio.id, ids);
  assert.ok(targets);
  // Fail the second target after the first charge and portfolio insert.
  await assert.rejects(enqueueAnalysisJobs({
    ...request, targets: [targets[0], { ...targets[1], ticker: '!' }]
  }), /invalid_instrument_symbol/);
  const batch = await enqueueAnalysisJobs({ ...request, targets });
  assert.equal(batch?.remainingCredits, 3);
  assert.equal(await enqueueAnalysisJobs({ ...request, targets }), null);
  const charges = await db.select().from(creditTransactions).where(eq(creditTransactions.userId, userId))
    .orderBy(creditTransactions.id);
  assert.deepEqual(charges.map(c => c.reason), ['analysis_job_created', 'paper_portfolio_analysis', 'paper_portfolio_analysis']);
  assert.equal((await db.select().from(analysisJobs).where(eq(analysisJobs.userId, userId))).length, 3);
  const runs = await db.select().from(paperAnalysisRuns).where(eq(paperAnalysisRuns.userId, userId)).orderBy(paperAnalysisRuns.id);
  assert.deepEqual(runs.map(r => r.analysisJobId), batch.jobs.map(j => j.id));
  console.log('PASS single and portfolio enqueue, batch rollback, insufficient credits and ledger consistency');
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => client.end());

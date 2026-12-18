import { randomUUID } from 'node:crypto';
import { lockBillingAccounts, mutateCredits } from '../../credits/ledger';
import { db } from '../../db/drizzle';
import { analysisJobs, paperAnalysisRuns } from '../../db/schema';
import { ensureInstrument } from '../../market/catalogue';
import { pinModelVersions } from '../models/model-versions';

type Target = {
  ticker: string;
  paper?: Pick<typeof paperAnalysisRuns.$inferInsert, 'portfolioId' | 'watchlistItemId' | 'context'>;
};

type AnalysisRequest = {
  userId: number;
  quickModelId: number;
  deepModelId: number;
  tradeDate: string;
  realtimeData: boolean;
  language: string;
  depth: number;
  analysts: string[];
  creditCost: number;
  targets: Target[];
};

// Lock the account and model versions once. A portfolio batch must commit as a unit.
export async function enqueueAnalysisJobs(request: AnalysisRequest) {
  const { userId, quickModelId, deepModelId, tradeDate, realtimeData, language, depth, creditCost, targets } = request;
  if (!targets.length) throw new Error('At least one analysis target is required.');
  const totalCreditCost = creditCost * targets.length;
  return db.transaction(async (tx) => {
    const [account] = await lockBillingAccounts(tx, [userId]);
    if (!account || account.analysisCredits < totalCreditCost) return null;
    const pinned = await pinModelVersions(tx, { id: quickModelId }, { id: deepModelId });
    let remainingCredits = account.analysisCredits;
    const jobs = [];
    for (const { ticker, paper } of targets) {
      const instrument = await ensureInstrument(ticker, tx);
      const [job] = await tx.insert(analysisJobs).values({
        runId: `saas-job-${randomUUID()}`,
        userId, ticker, instrumentId: instrument.id, tradeDate, realtimeData, language, depth,
        analysts: JSON.stringify(request.analysts),
        ...pinned,
        chargedCredits: creditCost,
        status: 'queued'
      }).returning();
      const charge = await mutateCredits(tx, {
        userId, jobId: job.id, amount: -creditCost,
        reason: paper ? 'paper_portfolio_analysis' : 'analysis_job_created',
        operationKey: `analysis-charge:${job.id}`
      });
      remainingCredits = charge.balance;
      if (paper) {
        await tx.insert(paperAnalysisRuns).values({ ...paper, userId, analysisJobId: job.id, ticker });
      }
      jobs.push(job);
    }
    return { jobs, creditCost, totalCreditCost, remainingCredits };
  });
}

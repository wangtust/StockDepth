import { enqueueAnalysisJobs } from '@stockdepth/core/analysis/jobs/enqueue';
import { ModelSelectionError } from '@stockdepth/core/analysis/models/model-versions';
import { analysisDateSchema, todayInHongKong } from '@stockdepth/core/analysis/jobs/date-validation';
import { publicAnalysisJob } from '@stockdepth/core/analysis/jobs/public-job';
import { AmountRangeError } from '@stockdepth/core/shared/paper/amount';
import { getPortfolioTargets } from '@stockdepth/core/paper/analysis-targets';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getUser } from '@/lib/db/queries';
import { getDefaultModelConfig } from '@/server/analysis/model-configs-server';
import { getDepthCreditCostFromDb } from '@/server/analysis/pricing-server';

const analyzeSchema = z.object({
  portfolioId: z.coerce.number().int().positive(),
  watchlistItemIds: z.array(z.coerce.number().int().positive()).min(1).max(20),
  tradeDate: analysisDateSchema.optional(),
  realtimeData: z.coerce.boolean().default(true),
  language: z.string().trim().min(1).max(40).default('English'),
  depth: z.coerce.number().int().refine((value) => [1, 3, 5].includes(value)),
  analysts: z.array(z.string()).min(1).default(['market', 'social', 'news', 'fundamentals'])
});

export async function POST(request: NextRequest) {
  try { return await enqueueAnalysis(request); }
  catch (error) {
    if (error instanceof ModelSelectionError) return NextResponse.json({error:error.message},{status:400});
    if (error instanceof AmountRangeError) return NextResponse.json(
      { error: 'Monetary valuation exceeds the supported safe integer range.' }, { status: 422 }
    );
    throw error;
  }
}

async function enqueueAnalysis(request: NextRequest) {
  const currentUser = await getUser();
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const parsed = analyzeSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid request' },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const modelConfig = await getDefaultModelConfig();
  if (!modelConfig) {
    return NextResponse.json(
      { error: 'No active model config is available. Please ask an admin to configure a model.' },
      { status: 400 }
    );
  }

  const creditCost = await getDepthCreditCostFromDb(data.depth);
  const uniqueItemIds = [...new Set(data.watchlistItemIds)];
  const totalCreditCost = creditCost * uniqueItemIds.length;
  const tradeDate = data.tradeDate || todayInHongKong();

  const selection = await getPortfolioTargets(currentUser.id, data.portfolioId, uniqueItemIds);
  if (selection.error === 'portfolio_missing') {
    return NextResponse.json({ error: 'Portfolio not found.' }, { status: 404 });
  }
  if (selection.error === 'watchlist_changed') {
    return NextResponse.json({ error: 'One or more selected stocks are no longer in your watchlist.' }, { status: 400 });
  }

  const jobs = await enqueueAnalysisJobs({
    ...data, tradeDate, userId: currentUser.id, creditCost,
    quickModelId: modelConfig.id, deepModelId: modelConfig.id,
    targets: selection.targets
  });

  if (!jobs) {
    return NextResponse.json(
      { error: `Not enough analysis credits. This batch costs ${totalCreditCost} credits.` },
      { status: 402 }
    );
  }

  return NextResponse.json({ ...jobs, jobs: jobs.jobs.map(publicAnalysisJob) }, { status: 201 });
}

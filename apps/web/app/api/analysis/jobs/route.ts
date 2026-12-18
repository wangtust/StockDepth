import { enqueueAnalysisJobs } from '@stockdepth/core/analysis/jobs/enqueue';
import { ModelSelectionError } from '@stockdepth/core/analysis/models/model-versions';
import { analysisDateSchema, todayInHongKong } from '@stockdepth/core/analysis/jobs/date-validation';
import { publicAnalysisJob } from '@stockdepth/core/analysis/jobs/public-job';
import { getJobsPage } from '@/server/analysis/jobs-page';
import { RequestTiming } from '@/lib/http/request-timing';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getUser } from '@/lib/db/queries';
import { supportsModelPair } from '@stockdepth/core/analysis/models/selection';
import { getDepthCreditCostFromDb } from '@/server/analysis/pricing-server';
import { normalizeTicker } from '@stockdepth/core/shared/market/tickers';

const createJobSchema = z.object({
  ticker: z.string().trim().min(1).max(40),
  tradeDate: analysisDateSchema.optional(),
  realtimeData: z.coerce.boolean().default(false),
  language: z.string().trim().min(1).max(40).default('English'),
  depth: z.coerce.number().int().refine((value) => [1, 3, 5].includes(value)),
  analysts: z.array(z.string()).min(1).default(['market', 'news', 'fundamentals']),
  modelConfigId: z.number().int().positive().optional(),
  quickModelConfigId: z.number().int().positive().optional(),
  deepModelConfigId: z.number().int().positive().optional()
});

export async function GET(request: NextRequest) {
  const timing = new RequestTiming();
  const currentUser = await timing.measure('auth', () => getCurrentUserFromSession());
  if (currentUser instanceof NextResponse) return currentUser;
  const raw = request.nextUrl.searchParams.get('before');
  const before = raw === null ? undefined : Number(raw);
  if (before !== undefined && (!Number.isSafeInteger(before) || before <= 0)) {
    return NextResponse.json({ error: 'Invalid cursor' }, { status: 400 });
  }
  const payload = await timing.measure('jobs', () => getJobsPage(currentUser.id, before));
  return NextResponse.json(payload, { headers: { ...timing.headers(), 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: NextRequest) {
  try { return await enqueueJob(request); }
  catch (error) {
    if (error instanceof ModelSelectionError) return NextResponse.json({error:error.message},{status:400});
    throw error;
  }
}

async function enqueueJob(request: NextRequest) {
  const currentUser = await getCurrentUserFromSession();
  if (currentUser instanceof NextResponse) {
    return currentUser;
  }

  const parsed = createJobSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid request' },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const ticker = normalizeTicker(data.ticker);
  const tradeDate = data.tradeDate || todayInHongKong();
  const creditCost = await getDepthCreditCostFromDb(data.depth);
  const quickId = data.quickModelConfigId ?? data.modelConfigId;
  const deepId = data.deepModelConfigId ?? data.modelConfigId;
  if (!quickId || !deepId) return NextResponse.json({ error: 'Select both Quick and Deep models.' }, { status: 400 });
  if (!(await supportsModelPair(quickId, deepId))) {
    return NextResponse.json(
      { error: 'The selected model is unavailable. Select another active model.' },
      { status: 400 }
    );
  }
  const result = await enqueueAnalysisJobs({
    ...data, tradeDate, userId: currentUser.id, creditCost,
    quickModelId: quickId, deepModelId: deepId, targets: [{ ticker }]
  });

  if (!result) {
    return NextResponse.json(
      { error: `Not enough analysis credits. This depth costs ${creditCost} credits.` },
      { status: 402 }
    );
  }

  const job = publicAnalysisJob({ ...result.jobs[0], creditCost, remainingCredits: result.remainingCredits });
  return NextResponse.json({ job }, { status: 201 });
}

async function getCurrentUserFromSession() {
  const currentUser = await getUser();
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return currentUser;
}

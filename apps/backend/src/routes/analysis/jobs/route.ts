import { z } from 'zod';
import { analysisDateSchema } from '@core/analysis/date-validation';
import { RequestTiming } from '@core/http/request-timing';
import { NextResponse } from '@/http';
import { requireUser } from '@/guards';
import * as analysisJobs from '@/services/analysis-jobs';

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

export async function GET(request: Request) {
  const timing = new RequestTiming();
  const user = await timing.measure('auth', () => requireUser());
  const raw = new URL(request.url).searchParams.get('before');
  const before = raw === null ? undefined : Number(raw);
  if (before !== undefined && (!Number.isSafeInteger(before) || before <= 0)) {
    return NextResponse.json({ error: 'Invalid cursor' }, { status: 400 });
  }
  const payload = await timing.measure('jobs', () => analysisJobs.listJobs(user.id, before));
  return NextResponse.json(payload, { headers: { ...timing.headers(), 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const user = await requireUser();
  // Frozen behavior: malformed JSON rejects here and surfaces as a 500 via the
  // global handler (the pre-refactor route rethrew non-ModelSelectionError too).
  const parsed = createJobSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid request' },
      { status: 400 }
    );
  }
  const result = await analysisJobs.createAnalysisJob(user.id, parsed.data);
  if (result.status === 'failed') {
    return NextResponse.json({ error: result.message }, { status: result.httpStatus });
  }
  return NextResponse.json({ job: result.job }, { status: 201 });
}
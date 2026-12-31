import { NextResponse } from '@/http';
import { z } from 'zod';
import { analysisDateSchema } from '@core/analysis/date-validation';
import { requireUser } from '@/guards';
import * as paper from '@/services/paper';

const analyzeSchema = z.object({
  portfolioId: z.coerce.number().int().positive(),
  watchlistItemIds: z.array(z.coerce.number().int().positive()).min(1).max(20),
  tradeDate: analysisDateSchema.optional(),
  realtimeData: z.coerce.boolean().default(true),
  language: z.string().trim().min(1).max(40).default('English'),
  depth: z.coerce.number().int().refine((value) => [1, 3, 5].includes(value)),
  analysts: z.array(z.string()).min(1).default(['market', 'social', 'news', 'fundamentals'])
});

export async function POST(request: Request) {
  const user = await requireUser();
  // Frozen: malformed JSON rejects here → 500 via the global handler. The
  // service maps ModelSelectionError→400 and AmountRangeError→422 internally.
  const parsed = analyzeSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid request' },
      { status: 400 }
    );
  }
  const result = await paper.enqueuePortfolioAnalysis(user.id, parsed.data);
  return NextResponse.json(result, { status: 201 });
}
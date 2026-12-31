import { NextResponse } from '@/http';
import { z } from 'zod';
import { requireUser } from '@/guards';
import * as paper from '@/services/paper';

const createPortfolioSchema = z.object({
  name: z.string().trim().min(1).max(120).default('Paper Portfolio'),
  initialCash: z.coerce.number().positive().max(1_000_000_000)
});

export async function POST(request: Request) {
  const user = await requireUser();
  // Frozen behavior: malformed JSON rejects here and surfaces as a 500 via the
  // global handler (the pre-refactor route parsed outside its try/catch too).
  const parsed = createPortfolioSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid request' },
      { status: 400 }
    );
  }
  const portfolio = await paper.createPortfolio(user.id, parsed.data);
  return NextResponse.json({ portfolio }, { status: 201 });
}
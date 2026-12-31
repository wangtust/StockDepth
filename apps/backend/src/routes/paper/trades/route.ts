import { NextResponse } from '@/http';
import { PaperTradeError } from '@core/paper/trading';
import { manualTradeSchema } from '@core/paper/trading';
import { requireUser } from '@/guards';
import * as paper from '@/services/paper';

export async function POST(request: Request) {
  const user = await requireUser();
  // Frozen: the whole handler (including the body parse) is wrapped so a
  // malformed body maps to 400 'Trade failed.' rather than a 500.
  try {
    const parsed = manualTradeSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid request' }, { status: 400 });
    const key = paper.parseIdempotencyKey(request.headers.get('Idempotency-Key'));
    const result = await paper.executeTrade(user.id, parsed.data, key);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof PaperTradeError ? error.message : 'Trade failed.' },
      { status: error instanceof PaperTradeError ? error.status : 400 }
    );
  }
}
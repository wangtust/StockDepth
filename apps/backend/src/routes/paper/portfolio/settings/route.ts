import { NextResponse } from '@/http';
import { z } from 'zod';
import { requireUser } from '@/guards';
import * as paper from '@/services/paper';

const settingsSchema = z.object({
  portfolioId: z.coerce.number().int().positive(),
  autoTradeEnabled: z.coerce.boolean()
});

export async function PATCH(request: Request) {
  const user = await requireUser();
  const parsed = settingsSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid request' },
      { status: 400 }
    );
  }
  const portfolio = await paper.updatePortfolioSettings(user.id, parsed.data);
  return NextResponse.json({ portfolio });
}
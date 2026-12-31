import { NextResponse } from '@/http';
import { z } from 'zod';
import { requireUser } from '@/guards';
import * as paper from '@/services/paper';

const watchlistSchema = z.object({
  ticker: z.string().trim().min(1).max(40),
  market: z.string().trim().max(40).optional(),
  name: z.string().trim().max(160).optional()
});

export async function POST(request: Request) {
  const user = await requireUser();
  const parsed = watchlistSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid request' },
      { status: 400 }
    );
  }
  const item = await paper.addWatchlistItem(user.id, parsed.data);
  return NextResponse.json({ item }, { status: 201 });
}

export async function DELETE(request: Request) {
  const user = await requireUser();
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get('id'));
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: 'Invalid watchlist item.' }, { status: 400 });
  }
  const item = await paper.removeWatchlistItem(user.id, id);
  return NextResponse.json({ item });
}
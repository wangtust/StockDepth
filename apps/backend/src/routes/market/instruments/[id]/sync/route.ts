import { z } from 'zod';
import { isPlatformAdmin } from '@core/server/admin';
import { NextResponse } from '@/http';
import { requireUser } from '@/guards';
import { AppError } from '@/errors';
import * as market from '@/services/market';

const syncIdSchema = z.coerce.number().int().min(1).max(2147483647);
const syncBodySchema = z.object({ enabled: z.boolean() }).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  // Sync keeps its historical two-step auth: 401 for anonymous, 403 for a
  // signed-in non-admin (admin/super_admin only, per approved D-01). This
  // differs from the /api/admin/* family (403 for anonymous) — preserved.
  const user = await requireUser();
  if (!isPlatformAdmin(user)) throw AppError.forbidden();

  const idResult = syncIdSchema.safeParse((await params).id);
  const bodyResult = syncBodySchema.safeParse(await request.json().catch(() => null));
  if (!idResult.success || !bodyResult.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const item = await market.syncInstrument(idResult.data, bodyResult.data.enabled);
  return NextResponse.json(item ?? { error: 'Not found' }, { status: item ? 200 : 404 });
}
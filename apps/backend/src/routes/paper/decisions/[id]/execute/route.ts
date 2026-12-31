import { NextResponse } from '@/http';
import { requireUser } from '@/guards';
import * as paper from '@/services/paper';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireUser();
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2_147_483_647) {
    return NextResponse.json({ error: 'Invalid decision.' }, { status: 400 });
  }
  // The service keeps PaperTradeError's frozen status and maps anything else
  // to 400 'Execution failed.'; both surface through the global handler.
  const result = await paper.executeDecision(user.id, id);
  return NextResponse.json(result);
}
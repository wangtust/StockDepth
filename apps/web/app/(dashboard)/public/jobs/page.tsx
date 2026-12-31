import { z } from 'zod';
import { sharedCursorPattern } from '@core/analysis/shared-jobs';
import { backendJson } from '@/lib/backend/server-api';
import { PublicJobsList } from '@/features/public/components/public-jobs-list';
import type { PublicJobRow } from '@/features/public/types';

export const dynamic = 'force-dynamic';

type PublicJobsResult = { jobs: PublicJobRow[]; nextCursor: string | null };

/**
 * Public analyses list shell: validates shareable query params (frozen
 * cursor pattern from core), fetches server-side, renders the feature view.
 */
export default async function Page({
  searchParams
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const ticker = params.ticker?.slice(0, 40) || undefined;
  const language = params.language?.slice(0, 40) || undefined;
  const cursor = z.string().regex(sharedCursorPattern).safeParse(params.before);
  const before =
    cursor.success &&
    Number.isFinite(Date.parse(cursor.data.split('_')[0])) &&
    new Date(cursor.data.split('_')[0]).toISOString() === cursor.data.split('_')[0]
      ? cursor.data
      : undefined;
  const date =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : undefined;

  const qs = new URLSearchParams();
  if (ticker) qs.set('ticker', ticker);
  if (date) qs.set('date', date);
  if (language) qs.set('language', language);
  if (before) qs.set('before', before);
  qs.set('limit', '20');

  const result = await backendJson<PublicJobsResult>(`/api/public/jobs?${qs}`);
  const next = new URLSearchParams();
  if (ticker) next.set('ticker', ticker);
  if (date) next.set('date', date);
  if (language) next.set('language', language);
  if (result?.nextCursor) next.set('before', result.nextCursor);

  return (
    <PublicJobsList
      jobs={result?.jobs ?? []}
      nextCursor={result?.nextCursor ?? null}
      failed={result === null}
      filters={{ ticker, date, language }}
      nextQuery={next.toString()}
    />
  );
}

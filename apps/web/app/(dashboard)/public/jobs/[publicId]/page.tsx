import { notFound } from 'next/navigation';
import { z } from 'zod';
import { backendFetch } from '@/lib/backend/server-api';
import { RetryError } from '@/components/retry-error';
import { PublicJobDetailView } from '@/features/public/components/public-job-detail';
import type { PublicJobDetail } from '@/features/public/types';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/**
 * Public analysis detail shell. Distinguishes withdrawal (404 -> notFound)
 * from backend failure (retry surface); noindex preserved.
 */
export default async function Page({
  params
}: {
  params: Promise<{ publicId: string }>;
}) {
  const { publicId } = await params;
  if (!z.string().uuid().safeParse(publicId).success) notFound();

  let response: Response;
  try {
    response = await backendFetch(`/api/public/jobs/${encodeURIComponent(publicId)}`);
  } catch {
    // Transport failure: treat as fetch failure (retry surface), not withdrawal.
    response = new Response(null, { status: 500 });
  }
  if (response.status === 404) notFound();
  const result = response.ok
    ? ((await response.json().catch(() => null)) as PublicJobDetail | null)
    : null;
  if (result?.job) {
    return <PublicJobDetailView job={result.job} reports={result.reports ?? []} />;
  }
  // Backend unreachable, malformed, or job-less payload: offer retry.
  // True withdrawal (404) was handled above via notFound().
  return (
    <main className="min-h-[calc(100dvh-65px)] bg-background px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <RetryError message="This public analysis could not be loaded." />
      </div>
    </main>
  );
}

import { preload } from 'swr';
import { analysisFetcher } from '@/lib/http/analysis-fetcher';

export function warmAnalysisRead(url: string) {
  // Fetch only on user intent; SWR shares the promise with the subsequent click.
  void preload(url, analysisFetcher).catch(() => {});
}

export function StatusLabel({ status }: { status: string }) {
  const className =
    status === 'complete'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : status === 'failed'
        ? 'border-red-200 bg-red-50 text-red-700'
        : status === 'running'
          ? 'border-blue-200 bg-blue-50 text-blue-700'
          : 'border-amber-200 bg-amber-50 text-amber-700';

  return (
    <span
      className={`inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-medium ${className}`}
    >
      {status}
    </span>
  );
}

import Link from 'next/link';
import { BrandMark } from '@/components/brand';
import { ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md space-y-8 rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-raised">
        <div className="flex justify-center">
          <BrandMark className="size-14" glyphClassName="size-7" />
        </div>
        <div>
          <p className="text-sm font-semibold tracking-[0.2em] text-emerald-600 uppercase">
            404
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
            Page not found
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            The page you are looking for might have been removed, had its name
            changed, or is temporarily unavailable.
          </p>
        </div>
        <Link
          href="/"
          className="mx-auto inline-flex h-10 max-w-52 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
      </div>
    </div>
  );
}

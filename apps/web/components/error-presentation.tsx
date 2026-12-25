'use client';

import { presentError, type ErrorContext, type PresentedError } from '@/lib/analysis/error-presentation';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';

export type ErrorPresentationProps = {
  error: unknown;
  presentation?: PresentedError;
  onDismiss?: () => void;
  jobId?: number;
  compact?: boolean;
  context?: ErrorContext;
  onRetry?: () => void;
  retrying?: boolean;
};

export function ErrorPresentation({ error, presentation, onDismiss, jobId, compact = false, context = 'analysis', onRetry, retrying = false }: ErrorPresentationProps) {
  const message = presentation ?? presentError(error, context);
  const safeJobId = typeof jobId === 'number' && Number.isSafeInteger(jobId) && jobId > 0 ? jobId : undefined;
  return (
    <div role="alert" className={`min-w-0 [overflow-wrap:anywhere] rounded-xl border border-red-200 bg-red-50 text-red-800 ${compact ? 'p-3 text-xs' : 'p-4 text-sm'}`}>
      <div className="flex items-start gap-3">
        <span className={`flex shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 ${compact ? 'size-6' : 'size-8'}`}>
          <AlertTriangle className={compact ? 'size-3.5' : 'size-4'} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-red-900">{message.title}</p>
          {safeJobId !== undefined && <p className="mt-0.5 text-red-700 tabular">Job #{safeJobId}</p>}
          <p className="mt-1 leading-6">{message.description}</p>
          <p className="mt-1.5 leading-6 text-red-700">{message.nextStep}</p>
          {(onDismiss || onRetry) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  disabled={retrying}
                  aria-busy={retrying}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-medium text-red-700 shadow-sm transition-colors hover:bg-red-100/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 disabled:opacity-60"
                >
                  <RotateCcw className={`size-3.5 ${retrying ? 'animate-spin' : ''}`} />
                  {retrying ? 'Retrying…' : 'Retry'}
                </button>
              )}
              {onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-3 py-1.5 font-medium text-red-600 transition-colors hover:bg-red-100/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
                >
                  <X className="size-3.5" />
                  Dismiss
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

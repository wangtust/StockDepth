'use client';

import { Button } from '@/components/ui/button';
import { ErrorPresentation } from '@/components/error-presentation';
import { Plus, RefreshCcw, X } from 'lucide-react';

import type { JobsPayload } from '@/features/analysis/types';
import { NewAnalysisForm } from './components/new-analysis-form';
import { JobList } from './components/job-list';
import { ReportPanel } from './components/report-panel';
import { useAnalysis } from './use-analysis';

export default function AnalysisClient({ initialPayload }: { initialPayload: JobsPayload }) {
  const state = useAnalysis({ initialPayload });
  const {
    composing, setComposing, requestError, handleRefresh, error, setError, notice, refreshing, isReportFullscreen,
    setIsReportFullscreen, payload, loading
  } = state;

  return (
    <section className="analysis-desk min-w-0 flex-1 bg-slate-50">
      <div className="mx-auto flex w-full max-w-[1940px] flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 lg:text-[30px]">
              Analysis
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Credits: {payload.credits}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              aria-label="Refresh"
              variant="outline"
              onClick={() => handleRefresh()}
              disabled={loading || refreshing} aria-busy={refreshing}
            >
              <RefreshCcw className="h-4 w-4" />
              <span className="hidden sm:inline">{refreshing ? 'Refreshing…' : 'Refresh'}</span>
            </Button>
            <Button type="button" disabled={state.submitting} aria-expanded={composing} aria-controls="analysis-form"
              onClick={() => setComposing(value => !value)}>
              {composing ? <X /> : <Plus />}
              {composing ? 'Close form' : 'New analysis'}
            </Button>
          </div>
        </div>

        {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
        {(error || requestError) && (
          <ErrorPresentation error={requestError} presentation={error ?? undefined} onDismiss={error ? () => setError(null) : undefined} context="request" onRetry={!error && requestError ? handleRefresh : undefined} retrying={refreshing} />
        )}

        <div className="analysis-grid">
          <div className="analysis-rail">
            <div id="analysis-form" hidden={!composing}>
              <NewAnalysisForm state={state} />
            </div>
            <JobList state={state} />
          </div>

          {isReportFullscreen && (
            <button
              aria-label="Exit report fullscreen"
              className="fixed inset-0 z-40 bg-slate-950/20 backdrop-blur-sm"
              onClick={() => setIsReportFullscreen(false)}
              type="button"
            />
          )}

          <ReportPanel state={state} />
        </div>
      </div>
    </section>
  );
}

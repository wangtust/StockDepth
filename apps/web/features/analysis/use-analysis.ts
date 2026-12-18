'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import { analysisFetcher, canRetainAnalysisData, shouldRetryAnalysisRead } from '@/lib/http/analysis-fetcher';
import { pollingDefaults } from '@/lib/http/polling';
import { AnalysisActionError, presentActionError } from '@/features/analysis/action-error';
import type { PresentedError } from '@/features/analysis/error-presentation';
import { getDepthCreditCostFromConfig, normalizePricingConfig } from '@stockdepth/core/shared/analysis/pricing';

import { type ResumeSelection } from '@/components/resume-with-models';
import { type UsageCall } from '@/components/analysis-usage';
import type { Job, Report, JobsPayload } from '@/features/analysis/types';
import { safeJson as readJson } from '@/lib/http/safe-json';

import { formatAnalysisDate } from './date';

const JOBS_POLL_INTERVAL_MS = 7000;
const REPORT_POLL_INTERVAL_MS = 5000;
const LIVE_JOB_STATUSES = new Set(['queued', 'running']);

export function useAnalysis({ initialPayload }: { initialPayload: JobsPayload }) {
  const [composing, setComposing] = useState(initialPayload.jobs.length === 0);
  const [before, setBefore] = useState<number | null>(null);
  const jobsUrl = before ? `/api/analysis/jobs?before=${before}` : '/api/analysis/jobs';
  // Keep this callback stable: detail updates every 5s must not reset the 7s list timer.
  const jobsRefreshInterval = useCallback((data?: JobsPayload) =>
    (data ?? (before === null ? initialPayload : undefined))?.jobs.some(job => LIVE_JOB_STATUSES.has(job.status))
      ? JOBS_POLL_INTERVAL_MS : 0, [before, initialPayload]);
  const { data: payload = { ...initialPayload, jobs: [] }, error: listError, isLoading: loading, mutate: loadJobs } = useSWR<JobsPayload>(jobsUrl, analysisFetcher, {
    ...pollingDefaults, shouldRetryOnError: shouldRetryAnalysisRead,
    fallbackData: before === null ? initialPayload : undefined,
    revalidateOnMount: true,
    refreshInterval: jobsRefreshInterval
  });
  const jobsLoadError = listError?.message || '';
  const [selectedJobId, setSelectedJobId] = useState<number | null>(initialPayload.jobs[0]?.id ?? null);
  const [selectedReportKey, setSelectedReportKey] = useState<string>('');
  const [quickModelConfigId, setQuickModelConfigId] = useState<number | null>(null);
  const [deepModelConfigId, setDeepModelConfigId] = useState<number | null>(null);
  const [ticker, setTicker] = useState('AAPL');
  const [tradeDate, setTradeDate] = useState('');
  useEffect(() => {
    setTradeDate(formatAnalysisDate(new Date()));
  }, []);
  const [realtimeData, setRealtimeData] = useState(false);
  const [language, setLanguage] = useState('English');
  const [depth, setDepth] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [deletingJobId, setDeletingJobId] = useState<number | null>(null);
  const [changingVisibilityJobId, setChangingVisibilityJobId] = useState<number | null>(null);
  const [retryingJobId, setRetryingJobId] = useState<number | null>(null);
  const [error, setError] = useState<PresentedError | null>(null);
  const [invalidField, setInvalidField] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const actionLock = useRef(false);
  const refreshLock = useRef(false);
  const reportPanelRef = useRef<HTMLDivElement | null>(null);
  const [isReportFullscreen, setIsReportFullscreen] = useState(false);
  const reportScrollRef = useRef<HTMLElement | null>(null);

  const selectedJob = useMemo(
    () => payload.jobs.find((job) => job.id === selectedJobId),
    [payload.jobs, selectedJobId]
  );

  const detailRefreshInterval = useCallback((data?: { job?: { status?: string } }) =>
    LIVE_JOB_STATUSES.has(data?.job?.status || '') ? REPORT_POLL_INTERVAL_MS : 0, []);
  const { data: detail, error: detailError, isLoading: detailLoading, mutate: refreshDetail } = useSWR(
    selectedJobId ? `/api/analysis/jobs/${selectedJobId}` : null, analysisFetcher, {
      ...pollingDefaults, shouldRetryOnError: shouldRetryAnalysisRead,
      refreshInterval: detailRefreshInterval
    }
  );
  const selectedReports: Report[] = canRetainAnalysisData(detailError) && detail?.job?.id === selectedJobId
    ? (detail?.reports || []).filter((report: Report) => report.reportKey !== 'execution') : [];
  const usageJob: Job | null = canRetainAnalysisData(detailError) && detail?.job?.id === selectedJobId ? detail?.job || null : null;
  const calls: UsageCall[] = canRetainAnalysisData(detailError) && detail?.job?.id === selectedJobId ? detail?.calls || [] : [];
  const statusJob = usageJob?.id === selectedJobId ? usageJob : selectedJob;
  const preferredSection = statusJob?.status === 'complete'
    ? ['decision', 'complete', 'final']
    : ['progress'];
  const effectiveReportKey = [selectedReportKey, ...preferredSection]
    .find(key => selectedReports.some(report => report.reportKey === key))
    || selectedReports[0]?.reportKey
    || (selectedJob?.defaultReportKey !== 'execution' ? selectedJob?.defaultReportKey : '') || '';
  const reportStatus = usageJob?.status || selectedJob?.status || '';
  const reportRefreshInterval = useCallback(() => LIVE_JOB_STATUSES.has(reportStatus)
    ? REPORT_POLL_INTERVAL_MS : 0, [reportStatus]);
  const { data: reportData, error: reportError, isLoading: reportLoading, mutate: refreshReport } = useSWR(
    selectedJobId && effectiveReportKey ? `/api/analysis/jobs/${selectedJobId}?report=${encodeURIComponent(effectiveReportKey)}` : null,
    analysisFetcher, { ...pollingDefaults, shouldRetryOnError: shouldRetryAnalysisRead,
      refreshInterval: reportRefreshInterval
    }
  );
  const selectedReport: Report | undefined = canRetainAnalysisData(detailError) && canRetainAnalysisData(reportError) && reportData?.report?.reportKey === effectiveReportKey ? reportData?.report : undefined;
  const previousDetail = useRef<{ id: number; status: string; revision: string; key: string } | null>(null);
  useEffect(() => {
    if (!usageJob) return;
    const revision = selectedReports.find(r => r.reportKey === effectiveReportKey)?.updatedAt || '';
    const previous = previousDetail.current;
    if (previous?.id === usageJob.id && previous.key === effectiveReportKey && (previous.revision !== revision ||
      LIVE_JOB_STATUSES.has(previous.status) && !LIVE_JOB_STATUSES.has(usageJob.status))) refreshReport();
    previousDetail.current = { id: usageJob.id, status: usageJob.status, revision, key: effectiveReportKey };
  }, [usageJob?.id, usageJob?.status, selectedReports, effectiveReportKey, refreshReport]);
  useEffect(() => {
    if (!loading && !listError && !payload.jobs.some(job => job.id === selectedJobId)) setSelectedJobId(payload.jobs[0]?.id ?? null);
  }, [payload.jobs, selectedJobId, loading, listError]);
  const requestError = detailError?.message || reportError?.message || '';
  const pricing = normalizePricingConfig(payload.pricing);
  const selectedDepthCost = getDepthCreditCostFromConfig(depth, pricing);
  const hasEnoughCredits = payload.credits >= selectedDepthCost;
  const models = payload.models ?? [];
  const quickModels = models.filter(model => model.quickEnabled);
  const deepModels = models.filter(model => model.deepEnabled);
  const selectedQuickId = quickModels.some(model => model.id === quickModelConfigId) ? quickModelConfigId : (quickModels.find(model => model.isDefault) ?? quickModels[0])?.id ?? null;
  const selectedDeepId = deepModels.some(model => model.id === deepModelConfigId) ? deepModelConfigId : (deepModels.find(model => model.isDefault) ?? deepModels[0])?.id ?? null;

  async function loadJobDetail(_id: number) {
    await Promise.all([refreshDetail(), refreshReport()]);
  }
  async function handleRefresh() {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setRefreshing(true);
    setError(null);
    try { await Promise.all([loadJobs(), refreshDetail(), refreshReport()]); }
    finally { refreshLock.current = false; setRefreshing(false); }
  }

  useEffect(() => {
    if (!isReportFullscreen) {
      return;
    }

    const previousFocus = document.activeElement as HTMLElement | null;
    const previousScroll = reportScrollRef.current?.scrollTop || 0;
    const panel = reportPanelRef.current;
    const siblings: Array<{ element: HTMLElement; inert: boolean }> = [];
    let child: HTMLElement | null = panel;
    while (child?.parentElement) {
      for (const sibling of Array.from(child.parentElement.children)) {
        if (sibling !== child && sibling instanceof HTMLElement) { siblings.push({ element: sibling, inert: sibling.inert }); sibling.inert = true; }
      }
      child = child.parentElement;
    }
    panel?.querySelector<HTMLElement>('button[aria-label="Exit report fullscreen"]')?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Tab' && panel) {
        const items = Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), input:not(:disabled), a[href], summary, [tabindex="0"]')).filter(el => el.getClientRects().length > 0);
        const first = items[0], last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
      if (event.key === 'Escape') {
        setIsReportFullscreen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      siblings.forEach(({ element, inert }) => { element.inert = inert; });
      if (reportScrollRef.current) reportScrollRef.current.scrollTop = previousScroll;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [isReportFullscreen]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (actionLock.current) return;
    actionLock.current = true;
    setNotice('');
    setComposing(true);
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch('/api/analysis/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quickModelConfigId: selectedQuickId,
          deepModelConfigId: selectedDeepId,
          ticker,
          tradeDate,
          realtimeData,
          language,
          depth,
          analysts: ['market', 'social', 'news', 'fundamentals']
        })
      });
      const data = await readJson(response);
      if (!response.ok) {
        throw new AnalysisActionError(response.status, data.error || 'Failed to create analysis job');
      }
      await Promise.allSettled([loadJobs()]);
      setSelectedReportKey('');
      setSelectedJobId(data.job.id);
      setComposing(false);
      setNotice('Analysis queued.');
    } catch (err) {
      setError(presentActionError(err, 'queue'));
    } finally {
      actionLock.current = false;
      setSubmitting(false);
    }
  }

  async function handleVisibility(job: Job) {
    if (actionLock.current) return;
    actionLock.current = true;
    setChangingVisibilityJobId(job.id);
    setError(null);
    setNotice('');
    const visibility = job.visibility === 'public' ? 'private' : 'public';
    try {
      const response = await fetch(`/api/analysis/jobs/${job.id}/visibility`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visibility })
      });
      const data = await readJson(response);
      if (!response.ok) throw new AnalysisActionError(response.status, data.error || 'Failed to update visibility');
      await loadJobs(current => current ? {
        ...current, jobs: current.jobs.map(item => item.id === job.id
          ? { ...item, visibility: data.visibility, publicId: data.publicId } : item)
      } : current, { revalidate: false });
      setNotice(`Job is now ${visibility}.`);
    } catch (err) {
      setError(presentActionError(err, 'visibility'));
    } finally {
      actionLock.current = false;
      setChangingVisibilityJobId(null);
    }
  }

  async function handleDeleteJob(id: number) {
    if (actionLock.current || !window.confirm('Delete this job from your list? You can restore it from Recently deleted.')) return;
    actionLock.current = true;
    setNotice('');
    setDeletingJobId(id);
    setError(null);
    try {
      const response = await fetch(`/api/analysis/jobs/${id}`, { method: 'DELETE' });
      const data = await readJson(response);
      if (!response.ok) throw new AnalysisActionError(response.status, data.error || 'Failed to delete job');
      if (selectedJobId === id) {
        setSelectedReportKey('');
        setSelectedJobId(null);
      }
      await Promise.allSettled([loadJobs()]);
      setNotice('Job deleted.');
    } catch (err) {
      setError(presentActionError(err, 'delete'));
    } finally {
      actionLock.current = false;
      setDeletingJobId(null);
    }
  }

  async function handleRetryJob(id: number, replacement?: ResumeSelection): Promise<boolean> {
    if (actionLock.current) return false;
    actionLock.current = true;
    setNotice('');
    setRetryingJobId(id);
    setError(null);
    try {
      const response = await fetch(`/api/analysis/jobs/${id}/retry`, {
        method: 'POST',
        headers: replacement ? { 'Content-Type': 'application/json' } : undefined,
        body: replacement ? JSON.stringify(replacement) : undefined
      });
      const data = await readJson(response);
      if (!response.ok) {
        throw new AnalysisActionError(response.status, data.error || 'Failed to continue analysis job');
      }
      await Promise.allSettled([loadJobs()]);
      await Promise.allSettled([loadJobDetail(id)]);
      setNotice(replacement ? '' : 'Analysis continuation requested.');
      return true;
    } catch (err) {
      setError(presentActionError(err, 'continue'));
      return false;
    } finally {
      actionLock.current = false;
      setRetryingJobId(null);
    }
  }

  return {
    composing, setComposing, jobsLoadError, reportPanelRef, reportScrollRef, selectedJob, selectedReports,
    usageJob, calls, statusJob, effectiveReportKey, selectedReport, requestError, pricing,
    selectedDepthCost, hasEnoughCredits, models, quickModels, deepModels, selectedQuickId,
    selectedDeepId, handleRefresh, handleSubmit, handleVisibility, handleDeleteJob,
    handleRetryJob, before, setBefore, selectedJobId, setSelectedJobId, selectedReportKey,
    setSelectedReportKey, setQuickModelConfigId, setDeepModelConfigId, ticker, setTicker,
    tradeDate, setTradeDate, realtimeData, setRealtimeData, language, setLanguage, depth,
    setDepth, submitting, deletingJobId, changingVisibilityJobId, retryingJobId, error,
    setError, invalidField, setInvalidField, notice, setNotice, refreshing,
    isReportFullscreen, setIsReportFullscreen, payload, loading, detail, detailError,
    detailLoading, reportLoading, loadJobs
  };
}

export type AnalysisState = ReturnType<typeof useAnalysis>;

// Worker metric counters (CONTRACTS §7): claimed/completed/failed/retried/skipped.
// Counters are process-local; the analysis worker's periodic worker_metrics event
// reports them alongside its existing fields (additive, nothing renamed).

export const METRIC_NAMES = ['claimed', 'completed', 'failed', 'retried', 'skipped'] as const;
export type MetricName = (typeof METRIC_NAMES)[number];

export type MetricSnapshot = Record<MetricName, number>;

export interface WorkerMetrics {
  inc(name: MetricName, by?: number): void;
  snapshot(): MetricSnapshot;
  reset(): void;
}

export function createMetrics(): WorkerMetrics {
  const counters: MetricSnapshot = { claimed: 0, completed: 0, failed: 0, retried: 0, skipped: 0 };
  return {
    inc(name, by = 1) {
      counters[name] += by;
    },
    snapshot() {
      return { ...counters };
    },
    reset() {
      for (const name of METRIC_NAMES) counters[name] = 0;
    },
  };
}

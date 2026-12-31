// SWR pauses its interval while hidden/offline and deduplicates shared keys.
export const pollingDefaults = {
  dedupingInterval: 2000,
  refreshWhenHidden: false,
  refreshWhenOffline: false,
  revalidateOnFocus: true,
  errorRetryCount: 3,
  errorRetryInterval: 5000
};

/**
 * Named polling intervals (ms). Components must reference these constants
 * instead of scattering literal intervals (CONTRACTS §5.2).
 */
export const POLL_INTERVALS = {
  /** Analysis queue list while any job is queued/running. */
  analysisQueueLive: 7000,
  /** Analysis job detail / single report while the job is live. */
  analysisDetailLive: 5000,
  /** Paper portfolio while an AI analysis run is active. */
  paperRunsActive: 10000,
  /** Paper portfolio with open positions (quote freshness recheck). */
  paperPositionsOpen: 30000,
  /** Stock detail quote/daily-price recheck. */
  marketDetail: 30000,
  /** Admin jobs activity feed (drives router.refresh on change). */
  adminActivity: 5000,
  /** Recently deleted jobs list. */
  recentlyDeleted: 10000
} as const;

export type PollInterval = (typeof POLL_INTERVALS)[keyof typeof POLL_INTERVALS];

/**
 * Interval callback shape shared by every live surface: poll at `liveMs`
 * while the predicate holds, otherwise stop (0). Keeps SWR from polling
 * finished work.
 */
export function liveInterval<T>(predicate: (data: T | undefined) => boolean, liveMs: number) {
  return (data: T | undefined) => (predicate(data) ? liveMs : 0);
}

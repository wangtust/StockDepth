/**
 * Analysis-domain display helpers.
 *
 * Analysis dates are anchored to Asia/Shanghai (the market the product
 * trades around); formatting must be SSR/client consistent, so callers
 * pass explicit Date objects.
 */

const shanghaiDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

/** `YYYY-MM-DD` in Asia/Shanghai for the given instant. */
export function formatAnalysisDate(date: Date): string {
  const parts = shanghaiDate.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value || "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

/** Today's analysis date (Asia/Shanghai) as an `<input type="date">` value. */
export function todayAnalysisDate(now: Date = new Date()): string {
  return formatAnalysisDate(now);
}

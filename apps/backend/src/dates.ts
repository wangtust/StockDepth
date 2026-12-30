/**
 * Trade-date helpers shared by the analysis and paper domains. The default
 * trade date is "today" in the market's timezone (Asia/Hong_Kong), matching
 * the former per-route `today()` implementations.
 */
export function todayInTradeZone(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value || '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}
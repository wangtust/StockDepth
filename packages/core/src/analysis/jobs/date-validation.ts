import {z} from 'zod';
export function isAnalysisDate(value:string) {
  return /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}
// An analysis reference date may be a weekend; it need not be an exchange session.
export const analysisDateSchema=z.string().trim().refine(isAnalysisDate,'The analysis date must be a valid date in YYYY-MM-DD format.');

export function todayInHongKong() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value || '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

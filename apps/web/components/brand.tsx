import { CandlestickChart } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Gradient brand tile with a candlestick glyph. */
export function BrandMark({
  className,
  glyphClassName
}: {
  className?: string;
  glyphClassName?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 text-white shadow-sm ring-1 ring-emerald-700/20',
        className
      )}
    >
      <span className="absolute inset-x-0 top-0 h-1/2 bg-white/20" />
      <CandlestickChart className={cn('relative size-5', glyphClassName)} strokeWidth={2.2} />
    </span>
  );
}

/** Brand mark plus wordmark. Use tone="dark" on dark surfaces. */
export function BrandWordmark({
  className,
  tone = 'light',
  markClassName
}: {
  className?: string;
  tone?: 'light' | 'dark';
  markClassName?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <BrandMark className={markClassName} />
      <span
        className={cn(
          'text-lg font-bold tracking-tight',
          tone === 'dark' ? 'text-white' : 'text-slate-950'
        )}
      >
        Stock
        <span className={tone === 'dark' ? 'text-emerald-400' : 'text-emerald-600'}>
          Depth
        </span>
      </span>
    </span>
  );
}

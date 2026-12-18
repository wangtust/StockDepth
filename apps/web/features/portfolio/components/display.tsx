import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function formatMoney(cents: number, currency = 'USD') {
  const safeCents = Number.isFinite(cents) ? cents : 0;
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : 'USD';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: safeCurrency,
    maximumFractionDigits: 2
  }).format(safeCents / 100);
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value));
}

export function StatusLabel({ status }: { status: string }) {
  const className =
    status === 'complete'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : status === 'failed'
        ? 'border-red-200 bg-red-50 text-red-700'
        : status === 'running'
          ? 'border-blue-200 bg-blue-50 text-blue-700'
          : 'border-amber-200 bg-amber-50 text-amber-700';

  return (
    <span
      className={`inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-medium ${className}`}
    >
      {status}
    </span>
  );
}

export function MetricCard({
  title,
  value,
  valueClassName,
  icon
}: {
  title: string;
  value: string;
  valueClassName?: string;
  icon: ReactNode;
}) {
  return (
    <Card className="rounded-lg border-slate-200 py-5 shadow-sm">
      <CardContent className="px-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{title}</p>
            <p
              className={cn(
                'mt-2 truncate text-2xl font-semibold text-slate-950',
                valueClassName
              )}
            >
              {value}
            </p>
          </div>
          <div className="flex size-10 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white">
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

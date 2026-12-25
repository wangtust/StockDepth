import type { ComponentType, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Dashed placeholder for empty lists, tables, and panels. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
  className
}: {
  icon?: ComponentType<{ className?: string }>;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center',
        className
      )}
    >
      {Icon && (
        <span className="flex size-11 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-slate-200/80">
          <Icon className="size-5 text-slate-400" />
        </span>
      )}
      <p className="mt-4 text-sm font-medium text-slate-950">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
          {description}
        </p>
      )}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

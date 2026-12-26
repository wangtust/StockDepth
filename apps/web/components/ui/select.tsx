import * as React from 'react';
import { ChevronDown } from 'lucide-react';

import { cn } from '@/lib/utils';

/** Native select with consistent chrome and a chevron affordance. */
function Select({
  className,
  children,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <span data-slot="select-wrapper" className="relative block w-full">
      <select
        data-slot="select"
        className={cn(
          'border-input h-9 w-full appearance-none rounded-md border bg-card px-3 pr-8 text-sm shadow-xs transition-[color,box-shadow,border-color] outline-none hover:border-slate-300 focus-visible:border-emerald-500 focus-visible:ring-emerald-500/25 focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-slate-400"
      />
    </span>
  );
}

export { Select };

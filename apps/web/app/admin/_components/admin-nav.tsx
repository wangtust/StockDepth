'use client';

import { NavigationLink as Link } from '@/components/navigation-link';
import { usePathname } from 'next/navigation';
import { Bot, Coins, Cpu, Gauge, ListChecks, Server, UserRoundCog, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { href: '/admin', label: 'Overview', icon: Gauge },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/accounts', label: 'Accounts', icon: UserRoundCog },
  { href: '/admin/jobs', label: 'Jobs', icon: ListChecks },
  { href: '/admin/pricing', label: 'Pricing', icon: Coins },
  { href: '/admin/models', label: 'Models', icon: Cpu },
  { href: '/admin/system', label: 'System', icon: Server }
];

export function AdminBrand() {
  return (
    <Link href="/admin" className="flex items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50">
      <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 text-white shadow-sm">
        <Bot className="size-4.5" strokeWidth={2.2} />
      </span>
      <span className="ml-2.5 text-lg font-bold tracking-tight text-slate-950">
        Admin
      </span>
    </Link>
  );
}

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Admin navigation" className="scrollbar-slim flex min-w-0 gap-1 overflow-x-auto p-0.5 lg:block lg:overflow-x-visible">
      {navItems.map((item) => {
        const active =
          pathname === item.href || (item.href !== '/admin' && pathname.startsWith(`${item.href}/`));

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'group flex min-w-max items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors lg:min-w-0',
              active
                ? 'bg-slate-950 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
            )}
          >
            <item.icon
              className={cn(
                'h-4 w-4 shrink-0 transition-colors',
                active ? 'text-emerald-300' : 'text-slate-400 group-hover:text-slate-600'
              )}
            />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

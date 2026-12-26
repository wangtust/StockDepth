'use client';

import { useEffect, useState } from 'react';
import { NavigationLink } from '@/components/navigation-link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { BrandMark } from '@/components/brand';
import { cn } from '@/lib/utils';
import {
  Activity,
  BarChart3,
  BriefcaseBusiness,
  CandlestickChart,
  Globe,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  UserCircle
} from 'lucide-react';

const navGroups = [
  {
    label: 'Research',
    items: [
      { href: '/dashboard/analysis', icon: BarChart3, label: 'Analysis' },
      { href: '/public/jobs', icon: Globe, label: 'Public analyses' },
      { href: '/dashboard/stocks', icon: CandlestickChart, label: 'Stock' },
      { href: '/dashboard/portfolio', icon: BriefcaseBusiness, label: 'Portfolio' }
    ]
  },
  {
    label: 'Account',
    items: [
      { href: '/dashboard', icon: UserCircle, label: 'Account' },
      { href: '/dashboard/general', icon: Settings, label: 'General' },
      { href: '/dashboard/activity', icon: Activity, label: 'Activity' },
      { href: '/dashboard/security', icon: Shield, label: 'Security' }
    ]
  }
];

export default function DashboardLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    if (!isSidebarOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsSidebarOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isSidebarOpen]);

  const isActive = (href: string) =>
    pathname === href ||
    (href === '/dashboard/stocks' && pathname.startsWith('/dashboard/stocks/'));

  return (
    <div className="flex min-h-[calc(100dvh-65px)] w-full flex-col bg-slate-50">
      {/* Mobile header */}
      <div className="flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2.5">
          <BrandMark className="size-7" glyphClassName="size-3.5" />
          <span className="text-sm font-semibold tracking-tight text-slate-900">
            Workspace
          </span>
        </div>
        <Button
          aria-expanded={isSidebarOpen}
          aria-controls="dashboard-sidebar"
          className="-mr-2 rounded-lg"
          variant="ghost"
          size="icon"
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        >
          <Menu className="h-6 w-6" />
          <span className="sr-only">Toggle sidebar</span>
        </Button>
      </div>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {isSidebarOpen && (
          <button
            aria-label="Close sidebar"
            className="absolute inset-0 z-30 bg-slate-950/25 backdrop-blur-sm lg:hidden"
            onClick={() => setIsSidebarOpen(false)}
            type="button"
          />
        )}

        {/* Sidebar */}
        <aside
          id="dashboard-sidebar"
          className={cn(
            'absolute inset-y-0 left-0 z-40 w-64 shrink-0 transform transition-[transform,width] duration-300 ease-out lg:relative lg:inset-auto lg:z-auto lg:translate-x-0',
            isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
            isSidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64'
          )}
        >
          <div className="flex h-full flex-col border-r border-slate-200 bg-white shadow-xl lg:shadow-none">
            {/* Brand */}
            <div
              className={cn(
                'flex h-14 shrink-0 items-center border-b border-slate-100 px-3',
                isSidebarCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between'
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <BrandMark className="size-8" glyphClassName="size-4" />
                <span
                  className={cn(
                    'truncate text-sm font-bold tracking-tight text-slate-900 transition-opacity',
                    isSidebarCollapsed && 'lg:hidden'
                  )}
                >
                  Workspace
                </span>
              </span>
            </div>

            <nav
              aria-label="Workspace navigation"
              className="scrollbar-slim flex-1 overflow-y-auto px-2.5 py-3"
            >
              {navGroups.map((group, groupIndex) => (
                <div key={group.label} className={groupIndex > 0 ? 'mt-5' : undefined}>
                  <p
                    className={cn(
                      'px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400',
                      isSidebarCollapsed && 'lg:hidden'
                    )}
                  >
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const active = isActive(item.href);

                      return (
                        <NavigationLink
                          key={item.href}
                          href={item.href}
                          aria-current={active ? 'page' : undefined}
                          aria-label={isSidebarCollapsed ? item.label : undefined}
                          title={isSidebarCollapsed ? item.label : undefined}
                          onNavigate={() => setIsSidebarOpen(false)}
                          className={cn(
                            'group relative flex h-10 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors',
                            isSidebarCollapsed && 'lg:justify-center lg:px-0',
                            active
                              ? 'bg-emerald-50/80 text-emerald-950 ring-1 ring-emerald-100'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                          )}
                        >
                          {active && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-emerald-500"
                            />
                          )}
                          <item.icon
                            className={cn(
                              'size-[18px] shrink-0 transition-colors',
                              active
                                ? 'text-emerald-600'
                                : 'text-slate-400 group-hover:text-slate-600'
                            )}
                          />
                          <span
                            className={cn(
                              'truncate transition-opacity',
                              isSidebarCollapsed && 'lg:sr-only'
                            )}
                          >
                            {item.label}
                          </span>
                        </NavigationLink>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>

            {/* Credits hint */}
            <div
              className={cn(
                'shrink-0 border-t border-slate-100 p-2.5',
                isSidebarCollapsed && 'lg:hidden'
              )}
            >
              <div className="rounded-lg bg-slate-900 p-3 text-white">
                <p className="text-xs font-semibold">Research credits</p>
                <p className="mt-0.5 text-[11px] leading-4 text-slate-300">
                  Every analysis run spends credits from your balance.
                </p>
                <NavigationLink
                  href="/pricing"
                  onNavigate={() => setIsSidebarOpen(false)}
                  className="mt-2.5 inline-flex h-7 items-center rounded-md bg-emerald-500 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-400"
                >
                  Buy credits
                </NavigationLink>
              </div>
            </div>

            {/* Collapse toggle */}
            <div className="hidden shrink-0 border-t border-slate-100 p-2 lg:block">
              <Button
                aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className={cn(
                  'h-8 w-full rounded-lg text-slate-500 hover:text-slate-900',
                  isSidebarCollapsed && 'px-0'
                )}
                onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                size="icon"
                title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                type="button"
                variant="ghost"
              >
                {isSidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <>
                    <PanelLeftClose className="h-4 w-4" />
                    <span className="text-xs font-medium">Collapse</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </aside>

        {/* Main content */}
        <main className="min-w-0 flex-1 overflow-y-auto p-0 [overflow-wrap:anywhere]">
          {children}
        </main>
      </div>
    </div>
  );
}

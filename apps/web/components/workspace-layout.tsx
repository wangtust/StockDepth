'use client';

import { useEffect, useState } from 'react';
import { NavigationLink } from '@/components/navigation-link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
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

export default function WorkspaceLayout({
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

  const navItems = [
    { href: '/dashboard/analysis', icon: BarChart3, label: 'Analysis' },
    { href: '/public/jobs', icon: Globe, label: 'Public analyses' },
    { href: '/dashboard/stocks', icon: CandlestickChart, label: 'Stock' },
    { href: '/dashboard/portfolio', icon: BriefcaseBusiness, label: 'Portfolio' },
    { href: '/dashboard', icon: UserCircle, label: 'Account' },
    { href: '/dashboard/general', icon: Settings, label: 'General' },
    { href: '/dashboard/activity', icon: Activity, label: 'Activity' },
    { href: '/dashboard/security', icon: Shield, label: 'Security' }
  ];

  return (
    <div className="flex min-h-[calc(100dvh-61px)] w-full flex-col bg-slate-50">
      {/* Mobile header */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-2 backdrop-blur lg:hidden">
        <div className="flex items-center">
          <span className="font-medium">Dashboard</span>
        </div>
        <Button
          aria-expanded={isSidebarOpen}
          aria-controls="dashboard-sidebar"
          className="-mr-2 rounded-md"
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
            className="absolute inset-0 z-30 bg-slate-950/20 backdrop-blur-sm lg:hidden"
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
            isSidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-[208px]'
          )}
        >
          <div className="flex h-full flex-col border-r border-slate-200 bg-white/80 shadow-xl backdrop-blur-xl lg:bg-white lg:shadow-none">
            <div
              className={cn(
                'flex h-14 shrink-0 items-center border-b border-slate-200 px-3',
                isSidebarCollapsed ? 'lg:justify-center' : 'justify-between'
              )}
            >
              <span
                className={cn(
                  'text-xs font-semibold tracking-wide text-slate-500 transition-opacity',
                  isSidebarCollapsed && 'lg:hidden'
                )}
              >
                Workspace
              </span>
              <Button
                aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="hidden size-8 rounded-md text-slate-600 hover:text-slate-950 lg:inline-flex"
                onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                size="icon"
                title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                type="button"
                variant="ghost"
              >
                {isSidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </Button>
            </div>

            <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto p-3">
              {navItems.map((item) => {
                const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));

                return (
                  <Button
                    key={item.href}
                    asChild
                    aria-label={item.label}
                    title={isSidebarCollapsed ? item.label : undefined}
                    variant={isActive ? 'secondary' : 'ghost'}
                    className={cn(
                      'my-1 h-10 w-full rounded-md shadow-none',
                      isSidebarCollapsed ? 'lg:justify-center lg:px-0' : 'justify-start',
                      isActive
                        ? 'bg-[#eaf3ff] text-[#005dbb] hover:bg-[#e1efff] hover:text-[#005dbb]'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                    )}
                  >
                    <NavigationLink href={item.href} aria-current={isActive ? 'page' : undefined} onNavigate={() => setIsSidebarOpen(false)}>
                      <item.icon className="h-4 w-4" />
                      <span className={cn('transition-opacity', isSidebarCollapsed && 'lg:sr-only')}>
                        {item.label}
                      </span>
                    </NavigationLink>
                  </Button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main content */}
        <main className="min-w-0 flex-1 overflow-y-auto p-0 [overflow-wrap:anywhere]">{children}</main>
      </div>
    </div>
  );
}

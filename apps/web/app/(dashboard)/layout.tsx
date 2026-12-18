'use client';

import Link from 'next/link';
import { use, useState, Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { BrandMark } from '@/components/brand-mark';
import { Globe, Home, LogOut, ShieldCheck } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { signOut } from '@/app/(login)/actions';
import WorkspaceLayout from '@/components/workspace-layout';
import { useRouter, useSelectedLayoutSegment } from 'next/navigation';
import type { User } from '@stockdepth/core/db/schema';
import useSWR, { useSWRConfig } from 'swr';
import { safeJson } from '@/lib/http/safe-json';

const fetcher = (url: string) => fetch(url).then(safeJson);

type PublicUser = Omit<User, 'passwordHash'> & {
  inviteCode?: string | null;
};

function UserMenu() {
  const { mutate } = useSWRConfig();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { data: user } = useSWR<PublicUser>('/api/user', fetcher);
  const router = useRouter();
  const isPlatformAdmin =
    user?.status === 'active' &&
    (user.role === 'admin' || user.role === 'super_admin');

  async function handleSignOut() {
    await signOut();
    await mutate(() => true, undefined, { revalidate: false });
    router.push('/');
  }

  if (!user) {
    return (
      <>
        <Link
          href="/pricing"
          className="text-sm font-medium text-gray-700 hover:text-gray-900"
        >
          Pricing
        </Link>
        <Button asChild className="rounded-full px-3 sm:px-4">
          <Link href="/sign-up">Sign Up</Link>
        </Button>
      </>
    );
  }

  return (
    <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
      <DropdownMenuTrigger id="account-menu-trigger" aria-controls="account-menu-content">
        <Avatar className="cursor-pointer size-9">
          <AvatarImage alt={user.name || ''} />
          <AvatarFallback>
            {user.email
              .split(' ')
              .map((n) => n[0])
              .join('')}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent id="account-menu-content" aria-labelledby="account-menu-trigger" align="end" className="flex flex-col gap-1">
        <DropdownMenuItem className="cursor-pointer">
          <Link href="/dashboard" className="flex w-full items-center">
            <Home className="mr-2 h-4 w-4" />
            <span>Dashboard</span>
          </Link>
        </DropdownMenuItem>
        {isPlatformAdmin && (
          <DropdownMenuItem className="cursor-pointer">
            <Link href="/admin" className="flex w-full items-center">
              <ShieldCheck className="mr-2 h-4 w-4" />
              <span>Admin</span>
            </Link>
          </DropdownMenuItem>
        )}
        <form action={handleSignOut} className="w-full">
          <button type="submit" className="flex w-full">
            <DropdownMenuItem className="w-full flex-1 cursor-pointer">
              <LogOut className="mr-2 h-4 w-4" />
              <span>Sign out</span>
            </DropdownMenuItem>
          </button>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Header() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="max-w-[2560px] mx-auto px-3 sm:px-6 lg:px-7 py-3 flex justify-between items-center">
        <Link href="/" className="flex items-center">
          <BrandMark />
          <span className="ml-1.5 text-base sm:text-lg font-semibold tracking-tight text-slate-950">
            StockDepth
          </span>
        </Link>
        <div className="flex items-center gap-2 sm:gap-4">
          <Suspense fallback={<div className="h-9" />}>
            <Link href="/public/jobs" aria-label="Public analyses" className="text-sm font-medium text-slate-600 hover:text-primary">
              <span className="hidden sm:inline">Public analyses</span>
              <Globe className="size-5 sm:hidden" />
            </Link>
            <UserMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const showWorkspace = segment === 'dashboard' || segment === 'public';

  return (
    <section className="flex flex-col min-h-screen">
      <Header />
      {showWorkspace ? <WorkspaceLayout>{children}</WorkspaceLayout> : children}
    </section>
  );
}

'use client';

import Link from 'next/link';
import { useState, Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { BrandWordmark } from '@/components/brand';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Globe, Home, LogOut, ShieldCheck } from 'lucide-react';
import { signOut } from '@/app/(login)/actions';
import { useRouter } from 'next/navigation';
import { User } from '@core/db/schema';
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
          className="hidden text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:block"
        >
          Pricing
        </Link>
        <Button asChild variant="ghost" className="hidden rounded-lg sm:inline-flex">
          <Link href="/sign-in">Sign in</Link>
        </Button>
        <Button asChild variant="brand" className="rounded-lg">
          <Link href="/sign-up">Sign Up</Link>
        </Button>
      </>
    );
  }

  const initials = (user.name || user.email)
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
      <DropdownMenuTrigger
        id="account-menu-trigger"
        aria-controls="account-menu-content"
        className="rounded-full outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-emerald-500/60"
      >
        <Avatar className="size-9 cursor-pointer ring-2 ring-card transition-shadow hover:ring-emerald-200">
          <AvatarImage alt={user.name || ''} />
          <AvatarFallback className="bg-slate-900 text-xs font-semibold text-white">
            {initials || 'U'}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        id="account-menu-content"
        aria-labelledby="account-menu-trigger"
        align="end"
        className="flex w-60 flex-col gap-0.5"
      >
        <DropdownMenuLabel className="px-2.5 py-2">
          <p className="truncate text-sm font-semibold text-foreground">
            {user.name || 'Account'}
          </p>
          <p className="mt-0.5 truncate text-xs font-normal text-muted-foreground">
            {user.email}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="my-1" />
        <DropdownMenuItem className="cursor-pointer rounded-md" asChild>
          <Link href="/dashboard" className="flex w-full items-center">
            <Home className="mr-2 h-4 w-4" />
            <span>Dashboard</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem className="cursor-pointer rounded-md" asChild>
          <Link href="/public/jobs" className="flex w-full items-center">
            <Globe className="mr-2 h-4 w-4" />
            <span>Public analyses</span>
          </Link>
        </DropdownMenuItem>
        {isPlatformAdmin && (
          <DropdownMenuItem className="cursor-pointer rounded-md" asChild>
            <Link href="/admin" className="flex w-full items-center">
              <ShieldCheck className="mr-2 h-4 w-4" />
              <span>Admin</span>
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator className="my-1" />
        <form action={handleSignOut} className="w-full">
          <button type="submit" className="flex w-full">
            <DropdownMenuItem className="w-full flex-1 cursor-pointer rounded-md text-muted-foreground">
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
    <header className="sticky top-0 z-30 border-b border-border bg-card/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[2560px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
          aria-label="StockDepth home"
        >
          <BrandWordmark />
        </Link>
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          <Suspense fallback={<div className="h-9" />}>
            <Link
              href="/public/jobs"
              className="hidden rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:block"
            >
              Public analyses
            </Link>
            <UserMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <section className="flex min-h-screen flex-col">
      <Header />
      {children}
    </section>
  );
}

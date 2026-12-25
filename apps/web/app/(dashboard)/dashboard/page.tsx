'use client';

import { Suspense, useEffect, useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { Copy, Gift, WalletCards } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { PageHeader } from '@/components/page-header';
import { User } from '@core/db/schema';
import { safeJson } from '@/lib/http/safe-json';
import { RecentlyDeletedJobs } from '@/components/recently-deleted-jobs';

type AccountCredits = {
  analysisCredits?: number | null;
} | null;

type PublicUser = Omit<User, 'passwordHash'> & {
  inviteCode?: string | null;
};

const fetcher = (url: string) => fetch(url).then(safeJson);

function CreditBalanceSkeleton() {
  return (
    <Card className="h-[190px] animate-pulse">
      <CardHeader>
        <div className="h-4 w-32 rounded bg-slate-100" />
      </CardHeader>
      <CardContent>
        <div className="h-10 w-48 rounded bg-slate-100" />
      </CardContent>
    </Card>
  );
}

function CreditBalance() {
  const { data: account } = useSWR<AccountCredits>('/api/account', fetcher);

  return (
    <Card className="overflow-hidden">
      <div aria-hidden="true" className="h-1 bg-gradient-to-r from-emerald-400 via-emerald-500 to-teal-500" />
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <WalletCards className="h-4 w-4" />
          </span>
          Credit Balance
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-3xl font-bold tracking-tight text-slate-950 tabular">
              {account?.analysisCredits ?? 0}
              <span className="ml-2 text-base font-medium text-muted-foreground">credits</span>
            </p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Credits are yours only and are consumed when you start analysis runs.
            </p>
          </div>
          <Button asChild variant="brand" className="rounded-lg">
            <Link href="/pricing">Buy Credits</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function InviteCodeSkeleton() {
  return (
    <Card className="h-[220px] animate-pulse">
      <CardHeader>
        <div className="h-4 w-28 rounded bg-slate-100" />
      </CardHeader>
      <CardContent>
        <div className="h-14 rounded-lg bg-slate-100" />
      </CardContent>
    </Card>
  );
}

function InviteCodeCard() {
  const { data: user } = useSWR<PublicUser>('/api/user', fetcher);
  const [copied, setCopied] = useState(false);
  const [inviteUrl, setInviteUrl] = useState('');
  const inviteCode = user?.inviteCode || '';
  // Build the share URL only after mount so server and client agree on the
  // first paint; the link appears in the same position once available.
  useEffect(() => {
    setInviteUrl(inviteCode ? `${window.location.origin}/sign-up?inviteCode=${inviteCode}` : '');
  }, [inviteCode]);

  async function copyInviteCode() {
    const value = inviteUrl || inviteCode;
    if (!value) {
      return;
    }

    await navigator.clipboard.writeText(value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <Gift className="h-4 w-4" />
          </span>
          Invite Code
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-5">
          <div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex min-h-14 flex-1 items-center rounded-lg border border-slate-200 bg-slate-50 px-4 font-mono text-2xl font-semibold tracking-[0.24em] text-slate-950 tabular">
                {inviteCode || '------'}
              </div>
              <Button
                type="button"
                className="rounded-lg"
                variant="outline"
                disabled={!inviteCode}
                onClick={copyInviteCode}
              >
                <Copy className="h-4 w-4" />
                {copied ? 'Copied' : 'Copy Link'}
              </Button>
            </div>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Share this six-letter code with a new user. When they sign up with
              it, you receive 5 bonus credits.
            </p>
          </div>

          {inviteUrl && (
            <div className="truncate rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
              {inviteUrl}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function AccountPage() {
  return (
    <section className="flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <PageHeader
          title="Account"
          description="Your credit balance, invite code, and recently deleted jobs."
        />
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <Suspense fallback={<CreditBalanceSkeleton />}>
            <CreditBalance />
          </Suspense>
          <Suspense fallback={<InviteCodeSkeleton />}>
            <InviteCodeCard />
          </Suspense>
        </div>
        <RecentlyDeletedJobs />
      </div>
    </section>
  );
}

'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BrandWordmark } from '@/components/brand';
import {
  ArrowRight,
  CandlestickChart,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { signIn, signUp } from './actions';
import { ActionState } from '@/lib/auth/action-state';

const highlights = [
  {
    icon: CandlestickChart,
    title: 'Market, news, and risk agents',
    body: 'Separate research roles debate before a single memo is written.'
  },
  {
    icon: FileText,
    title: 'Decision-grade reports',
    body: 'Structured sections you can review, save, and share with your desk.'
  },
  {
    icon: ShieldCheck,
    title: 'Paper trading with guardrails',
    body: 'Simulated portfolios validate quotes before any decision executes.'
  }
];

export function Login({ mode = 'signin' }: { mode?: 'signin' | 'signup' }) {
  const [sendingCode, setSendingCode] = useState(false);
  const [codeMessage, setCodeMessage] = useState('');
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  async function sendCode(event: React.MouseEvent<HTMLButtonElement>) {
    const emailInput = event.currentTarget.form?.elements.namedItem('email') as HTMLInputElement | null;
    if (!emailInput?.reportValidity() || sendingCode || cooldown > 0) return;
    setSendingCode(true); setCodeMessage('');
    try {
      const response = await fetch('/api/auth/signup-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: emailInput.value }) });
      const result = await response.json();
      setCodeMessage(result.error || result.success || 'Unable to send code.');
      if (response.ok) setCooldown(60);
    } catch { setCodeMessage('Unable to send code. Please try again.'); }
    finally { setSendingCode(false); }
  }
  const searchParams = useSearchParams();
  const redirect = searchParams.get('redirect');
  const priceId = searchParams.get('priceId');
  const credits = searchParams.get('credits');
  const packId = searchParams.get('packId');
  const inviteCode = searchParams.get('inviteCode') || '';
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    mode === 'signin' ? signIn : signUp,
    { error: '' }
  );
  const switchSearchParams = new URLSearchParams();
  if (redirect) switchSearchParams.set('redirect', redirect);
  if (priceId) switchSearchParams.set('priceId', priceId);
  if (credits) switchSearchParams.set('credits', credits);
  if (packId) switchSearchParams.set('packId', packId);
  if (inviteCode) switchSearchParams.set('inviteCode', inviteCode);
  const switchHref = `${mode === 'signin' ? '/sign-up' : '/sign-in'}${
    switchSearchParams.size ? `?${switchSearchParams.toString()}` : ''
  }`;

  return (
    <div className="flex min-h-[100dvh]">
      {/* Brand panel */}
      <aside className="relative hidden w-[46%] max-w-[640px] flex-col justify-between overflow-hidden bg-slate-950 p-10 text-white lg:flex xl:p-14">
        <div aria-hidden="true" className="absolute inset-0 bg-grid" />
        <div aria-hidden="true" className="absolute inset-0 bg-glow" />
        <div
          aria-hidden="true"
          className="absolute -top-32 -right-32 size-96 rounded-full bg-emerald-500/10 blur-3xl"
        />

        <div className="relative">
          <BrandWordmark tone="dark" />
        </div>

        <div className="relative">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-3 py-1.5 text-sm text-emerald-100">
            <Sparkles className="h-4 w-4" />
            Multi-agent equity research workspace
          </div>
          <h2 className="max-w-md text-3xl font-semibold tracking-tight text-white xl:text-4xl">
            Research that argues both sides before it decides.
          </h2>
          <ul className="mt-10 space-y-6">
            {highlights.map((item) => (
              <li key={item.title} className="flex gap-4">
                <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-emerald-300">
                  <item.icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-white">
                    {item.title}
                  </span>
                  <span className="mt-1 block max-w-sm text-sm leading-6 text-slate-400">
                    {item.body}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs leading-5 text-slate-500">
          StockDepth is for research and paper trading. Analysis results are not
          investment advice.
        </p>
      </aside>

      {/* Form panel */}
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-md">
          <div className="lg:hidden">
            <BrandWordmark />
          </div>

          <div className="mt-8 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-raised sm:mt-0 sm:p-8">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
              {mode === 'signin' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {mode === 'signin'
                ? 'Sign in to your research workspace to manage analyses, portfolios, and reports.'
                : 'Verify your email to start running multi-agent analyses on the workspace.'}
            </p>

            <form className="mt-8 space-y-5" action={formAction}>
              <input type="hidden" name="redirect" value={redirect || ''} />
              <input type="hidden" name="priceId" value={priceId || ''} />
              <input type="hidden" name="credits" value={credits || ''} />
              <input type="hidden" name="packId" value={packId || ''} />
              <div>
                <Label
                  htmlFor="email"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  Email
                </Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  defaultValue={state.email}
                  required
                  maxLength={255}
                  className="h-10 rounded-lg"
                  placeholder="you@fund.com"
                />
              </div>

              <div>
                <Label
                  htmlFor="password"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  Password
                </Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={
                    mode === 'signin' ? 'current-password' : 'new-password'
                  }
                  defaultValue={state.password}
                  required
                  minLength={8}
                  maxLength={100}
                  className="h-10 rounded-lg"
                  placeholder="Enter your password"
                />
              </div>

              {mode === 'signup' && <div className="space-y-2">
                <Label htmlFor="verificationCode" className="block text-sm font-medium text-slate-700">Email verification code</Label>
                <div className="flex gap-2">
                  <Input id="verificationCode" name="verificationCode" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="6-digit code" className="h-10 rounded-lg" />
                  <Button type="button" variant="outline" className="h-10 shrink-0 rounded-lg" onClick={sendCode} disabled={sendingCode || cooldown > 0}>
                    {sendingCode ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Send code'}
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">Verify your email before registering. Code valid for 10 minutes.</p>
                {codeMessage && <p role="status" className="text-sm">{codeMessage}</p>}
              </div>}

              {mode === 'signup' && (
                <div>
                  <Label
                    htmlFor="inviteCode"
                    className="mb-2 block text-sm font-medium text-slate-700"
                  >
                    Invite Code
                  </Label>
                  <Input
                    id="inviteCode"
                    name="inviteCode"
                    type="text"
                    autoComplete="off"
                    defaultValue={inviteCode}
                    maxLength={6}
                    className="h-10 rounded-lg uppercase"
                    placeholder="Optional"
                    onChange={(event) => {
                      event.currentTarget.value =
                        event.currentTarget.value.toUpperCase();
                    }}
                  />
                </div>
              )}

              {state?.error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700" role="alert">
                  {state.error}
                </div>
              )}

              <div>
                <Button
                  type="submit"
                  variant="brand"
                  className="h-10 w-full rounded-lg text-sm font-semibold"
                  disabled={pending}
                >
                  {pending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Loading...
                    </>
                  ) : mode === 'signin' ? (
                    <>
                      Sign in
                      <ArrowRight className="h-4 w-4" />
                    </>
                  ) : (
                    'Sign up'
                  )}
                </Button>
              </div>
            </form>

            <div className="mt-8">
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="bg-white px-3 text-muted-foreground">
                    {mode === 'signin'
                      ? 'New to StockDepth?'
                      : 'Already have an account?'}
                  </span>
                </div>
              </div>

              <div className="mt-6">
                <Link
                  href={switchHref}
                  className="flex w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                >
                  {mode === 'signin'
                    ? 'Create an account'
                    : 'Sign in to existing account'}
                </Link>
              </div>
            </div>
          </div>

          <p className="mt-6 text-center text-xs leading-5 text-slate-400 lg:hidden">
            StockDepth is for research and paper trading. Analysis results are
            not investment advice.
          </p>
        </div>
      </main>
    </div>
  );
}

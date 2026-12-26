import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Bell,
  Bot,
  BriefcaseBusiness,
  CandlestickChart,
  CheckCircle2,
  Clock3,
  Coins,
  FileText,
  Globe2,
  LineChart,
  Newspaper,
  ShieldCheck,
  Sparkles,
  WalletCards
} from 'lucide-react';

const agentFlow = [
  {
    name: 'Market Agent',
    status: 'reading price action',
    icon: CandlestickChart,
    state: 'done'
  },
  {
    name: 'News Agent',
    status: 'checking catalysts',
    icon: Newspaper,
    state: 'done'
  },
  {
    name: 'Risk Agent',
    status: 'stress testing exposure',
    icon: ShieldCheck,
    state: 'running'
  },
  {
    name: 'Portfolio Agent',
    status: 'drafting allocation view',
    icon: WalletCards,
    state: 'queued'
  }
];

const reportSections = [
  'Trend and momentum',
  'Fundamental quality',
  'News and sentiment',
  'Position sizing notes',
  'Bull and bear debate',
  'Final decision memo'
];

const markets = [
  ['AAPL', '+1.84%', 'Buy zone forming', true],
  ['PDD', '-0.62%', 'Margin pressure watched', false],
  ['0700.HK', '+2.31%', 'China tech rebound', true],
  ['002714.SZ', '+0.48%', 'Cycle data improving', true]
] as const;

const features = [
  {
    icon: Bot,
    title: 'Agent debate, not one-shot text',
    body: 'Market, news, sentiment, fundamentals, trader, and risk roles produce separate views before the final portfolio memo.'
  },
  {
    icon: Globe2,
    title: 'US, Hong Kong, and A-share coverage',
    body: 'Ticker-specific sources for global equities while keeping Chinese market coverage readable for A/HK names.'
  },
  {
    icon: FileText,
    title: 'Reports built for decisions',
    body: 'Every run ends in a structured memo: thesis, evidence, debate, position sizing, and a final decision you can audit.'
  },
  {
    icon: BriefcaseBusiness,
    title: 'Paper portfolio with guardrails',
    body: 'Simulated positions, watchlists, and AI-suggested trades that validate quotes and risk checks before executing.'
  },
  {
    icon: LineChart,
    title: 'Historical decision charts',
    body: 'Overlay past model decisions on daily prices to see how each recommendation aged after publication.'
  },
  {
    icon: Coins,
    title: 'Usage-based research lab',
    body: 'Accounts, pricing, and analysis credits stay in StockDepth before the analysis engine is ever called.'
  }
];

const pipeline = [
  {
    step: '01',
    icon: BarChart3,
    title: 'Configure the run',
    body: 'Pick a ticker, analysis date, report language, depth, and the quick and deep models for the job.'
  },
  {
    step: '02',
    icon: Clock3,
    title: 'Agents do the research',
    body: 'The queue tracks every model call, tool result, and token as the agents gather evidence and debate.'
  },
  {
    step: '03',
    icon: BadgeCheck,
    title: 'Review and act',
    body: 'Read the saved memo, compare it against later prices, and route decisions into your paper portfolio.'
  }
];

export default function HomePage() {
  return (
    <main className="bg-slate-950 text-white">
      {/* Hero */}
      <section className="relative flex min-h-[calc(100dvh-65px)] items-center overflow-hidden">
        <div aria-hidden="true" className="absolute inset-0 bg-grid" />
        <div aria-hidden="true" className="absolute inset-0 bg-glow" />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-slate-950 to-transparent"
        />

        <div className="relative mx-auto grid max-w-7xl gap-14 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_520px] lg:px-8 lg:py-24">
          <div className="flex min-h-[520px] flex-col justify-center">
            <div className="mb-7 inline-flex w-fit items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-3.5 py-1.5 text-sm text-emerald-100">
              <Sparkles className="h-4 w-4" />
              Multi-agent equity research workspace
            </div>
            <h1 className="max-w-4xl text-5xl font-bold tracking-tight text-white sm:text-6xl lg:text-7xl">
              Stock
              <span className="bg-gradient-to-r from-emerald-300 to-teal-300 bg-clip-text text-transparent">
                Depth
              </span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300 sm:text-xl">
              Turn tickers, market data, news, sentiment, fundamentals, and risk
              debate into structured investment reports that can be reviewed,
              saved, and billed by analysis run.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button
                asChild
                size="lg"
                variant="brand"
                className="h-12 rounded-xl px-6 text-base font-semibold shadow-lg shadow-emerald-500/20"
              >
                <Link href="/dashboard/analysis" prefetch={false}>
                  Start analysis
                  <ArrowRight className="h-5 w-5" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-12 rounded-xl border-white/15 bg-white/5 px-6 text-base text-white shadow-none backdrop-blur hover:bg-white/10 hover:text-white"
              >
                <Link href="/pricing">View plans</Link>
              </Button>
            </div>
            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-white/10 pt-8">
              {[
                ['4+', 'research agent roles'],
                ['3', 'markets covered'],
                ['6', 'report sections per run']
              ].map(([value, label]) => (
                <div key={label}>
                  <dt className="text-2xl font-bold text-white tabular">{value}</dt>
                  <dd className="mt-1 text-sm leading-5 text-slate-400">{label}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Live run product card */}
          <div className="relative flex items-center">
            <div
              aria-hidden="true"
              className="absolute -inset-6 rounded-[2rem] bg-emerald-400/10 blur-2xl"
            />
            <div className="relative w-full overflow-hidden rounded-2xl border border-white/10 bg-slate-900/80 shadow-2xl shadow-black/40 backdrop-blur">
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-400">
                    Live run
                  </p>
                  <h2 className="mt-1 text-2xl font-semibold tracking-tight text-white tabular">
                    NVDA · 2026-05-31
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-emerald-300/10 px-3 py-1 text-sm text-emerald-100">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-300 opacity-60" />
                    <span className="relative inline-flex size-2 rounded-full bg-emerald-300" />
                  </span>
                  running
                </span>
              </div>

              <div className="grid gap-3 p-5">
                {agentFlow.map((agent) => (
                  <div
                    key={agent.name}
                    className="grid grid-cols-[40px_1fr_auto] items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 text-emerald-300">
                      <agent.icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-white">{agent.name}</p>
                      <p className="truncate text-sm text-slate-400">{agent.status}</p>
                    </div>
                    {agent.state === 'done' && (
                      <span className="flex items-center gap-2 text-sm text-slate-300">
                        <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                        done
                      </span>
                    )}
                    {agent.state === 'running' && (
                      <span className="flex items-center gap-2 text-sm text-sky-300">
                        <span className="size-2 animate-pulse rounded-full bg-sky-300" />
                        running
                      </span>
                    )}
                    {agent.state === 'queued' && (
                      <span className="flex items-center gap-2 text-sm text-slate-400">
                        <span className="size-2 rounded-full bg-slate-500" />
                        queued
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="border-t border-white/10 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-slate-200">
                    <FileText className="h-5 w-5 text-sky-300" />
                    <span className="font-medium">Report sections</span>
                  </div>
                  <span className="text-sm text-slate-400 tabular">4 / 6</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {reportSections.map((section, index) => (
                    <div
                      key={section}
                      className="flex items-center gap-2 text-sm text-slate-300"
                    >
                      {index < 4 ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                      ) : (
                        <span className="size-4 shrink-0 rounded-full border border-slate-600" />
                      )}
                      <span className={index >= 4 ? 'text-slate-500' : undefined}>
                        {section}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Market coverage strip */}
      <section className="border-y border-slate-200 bg-white py-10 text-slate-950">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">
              Watchlist examples
            </p>
            <Link
              href="/dashboard/stocks"
              prefetch={false}
              className="text-sm font-medium text-emerald-700 hover:text-emerald-800"
            >
              Browse markets
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {markets.map(([ticker, move, note, up]) => (
              <div
                key={ticker}
                className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3.5 transition-colors hover:border-slate-300"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-slate-950 tabular">{ticker}</span>
                  <span
                    className={
                      up
                        ? 'rounded-full bg-emerald-50 px-2 py-0.5 text-sm font-medium text-emerald-700 tabular'
                        : 'rounded-full bg-rose-50 px-2 py-0.5 text-sm font-medium text-rose-700 tabular'
                    }
                  >
                    {move}
                  </span>
                </div>
                <p className="mt-1.5 truncate text-sm text-slate-600">{note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="bg-slate-50 py-20 text-slate-950">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
              Platform
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              Everything a research desk needs, in one workspace
            </h2>
            <p className="mt-4 text-lg leading-8 text-slate-600">
              From ticker input to a decision-grade report, StockDepth keeps the
              evidence trail, the models, and the paper trades in one place.
            </p>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-raised"
              >
                <div className="flex size-11 items-center justify-center rounded-xl bg-slate-950 text-emerald-300 transition-colors group-hover:bg-emerald-600 group-hover:text-white">
                  <feature.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-5 text-lg font-semibold tracking-tight">
                  {feature.title}
                </h3>
                <p className="mt-2.5 text-sm leading-6 text-slate-600">{feature.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pipeline */}
      <section className="bg-white py-20 text-slate-950">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">
                Research pipeline
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                From ticker input to a decision-grade report
              </h2>
              <p className="mt-4 text-lg leading-8 text-slate-600">
                The platform is designed around paid analysis runs: a user submits
                a ticker, StockDepth starts the analysis engine, and the web app
                stores the generated report for later review.
              </p>
              <Button
                asChild
                variant="outline"
                className="mt-8 rounded-xl border-slate-300"
              >
                <Link href="/public/jobs">
                  See public analyses
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
            <ol className="relative grid gap-4">
              {pipeline.map((item, index) => (
                <li
                  key={item.step}
                  className="relative rounded-2xl border border-slate-200/80 bg-slate-50/60 p-6"
                >
                  <div className="flex items-start gap-5">
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-emerald-300">
                      <item.icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold tracking-[0.2em] text-slate-400 tabular">
                        STEP {item.step}
                      </p>
                      <h3 className="mt-1.5 text-lg font-semibold tracking-tight">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {item.body}
                      </p>
                    </div>
                  </div>
                  {index < pipeline.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-4 left-1/2 h-4 w-px -translate-x-1/2 bg-slate-200"
                    />
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Report preview */}
      <section className="bg-slate-50 py-20 text-slate-950">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
              Output
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              A memo your future self can audit
            </h2>
            <p className="mt-4 text-lg leading-8 text-slate-600">
              Reports are saved per run with the models, duration, and recorded
              usage attached. Historical decision charts show how each call aged
              against later daily closes.
            </p>
            <ul className="mt-8 space-y-3">
              {[
                'English or Chinese reports, chosen per run',
                'Public sharing with anonymous authorship',
                'Token and cost accounting on every job'
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-slate-700">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-raised sm:p-8">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold tracking-tight">Final decision memo</p>
                  <p className="text-xs text-slate-500 tabular">NVDA · 2026-05-31 · English</p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-100">
                BUY · 72% confidence
              </span>
            </div>
            <div className="mt-5 space-y-3 text-sm leading-6 text-slate-600">
              <p className="font-semibold text-slate-950">Trend and momentum</p>
              <p>
                Price holds above the rising 20-day mean while breadth improves;
                momentum agents flag continuation with elevated relative volume.
              </p>
              <p className="font-semibold text-slate-950">Bull and bear debate</p>
              <p>
                Bulls cite datacenter demand; bears argue concentration risk. The
                risk agent sizes the position to survive a 12% adverse gap.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                {['Position sizing noted', 'Risk checks passed', 'Saved to library'].map(
                  (tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"
                    >
                      {tag}
                    </span>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing CTA */}
      <section className="bg-white py-20 text-slate-950">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-slate-950 px-6 py-14 text-center text-white sm:px-14">
            <div aria-hidden="true" className="absolute inset-0 bg-grid" />
            <div aria-hidden="true" className="absolute inset-0 bg-glow" />
            <div className="relative">
              <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-3.5 py-1.5 text-sm text-emerald-100">
                <Bell className="h-4 w-4" />
                Usage-based credits
              </div>
              <h2 className="mx-auto max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
                Pay per run, not per month
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-lg leading-8 text-slate-300">
                Buy analysis credits when you need them. Larger packs include a
                better per-credit rate, and credits never expire.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Button
                  asChild
                  size="lg"
                  variant="brand"
                  className="h-12 rounded-xl px-6 text-base font-semibold"
                >
                  <Link href="/pricing">
                    View plans
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-12 rounded-xl border-white/15 bg-white/5 px-6 text-base text-white hover:bg-white/10 hover:text-white"
                >
                  <Link href="/sign-up">Create an account</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-slate-950 py-14 text-slate-400">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <p className="text-lg font-bold tracking-tight text-white">
                Stock<span className="text-emerald-400">Depth</span>
              </p>
              <p className="mt-3 max-w-xs text-sm leading-6">
                Multi-agent stock research and paper trading. Reports are research
                output, not investment advice.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Product</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {[
                  ['/dashboard/analysis', 'Analysis queue'],
                  ['/dashboard/stocks', 'Markets'],
                  ['/dashboard/portfolio', 'Paper portfolio'],
                  ['/public/jobs', 'Public analyses']
                ].map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} className="transition-colors hover:text-white">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Account</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {[
                  ['/pricing', 'Pricing'],
                  ['/sign-in', 'Sign in'],
                  ['/sign-up', 'Create account']
                ].map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} className="transition-colors hover:text-white">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Markets</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>United States</li>
                <li>Hong Kong (HKEX)</li>
                <li>China A-shares (SSE/SZSE)</li>
              </ul>
            </div>
          </div>
          <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} StockDepth. Apache-2.0.</p>
            <p>Analysis results are not investment advice. Market data belongs to its providers.</p>
          </div>
        </div>
      </footer>
    </main>
  );
}

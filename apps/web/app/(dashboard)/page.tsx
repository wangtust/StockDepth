import Link from 'next/link';
import { ArrowRight, ChartNoAxesCombined, ChevronRight, FileText, Layers, Scale } from 'lucide-react';

const features = [
  { icon: ChartNoAxesCombined, title: 'Read the market', body: 'Review price action, financial results and recent news for a stock you follow.' },
  { icon: Scale, title: 'Compare both sides', body: 'See where the bull and bear cases differ and which risks could change the conclusion.' },
  { icon: Layers, title: 'Test an idea', body: 'Build a watchlist and track simulated trades in a paper portfolio.' }
];

function ResearchPreview() {
  const prices = [112,108,109,100,103,98,93,78,82,76,80,91,89,94,86,78,72,74,61,66,63,56,43,52,49,58,54,68,70,62,65,56,44,46,34,37,33,39,29,18,24,15];
  const path = prices.map((price, i) => (i ? 'L' : 'M') + i * 12 + ' ' + price).join(' ');
  return (
    <div className="mx-auto max-w-[1020px] rounded-[28px] border border-black/5 bg-white text-left shadow-[0_28px_80px_-32px_#32578345]">
      <div className="flex items-center justify-between border-b px-5 py-4 sm:px-9">
        <span className="flex items-center gap-2 text-sm font-semibold"><FileText size={17} className="text-primary" /> Research report</span>
        <span className="rounded-full bg-slate-50 px-3 py-1 text-xs text-slate-600">Illustrative example</span>
      </div>
      <div className="grid items-center gap-8 p-6 sm:p-10 md:grid-cols-[1.35fr_1fr] md:gap-12">
        <div>
          <div className="flex items-baseline gap-3">
            <span className="text-2xl font-semibold tracking-tight">AAPL</span>
            <span className="text-sm text-muted-foreground">Apple Inc.</span>
          </div>
          <svg viewBox="-5 0 502 142" className="my-4 w-full" role="img" aria-label="Illustrative price trend with two pullbacks">
            <defs><linearGradient id="price-fill" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#1681ff" stopOpacity=".22" /><stop offset="1" stopColor="#1681ff" stopOpacity="0" />
            </linearGradient></defs>
            {[20,55,90,125].map(y => <path key={y} d={`M0 ${y}H492`} stroke="#e8edf4" strokeDasharray="4 4" />)}
            <path d={path + ' V142 H0Z'} fill="url(#price-fill)" />
            <path d={path} stroke="#0071e3" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
            <circle cx="492" cy="15" r="5" fill="#0071e3" />
          </svg>
          <div className="flex justify-between text-xs text-muted-foreground"><span>30 days ago</span><span>Today</span></div>
        </div>
        <div>
          <p className="text-sm font-medium text-primary">Market analysis</p>
          <h2 className="mt-2 text-2xl font-semibold leading-tight sm:text-3xl">A rising trend, with two pullbacks.</h2>
          <p className="mt-4 leading-relaxed text-slate-600">Both dips ended above the previous low. A move below the most recent low would weaken the case for continued momentum.</p>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <main className="bg-white text-slate-950">
      <section className="bg-[linear-gradient(180deg,#fff_0%,#f2f7ff_65%,#fff_100%)] px-4 pt-16 text-center sm:pt-24">
        <h1 className="mx-auto max-w-5xl text-[clamp(2.75rem,6.6vw,5.75rem)] font-semibold leading-[1.04] tracking-[-0.055em]">
          Stock research.<br /><span className="text-primary">A clearer view.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed tracking-tight text-slate-600 sm:text-xl">
          Explore a stock from multiple angles with AI reports on market trends, fundamentals, news and risk.
        </p>
        <div className="mb-14 mt-8 flex flex-wrap items-center justify-center gap-6">
          <Link href="/dashboard/analysis" className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-medium text-white hover:bg-[#005bb8]">
            Start analysis <ArrowRight size={17} />
          </Link>
          <Link href="/public/jobs" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">Explore reports <ChevronRight size={18} /></Link>
        </div>
        <ResearchPreview />
      </section>
      <section className="mx-auto grid max-w-[1080px] gap-10 px-7 py-20 md:grid-cols-3 md:py-28">
        {features.map(({ icon: Icon, title, body }) => (
          <div key={title}>
            <Icon className="mb-4 text-primary" size={30} strokeWidth={1.6} />
            <h2 className="text-xl font-semibold">{title}</h2>
            <p className="mt-2 leading-relaxed text-slate-600">{body}</p>
          </div>
        ))}
      </section>
      <footer className="bg-slate-50 px-6 py-8">
        <div className="mx-auto flex max-w-[1020px] flex-wrap gap-6 text-sm text-muted-foreground">
          <span className="mr-auto">StockDepth · For research only. Not investment advice.</span>
          <Link href="/pricing">View plans</Link><Link href="/sign-in">Sign in</Link>
        </div>
      </footer>
    </main>
  );
}

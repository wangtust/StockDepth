import { checkoutAction } from '@/lib/payments/actions';
import { Check, Coins, ShieldCheck, Sparkles } from 'lucide-react';
import { SubmitButton } from './submit-button';
import { CREDIT_PACKS } from '@core/payments/credit-packs';

const FEATURED_PACK_ID = 'credits_50';

export default function PricingPage() {
  return (
    <main className="bg-slate-50 px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-sm font-medium text-emerald-700">
            <Coins className="h-4 w-4" />
            Usage-based credits
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
            Buy analysis credits
          </h1>
          <p className="mt-5 text-base leading-7 text-slate-600">
            No monthly subscription. Purchase credits when you need them, then spend
            them on Shallow, Medium, or Deep analysis runs.
          </p>
          <p className="mt-2 text-sm font-medium text-slate-700">
            Larger packs include a better per-credit rate.
          </p>
        </div>

        <div className="mt-14 grid items-start gap-6 md:grid-cols-3">
          {CREDIT_PACKS.map((pack) => (
            <PricingCard key={pack.id} {...pack} />
          ))}
        </div>

        <div className="mx-auto mt-14 flex max-w-3xl flex-col items-center gap-4 text-center sm:flex-row sm:justify-center sm:gap-10">
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Credits never expire
          </p>
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            One-time purchase, no subscription
          </p>
        </div>
      </div>
    </main>
  );
}

function PricingCard({
  id,
  name,
  description,
  credits,
  amountUsd,
  discountLabel
}: {
  id: string;
  name: string;
  description: string;
  credits: number;
  amountUsd: number;
  discountLabel: string;
}) {
  const unitPrice = amountUsd / credits;
  const fullPrice = credits;
  const savings = fullPrice - amountUsd;
  const featured = id === FEATURED_PACK_ID;

  return (
    <div
      className={
        featured
          ? 'relative rounded-2xl border-2 border-emerald-500 bg-white p-7 shadow-raised'
          : 'relative rounded-2xl border border-slate-200/80 bg-white p-7 shadow-soft transition-shadow hover:shadow-raised'
      }
    >
      {featured && (
        <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-emerald-600 px-3.5 py-1 text-xs font-semibold text-white shadow-sm">
          Best value
        </span>
      )}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-950">{name}</h2>
          <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">
            {description}
          </p>
        </div>
        <span
          className={
            featured
              ? 'shrink-0 rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white'
              : 'shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-100'
          }
        >
          {discountLabel}
        </span>
      </div>
      <p className="mt-6 text-4xl font-bold tracking-tight text-slate-950 tabular">
        ${amountUsd}
        <span className="ml-2 text-base font-normal text-slate-500">one-time</span>
      </p>
      <p className="mt-2 text-sm text-slate-500 tabular">
        {credits} credits · ${unitPrice.toFixed(2)} per credit
      </p>
      <ul className="mt-6 space-y-3 border-t border-slate-100 pt-6">
        <Feature>{credits} analysis credits</Feature>
        <Feature>Credits do not expire</Feature>
        <Feature>
          {savings > 0 ? `Save $${savings} vs single-credit pricing` : '$1 per credit'}
        </Feature>
      </ul>
      <form action={checkoutAction} className="mt-8">
        <input type="hidden" name="packId" value={id} />
        <SubmitButton variant={featured ? 'brand' : 'outline'} />
      </form>
    </div>
  );
}

function Feature({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm text-slate-700">
      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
      {children}
    </li>
  );
}

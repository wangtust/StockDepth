import Link from 'next/link';
import {sharedCursorPattern} from '@core/analysis/shared-jobs';
import {backendJson} from '@/lib/backend/server-api';
import {z} from 'zod';
import {Input} from '@/components/ui/input';
import {Select} from '@/components/ui/select';
import {Button} from '@/components/ui/button';
import {PageHeader} from '@/components/page-header';
import {Globe2, Search} from 'lucide-react';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
 const params=await searchParams;const ticker=params.ticker?.slice(0,40)||undefined;const language=params.language?.slice(0,40)||undefined;
 const cursor=z.string().regex(sharedCursorPattern).safeParse(params.before);
 const before=cursor.success&&Number.isFinite(Date.parse(cursor.data.split('_')[0]))&&new Date(cursor.data.split('_')[0]).toISOString()===cursor.data.split('_')[0]?cursor.data:undefined;
 const date=params.date&&/^\d{4}-\d{2}-\d{2}$/.test(params.date)?params.date:undefined;
 const qs=new URLSearchParams();if(ticker)qs.set('ticker',ticker);if(date)qs.set('date',date);if(language)qs.set('language',language);if(before)qs.set('before',before);qs.set('limit','20');
 type PublicJobRow = { publicId: string; ticker: string; tradeDate: string; language: string; depth: number; publishedAt: string | null };
 type PublicJobsResult = { jobs: PublicJobRow[]; nextCursor: string | null };
 const result=(await backendJson<PublicJobsResult>(`/api/public/jobs?${qs}`))||{jobs:[],nextCursor:null};
 const next=new URLSearchParams({...ticker?{ticker}:{},...date?{date}:{},...language?{language}:{},before:result.nextCursor||''});
 return <main className="min-h-[calc(100dvh-65px)] bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
  <div className="mx-auto max-w-5xl space-y-6">
   <PageHeader title="Public analyses" description="Completed research shared by the community. Authors are anonymous. Analysis is not investment advice." />
   <form className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-soft" action="/public/jobs">
    <div className="relative min-w-[160px] flex-1">
     <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
     <label className="sr-only" htmlFor="public-ticker">Ticker</label>
     <Input id="public-ticker" name="ticker" placeholder="Ticker" defaultValue={ticker} maxLength={40} className="h-10 rounded-lg pl-9 uppercase" />
    </div>
    <div className="min-w-[150px]">
     <label className="sr-only" htmlFor="public-date">Analysis date</label>
     <Input id="public-date" name="date" type="date" defaultValue={date} className="h-10 rounded-lg" />
    </div>
    <div className="w-[170px]">
     <label className="sr-only" htmlFor="public-language">Language</label>
     <Select id="public-language" name="language" defaultValue={language||''} className="h-10">
      <option value="">All languages</option>
      <option>English</option>
      <option>Chinese</option>
     </Select>
    </div>
    <Button type="submit" variant="brand" className="h-10 rounded-lg">Filter</Button>
   </form>
   <div className="space-y-3">
    {result.jobs.map(job=><Link key={job.publicId} href={`/public/jobs/${job.publicId}`} className="group block rounded-xl border border-slate-200/80 bg-white p-5 shadow-soft transition-all hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-raised">
     <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
       <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
        <Globe2 className="size-5" />
       </span>
       <div className="min-w-0">
        <h2 className="truncate text-lg font-semibold tracking-tight text-slate-950">{job.ticker}</h2>
        <p className="mt-0.5 truncate text-sm text-slate-500 tabular">{job.tradeDate} · {job.language} · Depth {job.depth}</p>
       </div>
      </div>
      <div className="text-right text-sm text-slate-500">
       <p>Anonymous</p>
       <p className="mt-0.5 text-xs tabular">Published {job.publishedAt ? String(job.publishedAt).slice(0, 10) : ''}</p>
      </div>
     </div>
    </Link>)}
    {!result.jobs.length&&<p className="rounded-xl border border-dashed border-slate-200 bg-white/60 px-4 py-10 text-center text-slate-500">No public analyses found.</p>}
   </div>
   {result.nextCursor&&<div className="flex justify-center">
    <Button asChild variant="outline" className="rounded-lg">
     <Link href={`?${next}`}>Next page →</Link>
    </Button>
   </div>}
  </div>
 </main>;
}

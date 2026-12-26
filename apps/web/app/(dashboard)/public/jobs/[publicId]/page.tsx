import {notFound} from 'next/navigation';
import Link from 'next/link';
import {z} from 'zod';
import {backendJson} from '@/lib/backend/server-api';
import {MarkdownRenderer} from '@/components/markdown-renderer';
import {ArrowLeft, FileText} from 'lucide-react';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{publicId:string}>}) {
 const {publicId}=await params;if(!z.string().uuid().safeParse(publicId).success)notFound();
 type PublicJobDetail = { job: { ticker: string; tradeDate: string; language: string; depth: number }; reports: Array<{ reportKey: string; title: string; content: string }> };
 const result=await backendJson<PublicJobDetail>(`/api/public/jobs/${encodeURIComponent(publicId)}`);if(!result)notFound();
 return <main className="min-h-[calc(100dvh-65px)] bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
  <div className="mx-auto max-w-4xl space-y-8">
   <Link href="/public/jobs" className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-slate-600 transition-colors hover:text-slate-950">
    <ArrowLeft className="size-4" />
    Public analyses
   </Link>
   <header className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-soft sm:p-8">
    <div className="flex flex-wrap items-start justify-between gap-4">
     <div className="min-w-0">
      <h1 className="text-3xl font-bold tracking-tight text-slate-950">{result.job.ticker} analysis</h1>
      <p className="mt-2 text-slate-600 tabular">{result.job.tradeDate} · {result.job.language} · Depth {result.job.depth} · Anonymous</p>
     </div>
     <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
      <FileText className="size-5" />
     </span>
    </div>
    <p className="mt-4 rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500">Shared research, not investment advice.</p>
   </header>
   {result.reports.map(report=><section key={report.reportKey} className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-soft sm:p-8">
    <h2 className="mb-5 border-b border-slate-100 pb-4 text-2xl font-semibold tracking-tight text-slate-950">{report.title}</h2>
    <MarkdownRenderer content={report.content}/>
   </section>)}
   {!result.reports.length&&<p className="rounded-xl border border-dashed border-slate-200 bg-white/60 px-4 py-10 text-center text-slate-500">No final reports available.</p>}
  </div>
 </main>;
}

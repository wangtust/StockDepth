import { notFound } from 'next/navigation';
import Link from 'next/link';
import { z } from 'zod';
import { getSharedJob } from '@stockdepth/core/analysis/jobs/shared-jobs';
import { MarkdownRenderer } from '@/components/markdown-renderer';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  if (!z.string().uuid().safeParse(publicId).success) notFound();
  const result = await getSharedJob(publicId);
  if (!result) notFound();
  const { job, reports } = result;
  return (
    <div className="mx-auto w-full max-w-5xl px-3 py-8 sm:px-8">
      <header className="mb-6 px-2">
        <Link href="/public/jobs" className="text-sm font-medium text-primary">← Public analyses</Link>
        <h1 className="mt-6 text-4xl font-semibold">{job.ticker} analysis</h1>
        <p className="mt-3 text-slate-600">{job.tradeDate} · {job.language} · Depth {job.depth} · Anonymous</p>
        <p className="mt-1 text-sm text-muted-foreground">Shared research, not investment advice.</p>
      </header>
      {reports.length > 1 && (
        <nav aria-label="Report sections" className="sticky top-0 z-10 mb-5 flex gap-2 overflow-x-auto bg-[#f5f5f7]/95 py-3 backdrop-blur">
          {reports.map(report => <a key={report.reportKey} href={'#' + report.reportKey}
            className="shrink-0 rounded-full border bg-white px-4 py-2 text-sm font-medium hover:text-primary">{report.title}</a>)}
        </nav>
      )}
      <div className="space-y-6">
        {reports.map(report => (
          <section id={report.reportKey} key={report.reportKey} className="scroll-mt-20 rounded-3xl border bg-white px-5 py-8 sm:p-12">
            <h2 className="mx-auto mb-6 max-w-[78ch] border-b pb-4 text-sm font-semibold text-primary">{report.title}</h2>
            <MarkdownRenderer content={report.content} />
          </section>
        ))}
        {!reports.length && <p>No final reports available.</p>}
      </div>
    </div>
  );
}

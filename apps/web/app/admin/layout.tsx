import { requirePlatformAdmin } from '@/lib/auth/admin';
import { AdminBrand, AdminNav } from '@/app/admin/_components/admin-nav';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default async function AdminLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const admin = await requirePlatformAdmin();

  return (
    <section className="admin-workspace min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[2400px] min-w-0 flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <AdminBrand />
          <div className="flex min-w-0 flex-wrap items-center gap-2.5 text-sm text-slate-600">
            <Link
              href="/dashboard/analysis"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-950"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to stock analysis
            </Link>
            <span className="hidden min-w-0 break-all text-slate-500 sm:block">{admin.email}</span>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">
              {admin.role}
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[2400px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[228px_minmax(0,1fr)] lg:px-8">
        <aside className="scrollbar-slim min-w-0 self-start rounded-xl border border-slate-200/80 bg-white p-2 shadow-soft lg:sticky lg:top-[76px]">
          <AdminNav />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </section>
  );
}

import { redirect } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/page-header';
import { requirePlatformAdmin } from '@/lib/auth/admin';
import { backendJson } from '@/lib/backend/server-api';
import { updateAnalysisPricing } from '@/app/admin/actions';
import { formatAdminDateTime } from '@/app/admin/_components/admin-ui';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ saved?: string }>;
};

async function updateAnalysisPricingAction(formData: FormData) {
  'use server';
  await updateAnalysisPricing(formData);
  redirect('/admin/pricing?saved=1');
}

export default async function AdminPricingPage({ searchParams }: PageProps) {
  await requirePlatformAdmin();
  const { saved } = await searchParams;
  const pricingData = await backendJson<{ rows: Array<{ depth: number; label: string; creditCost: number; updatedAt: string | null }> }>('/api/admin/pricing');
  const rows = pricingData?.rows ?? [];
  const byDepth = Object.fromEntries(rows.map((row) => [row.depth, row]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pricing"
        description="Set how many analysis credits each depth consumes."
      />

      {saved === '1' && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          Pricing saved successfully.
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Analysis Depth Pricing</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={updateAnalysisPricingAction} className="space-y-5">
            <div className="grid gap-4 md:grid-cols-3">
              {[
                { depth: 1, key: 'depth1', description: 'Fastest analysis, lowest model cost.' },
                { depth: 3, key: 'depth3', description: 'Balanced analysis for routine decisions.' },
                { depth: 5, key: 'depth5', description: 'Fullest analysis, highest model cost.' }
              ].map((item) => {
                const row = byDepth[item.depth];
                return (
                  <div
                    key={item.depth}
                    className="rounded-xl border border-border bg-muted/40 p-4 transition-colors hover:border-border/70 hover:bg-card"
                  >
                    <div className="text-base font-semibold tracking-tight text-foreground">
                      {row?.label}
                    </div>
                    <p className="mt-1 min-h-10 text-sm text-muted-foreground">
                      {item.description}
                    </p>
                    <label
                      htmlFor={item.key}
                      className="mt-4 block text-xs font-medium uppercase tracking-wide text-muted-foreground"
                    >
                      Credits charged
                    </label>
                    <Input
                      id={item.key}
                      name={item.key}
                      type="number"
                      min={1}
                      max={1000}
                      step={1}
                      defaultValue={row?.creditCost ?? item.depth}
                      className="mt-2 h-10"
                      required
                    />
                    <div className="mt-2 text-xs text-muted-foreground tabular">
                      Updated {formatAdminDateTime(row?.updatedAt)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="brand" className="rounded-lg">Save Pricing</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

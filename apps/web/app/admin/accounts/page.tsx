import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/page-header';
import { Search } from 'lucide-react';
import { requirePlatformAdmin } from '@/lib/auth/admin';
import { backendJson } from '@/lib/backend/server-api';
import { adjustUserCredits } from '@/app/admin/actions';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ q?: string }>;
};

async function adjustUserCreditsAction(formData: FormData) {
  'use server';
  await adjustUserCredits(formData);
}

type AccountRow = {
  id: number; name: string | null; email: string; inviteCode: string | null;
  analysisCredits: number; createdAt: string; jobCount: number;
};

export default async function AdminAccountsPage({ searchParams }: PageProps) {
  await requirePlatformAdmin();
  const { q = '' } = await searchParams;
  const query = q.trim();

  const data = await backendJson<{ rows: AccountRow[] }>(`/api/admin/accounts?q=${encodeURIComponent(query)}`);
  const rows = data?.rows ?? [];

  const columns: DataTableColumn<AccountRow>[] = [
    {
      id: 'account',
      header: 'Account',
      sortable: true,
      sortValue: (row) => row.email,
      cell: (account) => (
        <div className="min-w-[200px]">
          <div className="font-medium text-foreground">{account.name || 'Unnamed'}</div>
          <div className="text-muted-foreground">{account.email}</div>
          <div className="text-xs text-muted-foreground tabular">#{account.id}</div>
        </div>
      )
    },
    {
      id: 'credits',
      header: 'Credits',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.analysisCredits,
      cell: (account) => (
        <span className="text-lg font-semibold text-foreground tabular">
          {account.analysisCredits}
        </span>
      )
    },
    {
      id: 'joined',
      header: 'Joined',
      sortable: true,
      sortValue: (row) => row.createdAt,
      cell: (account) => (
        <span className="text-muted-foreground tabular">
          {new Date(account.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
        </span>
      )
    },
    {
      id: 'invite',
      header: 'Invite Code',
      cell: (account) => (
        <span className="font-mono text-sm tracking-[0.2em] text-muted-foreground">
          {account.inviteCode || '------'}
        </span>
      )
    },
    {
      id: 'jobs',
      header: 'Jobs',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.jobCount,
      cell: (account) => <span className="tabular">{account.jobCount}</span>
    },
    {
      id: 'adjust',
      header: 'Adjust Credits',
      cell: (account) => (
        <form action={adjustUserCreditsAction} className="flex items-center gap-2">
          <input type="hidden" name="userId" value={account.id} />
          <Input
            name="amount"
            type="number"
            className="w-28"
            placeholder="+10"
            aria-label={`Credit adjustment for ${account.email}`}
            required
          />
          <Input
            name="note"
            className="w-48"
            placeholder="Note"
            aria-label={`Adjustment note for ${account.email}`}
          />
          <Button type="submit" size="sm" variant="outline" className="rounded-lg">
            Apply
          </Button>
        </form>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounts"
        description="Review users and adjust personal analysis credits."
      >
        <form className="flex gap-2" action="/admin/accounts">
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" placeholder="Search accounts" defaultValue={query} className="w-56 pl-9" />
          </div>
          <Button type="submit" variant="outline" className="rounded-lg">
            Search
          </Button>
        </form>
      </PageHeader>

      <Card className="py-5">
        <CardHeader className="px-6">
          <CardTitle className="text-base">Account Directory</CardTitle>
        </CardHeader>
        <CardContent className="px-6">
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(account) => account.id}
            caption="Account directory with credit balances and adjustments"
            minWidth={980}
            empty={
              <p className="py-10 text-center text-sm text-muted-foreground">
                No accounts match this search.
              </p>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}

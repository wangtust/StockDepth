import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/page-header';
import { Search } from 'lucide-react';
import { Select } from '@/components/ui/select';
import { requirePlatformAdmin } from '@/lib/auth/admin';
import { backendJson } from '@/lib/backend/server-api';
import { setUserRole, setUserStatus } from '@/app/admin/actions';
import { formatAdminDateTime, StatusBadge } from '@/app/admin/_components/admin-ui';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ q?: string }>;
};

async function setUserRoleAction(formData: FormData) {
  'use server';
  await setUserRole(formData);
}

async function setUserStatusAction(formData: FormData) {
  'use server';
  await setUserStatus(formData);
}

type UserRow = {
  id: number; name: string | null; email: string; role: string; status: string;
  createdAt: string; analysisCredits: number | null; inviteCode: string | null;
};

export default async function AdminUsersPage({ searchParams }: PageProps) {
  const admin = await requirePlatformAdmin();
  const { q = '' } = await searchParams;
  const query = q.trim();
  const canManageRoles = admin.role === 'super_admin';

  const data = await backendJson<{ rows: UserRow[] }>(`/api/admin/users?q=${encodeURIComponent(query)}`);
  const rows = data?.rows ?? [];

  const columns: DataTableColumn<UserRow>[] = [
    {
      id: 'user',
      header: 'User',
      sortable: true,
      sortValue: (row) => row.email,
      cell: (user) => (
        <div className="min-w-[200px]">
          <div className="font-medium text-foreground">{user.name || 'Unnamed'}</div>
          <div className="text-muted-foreground">{user.email}</div>
          <div className="text-xs text-muted-foreground tabular">#{user.id}</div>
        </div>
      )
    },
    {
      id: 'role',
      header: 'Platform Role',
      sortable: true,
      sortValue: (row) => row.role,
      cell: (user) =>
        canManageRoles ? (
          <form action={setUserRoleAction} className="flex items-center gap-2">
            <input type="hidden" name="userId" value={user.id} />
            <Select name="role" defaultValue={user.role} className="h-9 w-auto min-w-[130px]">
              <option value="member">Member</option>
              <option value="admin">Admin</option>
              <option value="super_admin">Super Admin</option>
            </Select>
            <Button type="submit" size="sm" variant="outline" className="rounded-lg">
              Save
            </Button>
          </form>
        ) : (
          <StatusBadge status={user.role} />
        )
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (row) => row.status,
      cell: (user) => <StatusBadge status={user.status} />
    },
    {
      id: 'credits',
      header: 'Credits',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.analysisCredits ?? 0,
      cell: (user) => (
        <span className="font-semibold text-foreground tabular">
          {user.analysisCredits}
        </span>
      )
    },
    {
      id: 'invite',
      header: 'Invite Code',
      cell: (user) => (
        <span className="font-mono text-sm tracking-[0.2em] text-muted-foreground">
          {user.inviteCode || '------'}
        </span>
      )
    },
    {
      id: 'joined',
      header: 'Joined',
      sortable: true,
      sortValue: (row) => row.createdAt,
      cell: (user) => (
        <span className="text-muted-foreground tabular">
          {formatAdminDateTime(user.createdAt)}
        </span>
      )
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: (user) =>
        user.id === admin.id ? (
          <span className="text-xs text-muted-foreground">Current admin</span>
        ) : (
          <form action={setUserStatusAction}>
            <input type="hidden" name="userId" value={user.id} />
            <input
              type="hidden"
              name="status"
              value={user.status === 'active' ? 'disabled' : 'active'}
            />
            <Button
              type="submit"
              size="sm"
              variant={user.status === 'active' ? 'destructive' : 'outline'}
              className="rounded-lg"
            >
              {user.status === 'active' ? 'Disable' : 'Restore'}
            </Button>
          </form>
        )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Manage platform roles and account access."
      >
        <form className="flex gap-2" action="/admin/users">
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" placeholder="Search users" defaultValue={query} className="w-56 pl-9" />
          </div>
          <Button type="submit" variant="outline" className="rounded-lg">
            Search
          </Button>
        </form>
      </PageHeader>

      <Card className="py-5">
        <CardHeader className="px-6">
          <CardTitle className="text-base">User Directory</CardTitle>
        </CardHeader>
        <CardContent className="px-6">
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(user) => user.id}
            caption="User directory with roles, status, and access actions"
            minWidth={900}
            empty={
              <p className="py-10 text-center text-sm text-muted-foreground">
                No users match this search.
              </p>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}

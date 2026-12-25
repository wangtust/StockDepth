import { eq, desc, ilike, or } from 'drizzle-orm';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/page-header';
import { Search } from 'lucide-react';
import { requirePlatformAdmin } from '@/lib/auth/admin';
import { db } from '@core/db/drizzle';
import { billingAccounts, users } from '@core/db/schema';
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

export default async function AdminUsersPage({ searchParams }: PageProps) {
  const admin = await requirePlatformAdmin();
  const { q = '' } = await searchParams;
  const query = q.trim();
  const canManageRoles = admin.role === 'super_admin';

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      status: users.status,
      createdAt: users.createdAt,
      analysisCredits: billingAccounts.analysisCredits,
      inviteCode: users.inviteCode
    })
    .from(users)
    .leftJoin(billingAccounts, eq(users.id,billingAccounts.userId))
    .where(
      query
        ? or(ilike(users.email, `%${query}%`), ilike(users.name, `%${query}%`))
        : undefined
    )
    .orderBy(desc(users.createdAt))
    .limit(100);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Manage platform roles and account access."
      >
        <form className="flex gap-2" action="/admin/users">
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input name="q" placeholder="Search users" defaultValue={query} className="w-56 pl-9" />
          </div>
          <Button type="submit" variant="outline" className="rounded-lg">
            Search
          </Button>
        </form>
      </PageHeader>

      <Card>
        <CardHeader>
          <CardTitle>User Directory</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-3 pr-4 font-medium">User</th>
                  <th className="py-3 pr-4 font-medium">Platform Role</th>
                  <th className="py-3 pr-4 font-medium">Status</th>
                  <th className="py-3 pr-4 font-medium">Credits</th>
                  <th className="py-3 pr-4 font-medium">Invite Code</th>
                  <th className="py-3 pr-4 font-medium">Joined</th>
                  <th className="py-3 pr-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((user) => (
                  <tr key={user.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-950">
                        {user.name || 'Unnamed'}
                      </div>
                      <div className="text-slate-600">{user.email}</div>
                      <div className="text-xs text-slate-400 tabular">#{user.id}</div>
                    </td>
                    <td className="py-3 pr-4">
                      {canManageRoles ? (
                        <form action={setUserRoleAction} className="flex items-center gap-2">
                          <input type="hidden" name="userId" value={user.id} />
                          <Select
                            name="role"
                            defaultValue={user.role}
                            className="h-9 w-auto min-w-[130px]"
                          >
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
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={user.status} />
                    </td>
                    <td className="py-3 pr-4 font-semibold text-slate-950 tabular">
                      {user.analysisCredits}
                    </td>
                    <td className="py-3 pr-4 font-mono text-sm tracking-[0.2em] text-slate-700">
                      {user.inviteCode || '------'}
                    </td>
                    <td className="py-3 pr-4 text-slate-600 tabular">
                      {formatAdminDateTime(user.createdAt)}
                    </td>
                    <td className="py-3 pr-4">
                      {user.id === admin.id ? (
                        <span className="text-xs text-slate-500">Current admin</span>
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
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

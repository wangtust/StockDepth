'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/page-header';
import { Lock, Trash2, Loader2, ShieldAlert } from 'lucide-react';
import { useActionState } from 'react';
import { updatePassword, deleteAccount } from '@/app/(login)/actions';

type PasswordState = {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
  error?: string;
  success?: string;
};

type DeleteState = {
  password?: string;
  error?: string;
  success?: string;
};

export default function SecurityPage() {
  const [passwordState, passwordAction, isPasswordPending] = useActionState<
    PasswordState,
    FormData
  >(updatePassword, {});

  const [deleteState, deleteAction, isDeletePending] = useActionState<
    DeleteState,
    FormData
  >(deleteAccount, {});

  return (
    <section className="flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title="Security Settings"
          description="Manage your password and account deletion options."
          className="mb-6"
        />
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <Lock className="h-4 w-4" />
                </span>
                Password
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form className="space-y-5" action={passwordAction}>
                <div>
                  <Label htmlFor="current-password" className="mb-2">
                    Current Password
                  </Label>
                  <Input
                    id="current-password"
                    name="currentPassword"
                    type="password"
                    autoComplete="current-password"
                    required
                    minLength={8}
                    maxLength={100}
                    defaultValue={passwordState.currentPassword}
                    className="h-10"
                  />
                </div>
                <div>
                  <Label htmlFor="new-password" className="mb-2">
                    New Password
                  </Label>
                  <Input
                    id="new-password"
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={100}
                    defaultValue={passwordState.newPassword}
                    className="h-10"
                  />
                </div>
                <div>
                  <Label htmlFor="confirm-password" className="mb-2">
                    Confirm New Password
                  </Label>
                  <Input
                    id="confirm-password"
                    name="confirmPassword"
                    type="password"
                    required
                    minLength={8}
                    maxLength={100}
                    defaultValue={passwordState.confirmPassword}
                    className="h-10"
                  />
                </div>
                {passwordState.error && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700" role="alert">
                    {passwordState.error}
                  </p>
                )}
                {passwordState.success && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700" role="status">
                    {passwordState.success}
                  </p>
                )}
                <Button
                  type="submit"
                  variant="brand"
                  className="rounded-lg"
                  disabled={isPasswordPending}
                >
                  {isPasswordPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    <>
                      <Lock className="mr-2 h-4 w-4" />
                      Update Password
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-red-200/70">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-700">
                <span className="flex size-8 items-center justify-center rounded-lg bg-red-50 text-red-600">
                  <ShieldAlert className="h-4 w-4" />
                </span>
                Delete Account
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-5 rounded-lg border border-red-100 bg-red-50/60 px-3.5 py-3 text-sm leading-6 text-red-800">
                Account deletion is non-reversable. Please proceed with caution.
              </p>
              <form action={deleteAction} className="space-y-5">
                <div>
                  <Label htmlFor="delete-password" className="mb-2">
                    Confirm Password
                  </Label>
                  <Input
                    id="delete-password"
                    name="password"
                    type="password"
                    required
                    minLength={8}
                    maxLength={100}
                    defaultValue={deleteState.password}
                    className="h-10"
                  />
                </div>
                {deleteState.error && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700" role="alert">
                    {deleteState.error}
                  </p>
                )}
                <Button
                  type="submit"
                  variant="destructive"
                  className="rounded-lg"
                  disabled={isDeletePending}
                >
                  {isDeletePending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete Account
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}

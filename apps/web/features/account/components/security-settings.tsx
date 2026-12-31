"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { Loader2, Lock, ShieldAlert, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { deleteAccount, updatePassword } from "@/app/(login)/actions";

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

/**
 * Security settings: password rotation plus account deletion. Deletion is
 * gated behind a ConfirmDialog stating the consequence (CONTRACTS §5.3);
 * the frozen-CI window.confirm debt does not cover this surface.
 */
export function SecuritySettings() {
  const [passwordState, passwordAction, isPasswordPending] = useActionState<
    PasswordState,
    FormData
  >(updatePassword, {});
  const [deleteState, deleteAction, isDeletePending] = useActionState<
    DeleteState,
    FormData
  >(deleteAccount, {});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const deleteFormRef = useRef<HTMLFormElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (passwordState.error) {
      toast({ title: passwordState.error, variant: "error" });
    }
  }, [passwordState, toast]);
  useEffect(() => {
    if (passwordState.success) {
      toast({ title: passwordState.success, variant: "success" });
    }
  }, [passwordState, toast]);
  useEffect(() => {
    if (deleteState.error) {
      toast({ title: deleteState.error, variant: "error" });
    }
  }, [deleteState, toast]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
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
              <p
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
                role="alert"
              >
                {passwordState.error}
              </p>
            )}
            {passwordState.success && (
              <p
                className="rounded-lg border border-success/30 bg-success-soft px-3 py-2.5 text-sm text-success-soft-foreground"
                role="status"
              >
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

      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <span className="flex size-8 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
              <ShieldAlert className="h-4 w-4" />
            </span>
            Delete Account
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-5 rounded-lg border border-destructive/20 bg-destructive/5 px-3.5 py-3 text-sm leading-6 text-destructive">
            Account deletion is non-reversible. Please proceed with caution.
          </p>
          <form ref={deleteFormRef} action={deleteAction} className="space-y-5">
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
              <p
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
                role="alert"
              >
                {deleteState.error}
              </p>
            )}
            <Button
              type="button"
              variant="destructive"
              className="rounded-lg"
              disabled={isDeletePending}
              aria-haspopup="dialog"
              onClick={() => setConfirmOpen(true)}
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

          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Delete this account?"
            description="All analyses, reports, portfolios, trades, and credit balances will be permanently deleted. This cannot be undone and cannot be recovered."
            confirmLabel="Delete account"
            tone="destructive"
            onConfirm={() => {
              setConfirmOpen(false);
              deleteFormRef.current?.requestSubmit();
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}

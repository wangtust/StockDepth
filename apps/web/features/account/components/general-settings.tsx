"use client";

import { useEffect } from "react";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { updateAccount } from "@/app/(login)/actions";
import useSWR from "swr";
import { safeJson } from "@/lib/http/safe-json";

const fetcher = (url: string) => fetch(url).then(safeJson);

type ActionState = {
  name?: string;
  error?: string;
  success?: string;
};

type PublicUser = {
  name?: string | null;
  email?: string | null;
};

/**
 * General settings: name + email profile form. Prefills from the SSR-backed
 * /api/user SWR fallback; success surfaces as an inline confirmation plus a
 * toast (CONTRACTS §5.3 forms).
 */
export function GeneralSettings() {
  const [state, formAction, isPending] = useActionState<ActionState, FormData>(
    updateAccount,
    {}
  );
  const { data: user } = useSWR<PublicUser>("/api/user", fetcher);
  const { toast } = useToast();

  useEffect(() => {
    if (state.success) {
      toast({ title: state.success, variant: "success" });
    }
    // `state` is a fresh object per action submit, so repeat saves re-fire.
  }, [state, toast]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Account Information</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-5" action={formAction}>
          <div>
            <Label htmlFor="name" className="mb-2">
              Name
            </Label>
            <Input
              id="name"
              name="name"
              placeholder="Enter your name"
              defaultValue={state.name || user?.name || ""}
              required
              className="h-10"
            />
          </div>
          <div>
            <Label htmlFor="email" className="mb-2">
              Email
            </Label>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="Enter your email"
              defaultValue={user?.email || ""}
              required
              className="h-10"
            />
          </div>
          {state.error && (
            <p
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
              role="alert"
            >
              {state.error}
            </p>
          )}
          {state.success && (
            <p
              className="rounded-lg border border-success/30 bg-success-soft px-3 py-2.5 text-sm text-success-soft-foreground"
              role="status"
            >
              {state.success}
            </p>
          )}
          <Button type="submit" variant="brand" className="rounded-lg" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              "Save Changes"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

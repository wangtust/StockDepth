"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { Copy, Gift } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { safeJson } from "@/lib/http/safe-json";

const fetcher = (url: string) => fetch(url).then(safeJson);

type PublicUser = {
  name?: string | null;
  email?: string | null;
  inviteCode?: string | null;
};

/**
 * Invite code card: six-letter code plus share link (+5 credits per signup).
 * The share URL is built after mount so server and client first paint agree.
 */
export function InviteCodeCard() {
  const { data: user } = useSWR<PublicUser>("/api/user", fetcher);
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const inviteCode = user?.inviteCode || "";

  useEffect(() => {
    setInviteUrl(
      inviteCode ? `${window.location.origin}/sign-up?inviteCode=${inviteCode}` : ""
    );
  }, [inviteCode]);

  async function copyInviteLink() {
    const value = inviteUrl || inviteCode;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      toast({ title: "Invite link copied.", variant: "success" });
    } catch {
      toast({
        title: "Clipboard unavailable.",
        description: "Select the link below and copy it manually.",
        variant: "error"
      });
    }
  }

  return (
    <Card className="py-5">
      <CardHeader className="px-5">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="flex size-8 items-center justify-center rounded-lg bg-warning-soft text-warning">
            <Gift className="h-4 w-4" />
          </span>
          Invite Code
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 px-5">
        {user === undefined ? (
          <Skeleton className="h-14 w-full rounded-lg" />
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex min-h-14 flex-1 items-center rounded-lg border border-border bg-muted/40 px-4 font-mono text-2xl font-semibold tracking-[0.24em] text-foreground tabular">
              {inviteCode || "------"}
            </div>
            <Button
              type="button"
              className="rounded-lg"
              variant="outline"
              disabled={!inviteCode}
              onClick={copyInviteLink}
            >
              <Copy className="h-4 w-4" />
              {copied ? "Copied" : "Copy Link"}
            </Button>
          </div>
        )}
        <p className="text-sm leading-6 text-muted-foreground">
          Share this six-letter code with a new user. When they sign up with it,
          you receive 5 bonus credits.
        </p>
        {inviteUrl && (
          <div className="truncate rounded-lg border border-border bg-card px-3 py-2 text-sm text-muted-foreground">
            {inviteUrl}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

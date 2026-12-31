"use client";

import { useRouter } from "next/navigation";

import { ErrorPresentation } from "@/components/error-presentation";

/**
 * Retry affordance for server-rendered surfaces: router.refresh() re-runs
 * the page's server fetch without a full document reload.
 */
export function RetryError({
  message = "This feed could not be loaded."
}: {
  message?: string;
}) {
  const router = useRouter();
  return (
    <ErrorPresentation
      error={message}
      context="request"
      onRetry={() => router.refresh()}
    />
  );
}

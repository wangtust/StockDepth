"use client";

import { useRouter } from "next/navigation";

import { ErrorPresentation } from "@/components/error-presentation";

/** Retry affordance for server-rendered feeds (router.refresh on click). */
export function ActivityError() {
  const router = useRouter();
  return (
    <ErrorPresentation
      error="Activity feed unavailable."
      context="request"
      onRetry={() => router.refresh()}
    />
  );
}

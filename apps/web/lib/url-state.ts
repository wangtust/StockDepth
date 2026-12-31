"use client";

import { useEffect, useState } from "react";

/**
 * Shareable URL state without the Next router: reads/writes a search param
 * after mount. Frozen CI suites mount components outside a router context,
 * where `useSearchParams` would throw; this hook degrades gracefully
 * (default value first paint, param correction post-mount).
 */
export function useUrlSearchState(
  key: string,
  fallback: string,
  allowed?: readonly string[]
): [string, (value: string) => void] {
  const [value, setValue] = useState(fallback);

  useEffect(() => {
    const current = new URLSearchParams(window.location.search).get(key);
    if (current && (!allowed || allowed.includes(current))) setValue(current);
  }, [key, allowed]);

  function set(next: string) {
    setValue(next);
    const params = new URLSearchParams(window.location.search);
    params.set(key, next);
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}`
    );
  }

  return [value, set];
}

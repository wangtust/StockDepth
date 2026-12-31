/**
 * Typed same-origin API client for browser components.
 *
 * - Every request goes through `/api/*` (Next rewrites proxy to the backend),
 *   so session cookies flow unchanged and the backend stays authoritative.
 * - Error bodies follow the frozen contract `{ error: string }` with optional
 *   additive `code` / `details` (CONTRACTS §1.1). Both are tolerated missing;
 *   raw non-JSON bodies never reach the UI.
 * - Server components keep using `lib/backend/server-api.ts` (SSR fetch with
 *   cookie forwarding); this module is the client-side counterpart.
 */

/** Normalized failure from any `/api/*` call. */
export class ApiError extends Error {
  readonly status: number;
  /** Machine-readable code when the backend provides one (additive field). */
  readonly code?: string;
  /** Optional structured details from the backend (additive field). */
  readonly details?: unknown;

  constructor(status: number, message: string, extra?: { code?: string; details?: unknown }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    if (extra?.code !== undefined) this.code = extra.code;
    if (extra?.details !== undefined) this.details = extra.details;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** User-safe fallback copy per status class; never echoes server internals. */
function fallbackMessage(status: number): string {
  if (status === 400) return 'The request was invalid. Check the highlighted fields and try again.';
  if (status === 401) return 'Your session has expired. Sign in again to continue.';
  if (status === 403) return 'Your account does not have permission for this operation.';
  if (status === 404) return 'This resource is no longer available.';
  if (status === 409) return 'This operation conflicts with the current state. Refresh and try again.';
  if (status === 429) return 'Too many requests. Wait a moment and try again.';
  if (status >= 500) return 'The service could not complete the request. Try again later.';
  return 'The request could not be completed.';
}

/** Parse a response body per the frozen error shape; always returns a safe string. */
async function readErrorBody(response: Response): Promise<{ message: string; code?: string; details?: unknown }> {
  const text = await response.text().catch(() => '');
  if (!text) return { message: fallbackMessage(response.status) };
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      const error = typeof record.error === 'string' ? record.error : '';
      const code = typeof record.code === 'string' ? record.code : undefined;
      return {
        message: error || fallbackMessage(response.status),
        code,
        details: record.details
      };
    }
  } catch {
    // Non-JSON bodies (proxies, HTML error pages) must not leak into the UI.
  }
  return { message: fallbackMessage(response.status) };
}

/** Serialize query params; null/undefined/empty-string entries are dropped. */
export function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export type ApiRequestInit = Omit<RequestInit, 'body'> & {
  /** JSON-serializable body; omitted for GET/DELETE without payload. */
  json?: unknown;
  /** Idempotency key forwarded as `Idempotency-Key` (manual trades). */
  idempotencyKey?: string;
};

/**
 * Perform a same-origin API request and return the parsed JSON body.
 * Throws {@link ApiError} on any non-2xx response or transport failure.
 */
export async function apiRequest<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const { json, idempotencyKey, headers, ...rest } = init;
  const headerInit = new Headers(headers);
  if (json !== undefined && !headerInit.has('content-type')) {
    headerInit.set('content-type', 'application/json');
  }
  if (idempotencyKey && !headerInit.has('idempotency-key')) {
    headerInit.set('idempotency-key', idempotencyKey);
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...rest,
      headers: headerInit,
      body: json === undefined ? undefined : JSON.stringify(json),
      cache: 'no-store'
    });
  } catch {
    throw new ApiError(0, 'Network error. Check your connection and try again.');
  }

  if (!response.ok) {
    const { message, code, details } = await readErrorBody(response);
    throw new ApiError(response.status, message, { code, details });
  }

  if (response.status === 204) return undefined as T;
  const text = await response.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(response.status, fallbackMessage(response.status));
  }
}

export function apiGet<T>(path: string, params?: Record<string, string | number | boolean | null | undefined>): Promise<T> {
  return apiRequest<T>(`${path}${buildQuery(params ?? {})}`, { method: 'GET' });
}

export function apiPost<T>(path: string, json?: unknown, init?: ApiRequestInit): Promise<T> {
  return apiRequest<T>(path, { ...init, method: 'POST', json });
}

export function apiPatch<T>(path: string, json?: unknown, init?: ApiRequestInit): Promise<T> {
  return apiRequest<T>(path, { ...init, method: 'PATCH', json });
}

export function apiPut<T>(path: string, json?: unknown, init?: ApiRequestInit): Promise<T> {
  return apiRequest<T>(path, { ...init, method: 'PUT', json });
}

export function apiDelete<T>(path: string, params?: Record<string, string | number | boolean | null | undefined>, init?: ApiRequestInit): Promise<T> {
  return apiRequest<T>(`${path}${buildQuery(params ?? {})}`, { ...init, method: 'DELETE' });
}

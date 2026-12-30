import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestContext = {
  request: Request;
  /** Pending Set-Cookie values collected during the request. */
  cookies: Map<string, string>;
  /** Extra response headers the handler wants attached. */
  headers: Map<string, string>;
  /** Per-request correlation id (echoed in the x-request-id response header). */
  requestId: string;
  /** Epoch ms when the request started (for duration logging). */
  startedAt: number;
  /** Authenticated user id, set by auth guards for logging. */
  userId?: number;
};

const storage = new AsyncLocalStorage<RequestContext>();

export function runWithContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

export function currentContext(): RequestContext | undefined {
  return storage.getStore();
}

/** Record the authenticated user on the running request (logging only). */
export function setRequestUserId(userId: number): void {
  const context = currentContext();
  if (context) context.userId = userId;
}
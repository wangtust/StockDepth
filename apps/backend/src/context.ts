import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestContext = {
  request: Request;
  /** Pending Set-Cookie values collected during the request. */
  cookies: Map<string, string>;
  /** Extra response headers the handler wants attached. */
  headers: Map<string, string>;
};

const storage = new AsyncLocalStorage<RequestContext>();

export function runWithContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

export function currentContext(): RequestContext | undefined {
  return storage.getStore();
}

import { randomUUID } from 'node:crypto';
import { NextResponse } from './http';
import { logRequest } from './logger';
import type { RequestContext } from './context';

/**
 * Request-scoped middleware pieces (CONTRACTS §6): request id, security
 * headers, body size limit, and request completion logging.
 */

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

/** Reuse a safe inbound x-request-id for tracing; otherwise mint a UUID. */
export function resolveRequestId(request: Request): string {
  const incoming = request.headers.get('x-request-id');
  return incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
}

export function maxBodyBytes(): number {
  const configured = Number(process.env.STOCKDEPTH_MAX_BODY_BYTES);
  return Number.isInteger(configured) && configured > 0 ? configured : 1_048_576;
}

/**
 * Reject oversized bodies by Content-Length before reading (413). Routes with
 * tighter per-route limits (signup-code, retry) keep their own checks.
 * Chunked requests without Content-Length are not bounded here; documented
 * limitation, revisit if abuse appears.
 */
export function enforceBodyLimit(request: Request): Response | null {
  const length = request.headers.get('content-length');
  if (length === null) return null;
  const bytes = Number(length);
  if (!Number.isFinite(bytes) || bytes <= maxBodyBytes()) return null;
  return NextResponse.json({ error: 'Request body too large' }, { status: 413 });
}

/** Headers stamped onto every response via the request context. */
export function baseResponseHeaders(requestId: string): Record<string, string> {
  return {
    'x-request-id': requestId,
    'X-Content-Type-Options': 'nosniff'
  };
}

/** One structured log line per completed request (no query string, no bodies). */
export function logCompletion(context: RequestContext, status: number): void {
  logRequest({
    requestId: context.requestId,
    method: context.request.method,
    path: safePathname(context.request),
    status,
    durationMs: Math.round(performance.now() - context.startedAt),
    ...(context.userId == null ? {} : { userId: context.userId })
  });
}

function safePathname(request: Request): string {
  try {
    return new URL(request.url).pathname;
  } catch {
    return '/';
  }
}
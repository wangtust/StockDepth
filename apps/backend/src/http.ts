import { currentContext } from './context';

/**
 * Drop-in replacement for the NextResponse helpers used by the former
 * app/api route handlers, plus final header attachment from the request
 * context (queued cookies and headers).
 */
/**
 * Drop-in replacement for the NextResponse helpers used by the former
 * app/api route handlers. Subclasses Response so `instanceof NextResponse`
 * and `new NextResponse(...)` keep working in ported handlers.
 */
export class NextResponse extends Response {
  static json(body: unknown, init?: ResponseInit) {
    return new NextResponse(JSON.stringify(body), {
      ...init,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...(init?.headers as Record<string, string> | undefined) }
    });
  }
  static redirect(url: string | URL, init?: ResponseInit | number): NextResponse {
    const status = typeof init === 'number' ? init : (init?.status ?? 303);
    const rest = typeof init === 'number' ? undefined : init;
    return new NextResponse(null, { ...rest, status, headers: { Location: String(url), ...(rest?.headers as Record<string, string> | undefined) } });
  }
}

/**
 * Reject cross-site browser submissions (form-based CSRF) for endpoints that
 * mutate session or send mail. Server-to-server proxies send no Origin header
 * and pass through; browsers always send Origin on cross-site POSTs.
 */
export function ensureTrustedOrigin(request: Request): Response | null {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  let matchesHost = false;
  try {
    const url = new URL(origin);
    matchesHost = ['http:', 'https:'].includes(url.protocol) && url.host === request.headers.get('host');
  } catch { /* unparseable origins fall through to the comparisons below */ }
  const configuredOrigin = process.env.BASE_URL ? new URL(process.env.BASE_URL).origin : null;
  if (origin === configuredOrigin) return null;
  if (origin === new URL(request.url).origin) return null;
  if (matchesHost) return null;
  return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
}

/** Copy queued Set-Cookie / custom headers from the request context onto a response. */
export function attach(response: Response): Response {
  const context = currentContext();
  if (!context) return response;
  const queued = context.headers.get('set-cookie');
  if (!queued && context.headers.size === 0) return response;
  const headers = new Headers(response.headers);
  if (queued) {
    headers.delete('set-cookie');
    for (const value of queued.split('\u0000')) {
      if (value) headers.append('Set-Cookie', value);
    }
  }
  for (const [name, value] of context.headers) {
    if (name === 'set-cookie') continue;
    headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

// ApiError is now a legacy alias of the canonical AppError hierarchy (src/errors.ts).
export { ApiError } from './errors';

export function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

export function forbidden() {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

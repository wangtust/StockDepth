import { currentContext } from './context';

/** Parse the request Cookie header into a map. */
export function readCookies(): Map<string, string> {
  const header = currentContext()?.request.headers.get('cookie') || '';
  const jar = new Map<string, string>();
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    jar.set(name, decodeURIComponent(part.slice(index + 1).trim()));
  }
  return jar;
}

/** Queue a Set-Cookie for the running request. */
export function setCookie(
  name: string,
  value: string,
  options: { expires?: Date; httpOnly?: boolean; secure?: boolean; sameSite?: 'lax' | 'strict' | 'none' } = {}
) {
  const context = currentContext();
  if (!context) throw new Error('setCookie outside request context');
  if (value === '') context.cookies.delete(name);
  else context.cookies.set(name, value);
  const parts = [`${name}=${value}`, 'Path=/', 'HttpOnly'];
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`);
  if (options.secure) parts.push('Secure');
  parts.push(`SameSite=${options.sameSite || 'lax'}`);
  const existing = context.headers.get('set-cookie');
  const serialized = parts.join('; ');
  context.headers.set('set-cookie', existing ? `${existing}\u0000${serialized}` : serialized);
}

export function deleteCookie(name: string) {
  setCookie(name, '', { expires: new Date(0) });
}

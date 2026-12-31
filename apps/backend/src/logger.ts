/**
 * Structured JSON logging (CONTRACTS §6): one JSON object per line with
 * ts/level/msg plus request fields. Sensitive material (cookies, tokens,
 * secrets, report bodies, request bodies, query strings) must never be
 * logged; this module drops known-sensitive keys defensively and truncates
 * long values.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const SENSITIVE_KEY = /(cookie|authorization|token|secret|password|passwd|api[_-]?key|keyring|session|report|content|body|payload)/i;
const MAX_STRING = 500;

function currentLevel(): number {
  const configured = (process.env.STOCKDEPTH_LOG_LEVEL || 'info').toLowerCase();
  return LEVELS[configured as LogLevel] ?? LEVELS.info;
}

function sanitize(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[depth]';
  if (typeof value === 'string') return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  if (value instanceof Error) {
    // Server-side stack is useful for operators and never leaves the process;
    // messages may contain SQL fragments but never credentials.
    return { name: value.name, message: String(value.message).slice(0, MAX_STRING), stack: value.stack?.slice(0, 4000) };
  }
  if (Array.isArray(value)) return value.slice(0, 50).map(item => sanitize(item, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (SENSITIVE_KEY.test(key)) {
        out[key] = '[redacted]';
      } else {
        out[key] = sanitize(item, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export interface LogFields {
  requestId?: string;
  method?: string;
  path?: string;
  status?: number;
  durationMs?: number;
  userId?: number;
  [key: string]: unknown;
}

export function log(level: LogLevel, msg: string, fields: LogFields = {}): void {
  if (LEVELS[level] < currentLevel()) return;
  const safeFields = sanitize(fields) as Record<string, unknown>;
  const entry: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    msg,
    ...safeFields
  };
  const line = JSON.stringify(entry);
  if (level === 'error' || level === 'warn') process.stderr.write(`${line}\n`);
  else process.stdout.write(`${line}\n`);
}

export function logRequest(fields: LogFields, level: LogLevel = fields.status && fields.status >= 500 ? 'error' : fields.status && fields.status >= 400 ? 'warn' : 'info'): void {
  log(level, 'request', fields);
}
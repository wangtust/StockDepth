// Structured JSON logging for worker processes (CONTRACTS §7).
// One JSON object per line: stable machine-readable fields first (ts, level,
// worker, event), then the caller's fields. Values must never contain
// credentials, report bodies or connection strings; error messages should pass
// through workerErrorMessage() first (cause-chain unwrap + bound + NUL strip).

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export type LogFields = Record<string, unknown>;

export interface Logger {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
  child(fields: LogFields): Logger;
}

function serialize(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (value instanceof Date) return value.toISOString();
  return value;
}

function stringify(fields: LogFields): string {
  try {
    return JSON.stringify(fields, (_key, value) => serialize(value));
  } catch {
    // Cyclic or otherwise unserializable payloads must never crash a worker.
    return JSON.stringify({ serializationError: true });
  }
}

function write(line: string, level: LogLevel) {
  const stream = LEVEL_ORDER[level] >= LEVEL_ORDER.warn ? process.stderr : process.stdout;
  stream.write(line + '\n');
}

export function createLogger(worker: string, options: { level?: LogLevel; base?: LogFields } = {}): Logger {
  const minimum = LEVEL_ORDER[options.level ?? 'info'];
  const base = options.base ?? {};
  function emit(level: LogLevel, event: string, fields: LogFields | undefined) {
    if (LEVEL_ORDER[level] < minimum) return;
    write(stringify({ ts: new Date().toISOString(), level, worker, event, ...base, ...fields }), level);
  }
  const logger: Logger = {
    debug: (event, fields) => emit('debug', event, fields),
    info: (event, fields) => emit('info', event, fields),
    warn: (event, fields) => emit('warn', event, fields),
    error: (event, fields) => emit('error', event, fields),
    child: (fields) => createLogger(worker, { level: (Object.keys(LEVEL_ORDER) as LogLevel[]).find(name => LEVEL_ORDER[name] === minimum), base: { ...base, ...fields } }),
  };
  return logger;
}

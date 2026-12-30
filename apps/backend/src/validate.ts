import { z, type ZodType } from 'zod';
import { AppError, firstIssueMessage } from './errors';

/**
 * Unified input validation helpers (CONTRACTS §6): every route parses
 * body/query/params through zod schemas; failures surface as a single
 * 400 `{ error }` carrying the first readable issue message. Endpoints with
 * frozen custom messages pass them explicitly via `message`.
 */

export interface ParseOptions {
  /** Override the default first-issue message (frozen per-endpoint texts). */
  message?: string;
}

export function parseWith<S extends ZodType>(schema: S, raw: unknown, options: ParseOptions = {}): z.infer<S> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw AppError.badRequest(options.message ?? firstIssueMessage(parsed.error));
  }
  return parsed.data;
}

/** JSON body; malformed JSON is treated as `null` input (existing behavior). */
export async function parseBody<S extends ZodType>(schema: S, request: Request, options: ParseOptions = {}): Promise<z.infer<S>> {
  const raw = await request.json().catch(() => null);
  return parseWith(schema, raw, options);
}

export type FormParseResult<T> = { ok: true; data: T } | { ok: false; message: string };

/**
 * Non-throwing parse for form-style endpoints whose frozen wire renders
 * validation failures as `200 + { error }` (sign-up, account mutations) rather
 * than 400. Returns the first readable issue message for the route to render.
 */
export async function parseFormBody<S extends ZodType>(schema: S, request: Request): Promise<FormParseResult<z.infer<S>>> {
  const raw = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: firstIssueMessage(parsed.error) };
  return { ok: true, data: parsed.data };
}

/** Query string object. */
export function parseQuery<S extends ZodType>(schema: S, url: URL, options: ParseOptions = {}): z.infer<S> {
  return parseWith(schema, Object.fromEntries(url.searchParams), options);
}

/** Route path parameters. */
export function parseParams<S extends ZodType>(schema: S, params: Record<string, string>, options: ParseOptions = {}): z.infer<S> {
  return parseWith(schema, params, options);
}

/** Positive integer route param with the frozen 404/400 semantics per route. */
export function parseNumericParam(value: string): number {
  return Number(value);
}
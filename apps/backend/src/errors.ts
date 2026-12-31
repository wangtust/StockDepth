import { ZodError } from 'zod';
import { PaperTradeError } from '@core/paper/trading';
import { ModelSelectionError } from '@core/analysis/model-versions';
import { AmountRangeError } from '@core/paper/amount';

/**
 * Canonical user-safe HTTP error. Wire shape is frozen by CONTRACTS §1.1:
 * `{ "error": string }` plus the HTTP status; optional extra headers (for
 * example Retry-After on 429). Messages must never contain stack traces,
 * paths, SQL, or secrets.
 */
export class AppError extends Error {
  readonly status: number;
  readonly headers?: Record<string, string>;

  constructor(status: number, message: string, headers?: Record<string, string>) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.headers = headers;
  }

  static badRequest(message = 'Invalid request', headers?: Record<string, string>) {
    return new AppError(400, message, headers);
  }
  static unauthorized(message = 'Unauthorized') {
    return new AppError(401, message);
  }
  static forbidden(message = 'Forbidden') {
    return new AppError(403, message);
  }
  static notFound(message = 'Not found') {
    return new AppError(404, message);
  }
  static conflict(message = 'Conflict') {
    return new AppError(409, message);
  }
  /** Existing wire semantics for insufficient analysis credits (frozen). */
  static paymentRequired(message: string) {
    return new AppError(402, message);
  }
  /** Existing wire semantics for out-of-range monetary values (frozen). */
  static unprocessable(message: string) {
    return new AppError(422, message);
  }
  static rateLimited(message = 'Too many requests', retryAfterSeconds = 60) {
    return new AppError(429, message, { 'Retry-After': String(retryAfterSeconds), 'Cache-Control': 'no-store' });
  }
  static unavailable(message = 'Service temporarily unavailable') {
    return new AppError(503, message);
  }
  static internal(message = 'Internal server error.') {
    return new AppError(500, message);
  }
}

/** Legacy alias kept for existing imports; AppError is the canonical class. */
export class ApiError extends AppError {}

export interface ErrorHttpResponse {
  status: number;
  body: Record<string, unknown>;
  headers?: Record<string, string>;
}

export function firstIssueMessage(error: ZodError): string {
  return error.issues[0]?.message || 'Invalid request';
}

/**
 * Extract a Postgres error code. Drizzle wraps query errors: the real
 * `PostgresError` (with `.code`) lives on `error.cause`, while the outer
 * wrapper's `.code` is undefined. Checking only `.code` silently misses every
 * constraint violation (this is why the intended 409 for duplicate email was
 * dead code and surfaced as a 500).
 */
export function pgErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const direct = (error as { code?: unknown }).code;
  if (typeof direct === 'string') return direct;
  const cause = (error as { cause?: unknown }).cause;
  if (cause && typeof cause === 'object') {
    const causeCode = (cause as { code?: unknown }).code;
    if (typeof causeCode === 'string') return causeCode;
  }
  return undefined;
}

/**
 * Map any thrown value to the frozen `{ error }` wire shape.
 *
 * Known domain errors keep their exact existing status/message semantics;
 * everything unexpected becomes a generic 500 (details stay server-side in
 * the structured log, never in the response).
 */
export function toErrorHttpResponse(error: unknown): ErrorHttpResponse {
  if (error instanceof AppError) {
    const mapped: ErrorHttpResponse = { status: error.status, body: { error: error.message } };
    if (error.headers) mapped.headers = error.headers;
    return mapped;
  }
  if (error instanceof ZodError) {
    return { status: 400, body: { error: firstIssueMessage(error) } };
  }
  // @core domain errors carry frozen wire semantics (status/message).
  if (error instanceof PaperTradeError) {
    return { status: error.status, body: { error: error.message } };
  }
  if (error instanceof ModelSelectionError) {
    return { status: 400, body: { error: error.message } };
  }
  if (error instanceof AmountRangeError) {
    return { status: 422, body: { error: 'Stored monetary amount exceeds the supported safe integer range.' } };
  }
  if (pgErrorCode(error) === '23505') {
    return { status: 409, body: { error: 'Conflict' } };
  }
  return { status: 500, body: { error: 'Internal server error.' } };
}
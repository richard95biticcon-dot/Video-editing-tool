import type { ApiFailure, ApiSuccess, ErrorCode, Tier } from '@guild/shared';

/** HTTP status used for each error code of the API envelope. */
export const STATUS_BY_CODE = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  upgrade_required: 402,
  insufficient_credits: 402,
  ai_not_configured: 503,
  ai_error: 502,
  billing_not_configured: 503,
  internal: 500,
} as const satisfies Record<ErrorCode, number>;

export type ErrorStatus = (typeof STATUS_BY_CODE)[ErrorCode];

/**
 * The only error modules should throw for an expected failure.
 * The app's error handler turns it into `{ ok: false, error: { code, message, details } }`.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: unknown;
  readonly status: ErrorStatus;
  /** extra response headers, e.g. Retry-After */
  readonly headers: Record<string, string>;

  constructor(code: ErrorCode, message: string, details?: unknown, headers: Record<string, string> = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
    this.status = STATUS_BY_CODE[code];
    this.headers = headers;
  }

  static badRequest(message = 'The request is not valid', details?: unknown): AppError {
    return new AppError('bad_request', message, details);
  }
  static unauthorized(message = 'Sign in to continue'): AppError {
    return new AppError('unauthorized', message);
  }
  static forbidden(message = 'You are not allowed to do that'): AppError {
    return new AppError('forbidden', message);
  }
  static notFound(message = 'Not found'): AppError {
    return new AppError('not_found', message);
  }
  static conflict(message: string, details?: unknown): AppError {
    return new AppError('conflict', message, details);
  }
  /**
   * A conflict caused by one input field (a taken handle, an email already in use). The details name the
   * field and carry a `{ fields: { [field]: message } }` map, which forms show next to that field.
   */
  static fieldConflict(field: string, message: string): AppError {
    return new AppError('conflict', message, { field, fields: { [field]: message } });
  }
  static upgradeRequired(requiredTier: Tier, message?: string): AppError {
    return new AppError('upgrade_required', message ?? `This needs the ${requiredTier} plan`, { requiredTier });
  }
  static insufficientCredits(message = 'You are out of AI credits', details?: unknown): AppError {
    return new AppError('insufficient_credits', message, details);
  }
}

export const success = <T>(data: T): ApiSuccess<T> => ({ ok: true, data });

export const failure = (code: ErrorCode, message: string, details?: unknown): ApiFailure => ({
  ok: false,
  error: details === undefined ? { code, message } : { code, message, details },
});

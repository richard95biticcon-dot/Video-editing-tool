import type { Context, Hono, MiddlewareHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { HttpBindings } from '@hono/node-server';
import type { z } from 'zod';
import { AppError, success } from './errors.ts';
import type { User } from './users.ts';

/** How the current request proved who it is. */
export interface RequestSession {
  id: string;
  userId: string;
  /** "cookie" for browsers, "bearer" for native shells and API clients */
  via: 'cookie' | 'bearer';
  expiresAt: string;
}

export interface AppEnv {
  /** Present when the request came through the Node HTTP server; absent for `app.request()` in tests. */
  Bindings: Partial<HttpBindings>;
  Variables: {
    /** the signed-in member, or null — set for every /api request */
    user: User | null;
    session: RequestSession | null;
    /** best-effort client address, used for rate limiting */
    clientIp: string;
  };
}

export type App = Hono<AppEnv>;
export type AppContext = Context<AppEnv>;
export type AppMiddleware = MiddlewareHandler<AppEnv>;

/** Sends `{ ok: true, data }`. Every successful /api response goes through this. */
export function ok<T>(c: AppContext, data: T, status: ContentfulStatusCode = 200): Response {
  return c.json(success(data), status);
}

/** One validation problem, as sent in `error.details` of a bad_request response. */
export interface ValidationIssue {
  /** where in the input, e.g. ["settings", "weeklyGoal"]; empty for the whole body */
  path: (string | number)[];
  message: string;
  code: string;
}

function toIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.map((part) => (typeof part === 'number' ? part : String(part))),
    message: issue.message,
    code: issue.code ?? 'invalid',
  }));
}

function summarize(issues: ValidationIssue[]): string {
  const first = issues[0];
  if (!first) return 'The request is not valid';
  const where = first.path.length > 0 ? `${first.path.join('.')}: ` : '';
  return `${where}${first.message}`;
}

/** Validates any value against a schema; throws bad_request with the field issues as `details`. */
export function validate<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = toIssues(result.error);
  throw new AppError('bad_request', summarize(issues), issues);
}

/** Reads the request body as JSON. An empty body reads as `{}`; malformed JSON is a bad_request, never a crash. */
export async function readJson(c: AppContext): Promise<unknown> {
  const raw = await c.req.text();
  if (raw.trim() === '') return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new AppError('bad_request', 'The request body is not valid JSON');
  }
}

/** Reads and validates a JSON request body; throws bad_request with the field issues as `details`. */
export async function parseBody<S extends z.ZodType>(c: AppContext, schema: S): Promise<z.output<S>> {
  return validate(schema, await readJson(c));
}

/** Validates the query string. Repeated keys (?tag=a&tag=b) arrive as arrays, single keys as strings. */
export function parseQuery<S extends z.ZodType>(c: AppContext, schema: S): z.output<S> {
  const query: Record<string, string | string[]> = {};
  for (const [key, values] of Object.entries(c.req.queries())) {
    if (values === undefined) continue;
    const [first] = values;
    query[key] = values.length === 1 && first !== undefined ? first : values;
  }
  return validate(schema, query);
}

/** Validates the path parameters (`/api/things/:id`). */
export function parseParams<S extends z.ZodType>(c: AppContext, schema: S): z.output<S> {
  return validate(schema, c.req.param());
}

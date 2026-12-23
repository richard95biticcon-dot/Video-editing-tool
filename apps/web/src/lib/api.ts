import type { ApiResponse, ErrorCode } from '@guild/shared';
import { isNativeShell } from './platform.ts';
import { STORAGE_KEYS, storage } from './storage.ts';

/**
 * The only fetch layer in the web app.
 *
 *   const me = await api.get<Me>('/auth/me');
 *   const post = await api.post<Post>('/community/posts', { title, body });
 *
 * - Paths are relative to `/api` ("/auth/me" and "/api/auth/me" are both accepted).
 * - Every JSON endpoint answers with the ApiResponse envelope; the helpers return `data`
 *   or throw an ApiError carrying the server's `code`, `message` and `details`.
 * - Browsers authenticate with the httpOnly session cookie (`credentials: 'include'`).
 *   Native shells send `Authorization: Bearer <token>` using the token saved at sign-in.
 * - The API origin is `VITE_API_URL` at build time, or a runtime override from a native shell.
 */

export const CLIENT_HEADER = 'X-Guild-Client';
export const CLIENT_NAME = 'web';

/** Server error codes plus the two failures that happen before a valid envelope arrives. */
export type ApiErrorCode = ErrorCode | 'network' | 'invalid_response';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  /** HTTP status, or 0 when the request never got a response. */
  readonly status: number;
  /** e.g. zod issues for bad_request, or { requiredTier } for upgrade_required */
  readonly details: unknown;

  constructor(code: ApiErrorCode, message: string, options: { status?: number; details?: unknown; cause?: unknown } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ApiError';
    this.code = code;
    this.status = options.status ?? 0;
    this.details = options.details;
  }

  /** True for failures worth retrying automatically: offline, timeouts, 5xx. */
  get transient(): boolean {
    return this.code === 'network' || this.code === 'invalid_response' || this.status >= 500;
  }
}

export function isApiError(error: unknown, code?: ApiErrorCode): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

/** A message that is safe to show to a member, whatever was thrown. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError) return error.message || fallback;
  return fallback;
}

// ---------------------------------------------------------------------------
// Base URL
// ---------------------------------------------------------------------------

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

/** Origin of the API ("" means same origin, which is the normal browser deployment). */
export function getApiBase(): string {
  if (typeof window !== 'undefined') {
    const runtime = window.__GUILD_API_URL__ ?? window.guildDesktop?.apiUrl;
    if (runtime) return trimTrailingSlash(runtime);
    const saved = storage.get<string | null>(STORAGE_KEYS.apiUrl, null);
    if (saved) return trimTrailingSlash(saved);
  }
  const fromEnv = import.meta.env.VITE_API_URL;
  return fromEnv ? trimTrailingSlash(fromEnv) : '';
}

/** Lets a native shell point the app at a different server at runtime (null restores the default). */
export function setApiBase(url: string | null): void {
  if (url) storage.set(STORAGE_KEYS.apiUrl, trimTrailingSlash(url));
  else storage.remove(STORAGE_KEYS.apiUrl);
}

export type QueryValue = string | number | boolean | null | undefined | ReadonlyArray<string | number | boolean>;
export type QueryParams = Record<string, QueryValue>;

/** Builds the absolute URL of an API path, e.g. apiUrl('/learn/tracks', { category: 'offers' }). */
export function apiUrl(path: string, query?: QueryParams): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const withPrefix = normalized === '/api' || normalized.startsWith('/api/') ? normalized : `/api${normalized}`;
  let url = getApiBase() + withPrefix;
  if (query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      if (Array.isArray(value)) value.forEach((item) => params.append(key, String(item)));
      else params.set(key, String(value));
    }
    const search = params.toString();
    if (search) url += (url.includes('?') ? '&' : '?') + search;
  }
  return url;
}

// ---------------------------------------------------------------------------
// Session token (native shells)
// ---------------------------------------------------------------------------

/** True when the API is on another origin than the page, so cookies may not travel. */
function isCrossOriginApi(): boolean {
  const base = getApiBase();
  if (!base || typeof window === 'undefined') return false;
  try {
    return new URL(base).origin !== window.location.origin;
  } catch {
    return false;
  }
}

/** Native shells (and split-origin deployments) keep the session token; browsers rely on the cookie. */
export function usesBearerAuth(): boolean {
  return isNativeShell() || isCrossOriginApi();
}

export function getAuthToken(): string | null {
  return storage.get<string | null>(STORAGE_KEYS.authToken, null);
}

export function setAuthToken(token: string | null): void {
  if (token) storage.set(STORAGE_KEYS.authToken, token);
  else storage.remove(STORAGE_KEYS.authToken);
}

// ---------------------------------------------------------------------------
// Unauthorized handling
// ---------------------------------------------------------------------------

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

/**
 * Called when any request outside `/auth/*` comes back 401, i.e. the session ended under us.
 * The AuthProvider uses it to drop the member back to the sign-in screen.
 */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export interface RequestOptions {
  query?: QueryParams;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export interface FullRequestOptions extends RequestOptions {
  method?: string;
  /** Plain values are sent as JSON; FormData / Blob / string bodies are sent untouched. */
  body?: unknown;
}

function isPassthroughBody(body: unknown): body is BodyInit {
  return (
    typeof body === 'string' ||
    body instanceof FormData ||
    body instanceof Blob ||
    body instanceof URLSearchParams ||
    body instanceof ArrayBuffer
  );
}

function buildInit(options: FullRequestOptions, accept: string): RequestInit {
  const headers = new Headers(options.headers);
  headers.set(CLIENT_HEADER, CLIENT_NAME);
  if (!headers.has('Accept')) headers.set('Accept', accept);

  const token = getAuthToken();
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);

  let body: BodyInit | undefined;
  if (options.body !== undefined && options.body !== null) {
    if (isPassthroughBody(options.body)) {
      body = options.body;
    } else {
      body = JSON.stringify(options.body);
      if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    }
  }

  return {
    method: options.method ?? (body === undefined ? 'GET' : 'POST'),
    headers,
    body,
    credentials: 'include',
    signal: options.signal,
  };
}

async function send(path: string, options: FullRequestOptions, accept: string): Promise<Response> {
  try {
    return await fetch(apiUrl(path, options.query), buildInit(options, accept));
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new ApiError(
      'network',
      offline ? 'You are offline. Check your connection and try again.' : 'Could not reach the server. Please try again.',
      { cause },
    );
  }
}

function isEnvelope(value: unknown): value is ApiResponse<unknown> {
  return typeof value === 'object' && value !== null && typeof (value as { ok?: unknown }).ok === 'boolean';
}

function isAuthPath(path: string): boolean {
  return /^\/?(api\/)?auth\//.test(path);
}

async function failFromResponse(path: string, response: Response): Promise<never> {
  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    parsed = undefined;
  }
  throw toApiError(path, response.status, parsed);
}

function toApiError(path: string, status: number, parsed: unknown): ApiError {
  if (status === 401 && !isAuthPath(path)) unauthorizedListeners.forEach((listener) => listener());
  if (isEnvelope(parsed) && !parsed.ok) {
    return new ApiError(parsed.error.code, parsed.error.message, { status, details: parsed.error.details });
  }
  return new ApiError('invalid_response', 'The server sent a response the app could not read. Please try again.', {
    status,
  });
}

async function request<T>(path: string, options: FullRequestOptions = {}): Promise<T> {
  const response = await send(path, options, 'application/json');
  if (response.status === 204) return undefined as T;

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    parsed = undefined;
  }
  if (isEnvelope(parsed) && parsed.ok) return parsed.data as T;
  throw toApiError(path, response.status, parsed);
}

// ---------------------------------------------------------------------------
// Streaming (server-sent events over fetch, so headers and POST bodies work)
// ---------------------------------------------------------------------------

export interface ServerSentEvent {
  /** The SSE `event:` field ("message" when the server did not name the event). */
  event: string;
  /** The raw `data:` payload (multi-line data joined with "\n"). */
  data: string;
  id: string | null;
}

/** Parses a `text/event-stream` response body into events as they arrive. */
export async function* readServerSentEvents(
  response: Response,
  /** Called for every chunk received, including keep-alive comments. */
  onActivity?: () => void,
): AsyncGenerator<ServerSentEvent, void, undefined> {
  const body = response.body;
  if (!body) return;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let event = 'message';
  let data: string[] = [];
  let id: string | null = null;

  try {
    for (;;) {
      const { value, done } = await reader.read();
      onActivity?.();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });

      let newline: number;
      while ((newline = buffer.search(/\r\n|\n|\r/)) !== -1) {
        // A lone "\r" at the very end may be the first half of "\r\n": wait for more bytes.
        if (!done && buffer[newline] === '\r' && newline === buffer.length - 1) break;
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + (buffer.startsWith('\r\n', newline) ? 2 : 1));

        if (line === '') {
          if (data.length > 0) yield { event, data: data.join('\n'), id };
          event = 'message';
          data = [];
          continue;
        }
        if (line.startsWith(':')) continue; // comment / keep-alive
        const colon = line.indexOf(':');
        const field = colon === -1 ? line : line.slice(0, colon);
        let value = colon === -1 ? '' : line.slice(colon + 1);
        if (value.startsWith(' ')) value = value.slice(1);
        if (field === 'event') event = value;
        else if (field === 'data') data.push(value);
        else if (field === 'id') id = value;
      }

      if (done) {
        if (data.length > 0) yield { event, data: data.join('\n'), id };
        return;
      }
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
}

export interface StreamEvent<T = unknown> {
  event: string;
  /** `data` parsed as JSON when it is JSON, otherwise the raw string. */
  data: T;
}

function parseEventData(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * Calls a streaming endpoint and yields its events as they arrive.
 *
 *   const controller = new AbortController();
 *   for await (const { event, data } of api.stream<CoachEvent>('/ai/chat', { body: { message }, signal: controller.signal })) {
 *     if (event === 'delta') append(data.text);
 *   }
 *
 * A non-2xx response is thrown as an ApiError before the first event, exactly like `api.post`.
 * An `event: error` whose data is `{ code, message }` is thrown as an ApiError mid-stream.
 */
async function* stream<T = unknown>(
  path: string,
  options: FullRequestOptions = {},
): AsyncGenerator<StreamEvent<T>, void, undefined> {
  const response = await send(path, { method: options.body === undefined ? 'GET' : 'POST', ...options }, 'text/event-stream');
  if (!response.ok) await failFromResponse(path, response);

  for await (const raw of readServerSentEvents(response)) {
    const data = parseEventData(raw.data);
    if (raw.event === 'error') {
      const failure = (isEnvelope(data) && !data.ok ? data.error : data) as { code?: ApiErrorCode; message?: string; details?: unknown };
      throw new ApiError(failure?.code ?? 'internal', failure?.message ?? 'The stream ended with an error.', {
        status: response.status,
        details: failure?.details,
      });
    }
    yield { event: raw.event, data: data as T };
  }
}

/** Opens a raw streaming response (used by the realtime connection). Throws ApiError on a non-2xx status. */
export async function openStream(path: string, options: FullRequestOptions = {}): Promise<Response> {
  const response = await send(path, options, 'text/event-stream');
  if (!response.ok) await failFromResponse(path, response);
  return response;
}

export const api = {
  request,
  get: <T>(path: string, options?: RequestOptions) => request<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: RequestOptions & { body?: unknown }) => request<T>(path, { ...options, method: 'DELETE' }),
  stream,
  url: apiUrl,
};

// ---------------------------------------------------------------------------
// Field errors
// ---------------------------------------------------------------------------

interface IssueLike {
  path?: ReadonlyArray<string | number>;
  message?: string;
}

function issuesFrom(details: unknown): IssueLike[] {
  if (Array.isArray(details)) return details as IssueLike[];
  if (typeof details === 'object' && details !== null) {
    const issues = (details as { issues?: unknown }).issues;
    if (Array.isArray(issues)) return issues as IssueLike[];
  }
  return [];
}

/**
 * Turns the `details` of a `bad_request` (zod issues) into `{ fieldName: message }` for forms.
 * Nested paths are joined with dots ("business.offer"). Understands a raw issue array, `{ issues }`,
 * zod's flattened `{ fieldErrors }` and a plain `{ fields: { name: message } }` map.
 */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const details = error.details;
  const result: Record<string, string> = {};

  for (const issue of issuesFrom(details)) {
    const key = (issue.path ?? []).join('.');
    if (key && issue.message && !(key in result)) result[key] = issue.message;
  }

  if (typeof details === 'object' && details !== null && !Array.isArray(details)) {
    const record = details as { fieldErrors?: unknown; fields?: unknown };
    for (const source of [record.fieldErrors, record.fields]) {
      if (typeof source !== 'object' || source === null) continue;
      for (const [key, value] of Object.entries(source)) {
        if (key in result) continue;
        const message = Array.isArray(value) ? value[0] : value;
        if (typeof message === 'string' && message) result[key] = message;
      }
    }
  }
  return result;
}

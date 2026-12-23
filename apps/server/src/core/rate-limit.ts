import { AppError } from './errors.ts';
import type { AppContext, AppMiddleware } from './http.ts';

export interface RateLimitOptions {
  /** unique name of the limit, e.g. "ai.chat" — also the namespace of its counters */
  name: string;
  /** how many requests are allowed per window */
  limit: number;
  windowMs: number;
  /** who is being limited; defaults to the signed-in member, or the client address when signed out */
  key?: (c: AppContext) => string;
  /** message sent with the rate_limited error */
  message?: string;
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  /** seconds until the next request would be allowed (0 when allowed) */
  retryAfterSeconds: number;
}

export interface RateLimiter {
  /** Records one hit for `key` if the limit allows it. */
  take(key: string): RateLimitDecision;
  /** Forgets the hits of `key` (e.g. after a successful login). */
  reset(key: string): void;
  /** Gives back the most recent hit of `key`: for a limit that counts failures only, after the attempt succeeded. */
  refund(key: string): void;
}

export interface RateLimits {
  /** A Hono middleware enforcing a sliding-window limit; responds with rate_limited and a Retry-After header. */
  middleware(options: RateLimitOptions): AppMiddleware;
  /** The same limiter without the middleware, for limits that depend on the request body. */
  limiter(options: Pick<RateLimitOptions, 'name' | 'limit' | 'windowMs'>): RateLimiter;
  stop(): void;
}

const SWEEP_MS = 60_000;

/** In-memory sliding-window log: exact, and plenty for one process. Counters reset when the server restarts. */
export function createRateLimits(enabled: boolean): RateLimits {
  const windows = new Map<string, { hits: Map<string, number[]>; windowMs: number }>();

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const { hits, windowMs } of windows.values()) {
      for (const [key, times] of hits) {
        const last = times[times.length - 1];
        if (last === undefined || last <= now - windowMs) hits.delete(key);
      }
    }
  }, SWEEP_MS);
  sweep.unref();

  const limiter = (options: Pick<RateLimitOptions, 'name' | 'limit' | 'windowMs'>): RateLimiter => {
    if (windows.has(options.name)) throw new Error(`Rate limit "${options.name}" is already defined`);
    const hits = new Map<string, number[]>();
    windows.set(options.name, { hits, windowMs: options.windowMs });
    return {
      take(key) {
        if (!enabled) return { allowed: true, remaining: options.limit, retryAfterSeconds: 0 };
        const now = Date.now();
        const cutoff = now - options.windowMs;
        const recent = (hits.get(key) ?? []).filter((time) => time > cutoff);
        if (recent.length >= options.limit) {
          hits.set(key, recent);
          const oldest = recent[0] ?? now;
          return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000)) };
        }
        recent.push(now);
        hits.set(key, recent);
        return { allowed: true, remaining: options.limit - recent.length, retryAfterSeconds: 0 };
      },
      reset(key) {
        hits.delete(key);
      },
      refund(key) {
        const times = hits.get(key);
        if (!times) return;
        times.pop();
        if (times.length === 0) hits.delete(key);
      },
    };
  };

  return {
    limiter,
    middleware(options) {
      const bucket = limiter(options);
      const keyOf = options.key ?? ((c: AppContext) => c.get('user')?.id ?? `ip:${c.get('clientIp')}`);
      return async (c, next) => {
        const decision = bucket.take(keyOf(c));
        if (!decision.allowed) throw rateLimited(decision, options.message);
        await next();
      };
    },
    stop() {
      clearInterval(sweep);
      windows.clear();
    },
  };
}

export function rateLimited(decision: RateLimitDecision, message?: string): AppError {
  return new AppError(
    'rate_limited',
    message ?? 'Too many requests. Please wait a moment and try again.',
    { retryAfterSeconds: decision.retryAfterSeconds },
    { 'Retry-After': String(decision.retryAfterSeconds) },
  );
}

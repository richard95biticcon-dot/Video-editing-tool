import { cors } from 'hono/cors';
import type { Config } from './config.ts';
import { CLIENT_HEADER } from './auth.ts';
import type { AppMiddleware } from './http.ts';

export const CSP_DIRECTIVES = [
  'default-src',
  'script-src',
  'style-src',
  'img-src',
  'font-src',
  'connect-src',
  'media-src',
  'frame-src',
  'worker-src',
  'manifest-src',
  'form-action',
] as const;
export type CspDirective = (typeof CSP_DIRECTIVES)[number];

export interface ContentSecurityPolicy {
  /**
   * Adds sources to a directive of the policy sent with the web app, e.g.
   * `ctx.csp.allow('script-src', 'https://js.stripe.com')`. Call it from `register(app, ctx)`.
   */
  allow(directive: CspDirective, ...sources: string[]): void;
  /** The policy header value for HTML pages and static files. */
  header(): string;
}

/**
 * The policy for the single-page app: scripts only from our own origin (no inline scripts, no eval),
 * styles from our origin plus inline style attributes (React sets them), images from anywhere over https
 * (avatars), and nobody may frame the app.
 */
export function createContentSecurityPolicy(): ContentSecurityPolicy {
  const directives: Record<CspDirective, Set<string>> = {
    'default-src': new Set(["'self'"]),
    'script-src': new Set(["'self'"]),
    'style-src': new Set(["'self'", "'unsafe-inline'"]),
    'img-src': new Set(["'self'", 'data:', 'blob:', 'https:']),
    'font-src': new Set(["'self'", 'data:']),
    'connect-src': new Set(["'self'"]),
    'media-src': new Set(["'self'", 'blob:', 'https:']),
    'frame-src': new Set(["'self'"]),
    'worker-src': new Set(["'self'", 'blob:']),
    'manifest-src': new Set(["'self'"]),
    'form-action': new Set(["'self'"]),
  };
  let cached: string | null = null;
  return {
    allow(directive, ...sources) {
      const set = directives[directive];
      if (!set) throw new Error(`Unknown CSP directive "${directive}"`);
      for (const source of sources) {
        if (/[;,\s]/.test(source)) throw new Error(`"${source}" is not a single CSP source`);
        set.add(source);
      }
      cached = null;
    },
    header() {
      cached ??= [
        ...CSP_DIRECTIVES.map((name) => `${name} ${[...directives[name]].join(' ')}`),
        "object-src 'none'",
        "base-uri 'self'",
        "frame-ancestors 'none'",
      ].join('; ');
      return cached;
    },
  };
}

/** JSON never needs to load anything: lock API responses down completely. */
const API_CSP = "default-src 'none'; frame-ancestors 'none'";

export function securityHeaders(config: Config, csp: ContentSecurityPolicy): AppMiddleware {
  return async (c, next) => {
    await next();
    const isApi = c.req.path === '/api' || c.req.path.startsWith('/api/');
    const headers = c.res.headers;
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self)');
    headers.set('Content-Security-Policy', isApi ? API_CSP : csp.header());
    if (config.cookieSecure) headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    if (isApi && !headers.has('Cache-Control')) headers.set('Cache-Control', 'no-store');
  };
}

/** CORS with credentials, only for the configured origins (public URL, CORS_ORIGINS, native shells). */
export function corsMiddleware(config: Config): AppMiddleware {
  const allowed = new Set(config.corsOrigins);
  return cors({
    origin: (origin) => (allowed.has(origin) ? origin : null),
    credentials: true,
    allowMethods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', CLIENT_HEADER, 'Last-Event-ID'],
    exposeHeaders: ['Retry-After'],
    maxAge: 600,
  });
}

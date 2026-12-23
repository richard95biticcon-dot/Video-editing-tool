import type { Auth, Registration, RegistrationGuard } from './auth.ts';
import type { EventBus } from './bus.ts';
import type { Config } from './config.ts';
import type { ContentService } from './content.ts';
import type { Db } from './db.ts';
import type { AppMiddleware } from './http.ts';
import type { Logger } from './logger.ts';
import type { RateLimitOptions, RateLimiter } from './rate-limit.ts';
import type { Realtime } from './realtime.ts';
import type { Features, Stats } from './registries.ts';
import type { Secrets } from './secrets.ts';
import type { ContentSecurityPolicy } from './security.ts';
import type { SettingsStore } from './settings.ts';
import type { Users } from './users.ts';

/** Everything a module receives. One instance per app; nothing in it is global. */
export interface Ctx {
  /** resolved configuration (environment variables and createApp options) */
  config: Config;
  /** SQLite helpers: get / all / run / exec / transaction */
  db: Db;
  /** structured logger; use `ctx.log.child('<module>')` */
  log: Logger;
  /** typed domain events — the only way modules talk to each other */
  bus: EventBus;
  /** push messages to connected members over GET /api/stream */
  realtime: Realtime;
  /** the validated lesson library, in memory */
  content: ContentService;
  /** key/value JSON settings stored in the database */
  settings: SettingsStore;
  /** AES-256-GCM encryption for stored API keys, plus signing */
  secrets: Secrets;
  /** members: lookups, API shapes, updates, credits and tier */
  users: Users;
  /** passwords and sessions */
  auth: Auth;
  /** feature flags surfaced in GET /api/config */
  features: Features;
  /** registration mode and guards */
  registration: Registration;
  /** the same array as `registration.guards`: push a function that may reject a sign-up */
  registrationGuards: RegistrationGuard[];
  /** named counters for the admin overview */
  stats: Stats;
  /** sliding-window rate limit middleware */
  rateLimit(options: RateLimitOptions): AppMiddleware;
  /** the limiter behind `rateLimit`, for limits keyed by something in the request body */
  rateLimiter(options: Pick<RateLimitOptions, 'name' | 'limit' | 'windowMs'>): RateLimiter;
  /** extend the Content-Security-Policy of the web app (e.g. a payment provider's script) */
  csp: ContentSecurityPolicy;
  /** run cleanup (timers, connections) when the app closes; hooks run in reverse order */
  onClose(hook: () => void | Promise<void>): void;
}

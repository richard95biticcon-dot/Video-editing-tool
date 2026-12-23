import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { compress } from 'hono/compress';
import { HTTPException } from 'hono/http-exception';
import { ZodError } from 'zod';
import { createAuth, createBootstrap, createRegistration } from './core/auth.ts';
import { createEventBus } from './core/bus.ts';
import { type ConfigOverrides, type Env, loadConfig } from './core/config.ts';
import { createContentService } from './core/content.ts';
import type { Ctx } from './core/ctx.ts';
import { openDatabase, runMigrations } from './core/db.ts';
import { AppError, failure } from './core/errors.ts';
import type { App, AppEnv } from './core/http.ts';
import { type Logger, type LogSink, createLogger } from './core/logger.ts';
import { coreMigrations } from './core/migrations.ts';
import type { ServerModule } from './core/module.ts';
import { createRateLimits } from './core/rate-limit.ts';
import { createRealtimeHub } from './core/realtime.ts';
import { createFeatures, createStats } from './core/registries.ts';
import { registerCoreRoutes } from './core/routes.ts';
import { createSecrets } from './core/secrets.ts';
import { corsMiddleware, createContentSecurityPolicy, securityHeaders } from './core/security.ts';
import { createSettingsStore } from './core/settings.ts';
import { staticFiles } from './core/static.ts';
import { createUsers } from './core/users.ts';
import { modules as registeredModules } from './modules/index.ts';

export interface CreateAppOptions extends ConfigOverrides {
  /**
   * Environment variables to read settings from; defaults to `process.env`.
   * Pass `{}` to ignore the environment (tests) — explicit options always win over it.
   */
  processEnv?: Env;
  /** Replace the module list (tests of the core, or of one module in isolation). Defaults to every module. */
  modules?: ServerModule[];
  /** Where log lines go; defaults to the console. */
  logSink?: LogSink;
}

export interface GuildApp {
  /** The Hono app: `app.fetch` for a server, `app.request()` in tests. */
  app: App;
  ctx: Ctx;
  /** Stops timers, ends open streams and closes the database. Safe to call more than once. */
  close(): Promise<void>;
}

const isApiPath = (path: string): boolean => path === '/api' || path.startsWith('/api/');
/** A request path as it may appear in a log line: a password reset token in it is a credential and is left out. */
const loggedPath = (path: string): string => path.replace(/^(\/api\/auth\/reset\/|\/reset\/).+$/, '$1[token]');

/**
 * Builds the whole server: configuration, database (migrations included), services, every module and the
 * routes. It does not listen on a port — `main.ts` (or Electron, or a test) decides what to do with `app`.
 */
export function createApp(options: CreateAppOptions = {}): GuildApp {
  const { processEnv, modules = registeredModules, logSink, ...overrides } = options;
  const config = loadConfig(overrides, processEnv ?? process.env);
  const log: Logger = createLogger(config.logLevel, logSink);

  const names = new Set<string>();
  for (const module of modules) {
    if (!/^[a-z][a-z0-9]*$/.test(module.name) || module.name === 'core') throw new Error(`"${module.name}" is not a valid module name`);
    if (names.has(module.name)) throw new Error(`Module "${module.name}" is listed twice`);
    names.add(module.name);
  }

  const db = openDatabase(config.databasePath);
  const closeHooks: (() => void | Promise<void>)[] = [];
  let closed = false;

  try {
    runMigrations(
      db,
      [{ owner: 'core', migrations: coreMigrations }, ...modules.map((module) => ({ owner: module.name, migrations: module.migrations }))],
      log.child('db'),
    );

    const bus = createEventBus(log.child('bus'));
    const hub = createRealtimeHub(log.child('realtime'));
    const settings = createSettingsStore(db, log.child('settings'));
    const users = createUsers(db, bus, log.child('users'), {
      // A suspended member (or a closed account) loses access immediately, not when their session would have expired.
      onSuspended: (userId) => hub.disconnect(userId),
      // Whoever changed the member (their other device, billing, gamification, an admin), every open tab of
      // theirs refetches GET /api/auth/me: tier, credits and XP on screen never go stale.
      onChanged: (userId) => hub.publish(userId, { type: 'me.updated', data: {} }),
    });
    const content = createContentService(config.contentDir, log.child('content'), { watch: config.contentWatch });
    const rateLimits = createRateLimits(config.rateLimits);
    const registration = createRegistration(config, settings);
    const bootstrap = createBootstrap(config, db, settings, users);
    const authHandle = createAuth({
      config,
      db,
      log: log.child('auth'),
      bus,
      users,
      registration,
      bootstrap,
      rateLimits,
      // A realtime stream is authorized when it opens, so it must not outlive the session that opened it:
      // signing out, changing the password and "sign out everywhere" all cut the streams at once.
      onSessionRevoked: (sessionId) => hub.disconnectSession(sessionId),
      onSessionsRevoked: (userId, exceptSessionId) => hub.disconnect(userId, exceptSessionId),
    });
    const features = createFeatures(log);
    const stats = createStats(log.child('stats'));
    const csp = createContentSecurityPolicy();

    closeHooks.push(
      () => db.close(),
      () => rateLimits.stop(),
      () => authHandle.stop(),
      () => content.stop(),
      () => hub.disconnectAll(),
    );

    const ctx: Ctx = {
      config,
      db,
      log,
      bus,
      realtime: hub,
      content,
      settings,
      secrets: createSecrets(config.appSecret),
      users,
      auth: authHandle.auth,
      features,
      registration,
      registrationGuards: registration.guards,
      stats,
      rateLimit: (limit) => rateLimits.middleware(limit),
      rateLimiter: (limit) => rateLimits.limiter(limit),
      csp,
      onClose: (hook) => {
        closeHooks.push(hook);
      },
    };

    stats.register('members', () => {
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const row = db.get<Record<string, number | null>>(
        `SELECT SUM(status <> 'deleted') AS total,
                SUM(status = 'suspended') AS suspended,
                SUM(status = 'deleted') AS closed,
                SUM(tier = 'pro') AS pro,
                SUM(tier = 'elite') AS elite,
                SUM(onboarded) AS onboarded,
                SUM(created_at >= ?) AS joinedLast7Days,
                SUM(last_seen_at >= ?) AS activeLast7Days
           FROM users`,
        weekAgo,
        weekAgo,
      );
      const counters: Record<string, number> = { online: hub.onlineUserIds().length };
      for (const [key, value] of Object.entries(row ?? {})) counters[key] = value ?? 0;
      return counters;
    });
    stats.register('library', () => ({
      tracks: content.totals.tracks,
      lessons: content.totals.lessons,
      minutes: content.totals.minutes,
      problems: content.problems.length,
    }));

    const app: App = new Hono<AppEnv>();

    app.onError((err, c) => {
      const api = isApiPath(c.req.path);
      if (err instanceof AppError) {
        for (const [name, value] of Object.entries(err.headers)) c.header(name, value);
        return c.json(failure(err.code, err.message, err.details), err.status);
      }
      if (err instanceof ZodError) {
        // A schema.parse() that a handler did not route through validate(): still a client error.
        const issues = err.issues.map((issue) => ({ path: issue.path.map((part) => (typeof part === 'number' ? part : String(part))), message: issue.message, code: issue.code ?? 'invalid' }));
        return c.json(failure('bad_request', issues[0]?.message ?? 'The request is not valid', issues), 400);
      }
      if (err instanceof HTTPException) {
        if (!api) return err.getResponse();
        if (err.status === 413) return c.json(failure('bad_request', 'The request is too large'), 413);
        if (err.status === 401) return c.json(failure('unauthorized', 'Sign in to continue'), 401);
        if (err.status === 403) return c.json(failure('forbidden', 'You are not allowed to do that'), 403);
        if (err.status === 404) return c.json(failure('not_found', 'Not found'), 404);
        if (err.status >= 400 && err.status < 500) return c.json(failure('bad_request', 'The request is not valid'), err.status);
      }
      // Anything else is a bug or an outage: log everything, tell the client nothing about the internals.
      log.error(`Unhandled error on ${c.req.method} ${loggedPath(c.req.path)}`, { error: err });
      if (!api) return c.text('Something went wrong on our side. Please try again.', 500);
      return c.json(failure('internal', 'Something went wrong on our side. Please try again.'), 500);
    });

    app.notFound((c) => {
      if (isApiPath(c.req.path)) return c.json(failure('not_found', `No such endpoint: ${c.req.method} ${c.req.path}`), 404);
      return c.text('Not found', 404);
    });

    app.use('*', async (c, next) => {
      const started = performance.now();
      await next();
      if (isApiPath(c.req.path)) {
        log.debug(`${c.req.method} ${loggedPath(c.req.path)} ${c.res.status} ${Math.round(performance.now() - started)}ms`);
      }
    });
    app.use('*', securityHeaders(config, csp));
    app.use('*', compress());
    app.use('/api/*', corsMiddleware(config));
    app.use(
      '/api/*',
      bodyLimit({
        maxSize: config.bodyLimitBytes,
        onError: () => {
          throw new HTTPException(413);
        },
      }),
    );
    app.use('/api/*', authHandle.middleware);

    authHandle.routes(app);
    registerCoreRoutes(app, ctx, hub, bootstrap);
    for (const module of modules) {
      try {
        module.register(app, ctx);
      } catch (err) {
        throw new Error(`Module "${module.name}" failed to start: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
      }
    }

    const setupCode = bootstrap.setupCode();
    if (setupCode !== null) {
      // The one place a credential is logged on purpose: whoever can read the server log owns the server.
      log.warn(
        `This server has no admin account yet. Create it at ${config.publicUrl}/register?setup=${setupCode} ` +
          `(setup code: ${setupCode}). Nobody can register until then, and the code stops working once the admin ` +
          'exists. To skip the code, set ADMIN_EMAIL: the account registered with that address becomes the admin.',
      );
    }

    // Unknown /api paths fall through to notFound (the JSON envelope); everything else is the web app.
    const webApp = staticFiles(config);
    app.use('*', async (c, next) => (isApiPath(c.req.path) ? next() : webApp(c, next)));

    return {
      app,
      ctx,
      async close() {
        if (closed) return;
        closed = true;
        // Module hooks were added last and run first; the database closes at the very end.
        for (const hook of closeHooks.reverse()) {
          try {
            await hook();
          } catch (err) {
            log.warn('A shutdown hook failed', { error: err });
          }
        }
      },
    };
  } catch (err) {
    for (const hook of closeHooks.reverse()) {
      try {
        void hook();
      } catch {
        // already failing: report the original error below
      }
    }
    if (closeHooks.length === 0) db.close();
    throw err;
  }
}

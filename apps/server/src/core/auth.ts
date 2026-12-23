import {
  type AuthResult,
  type RegisterInput,
  type Role,
  type Tier,
  LoginSchema,
  RegisterSchema,
  planFor,
  roleAtLeast,
  tierAtLeast,
} from '@guild/shared';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { EventBus } from './bus.ts';
import type { Config, RegistrationMode } from './config.ts';
import { REGISTRATION_MODES } from './config.ts';
import type { Db } from './db.ts';
import { AppError } from './errors.ts';
import { type App, type AppContext, type AppMiddleware, type RequestSession, ok, parseBody } from './http.ts';
import { isoFromNow, newId, nowIso, randomToken, sha256Hex } from './ids.ts';
import type { Logger } from './logger.ts';
import { hashPassword, needsRehash, verifyPassword } from './passwords.ts';
import { type RateLimits, rateLimited } from './rate-limit.ts';
import type { SettingsStore } from './settings.ts';
import type { CreateUserInput, User, Users } from './users.ts';

export const SESSION_COOKIE = 'guild_session';
/** The header the web client sends on every request; required for cookie-authenticated mutations. */
export const CLIENT_HEADER = 'X-Guild-Client';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** A session's expiry is pushed out again once it has been used a day after the last extension. */
const SESSION_REFRESH_AFTER_MS = 24 * 60 * 60 * 1000;
const SESSION_SWEEP_MS = 60 * 60 * 1000;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

/** The signed-in member of this request. Throws `unauthorized` when there is none. */
export function authUser(c: AppContext): User {
  const user = c.get('user');
  if (!user) throw AppError.unauthorized();
  return user;
}

/** The signed-in member, or null for a visitor. */
export function maybeUser(c: AppContext): User | null {
  return c.get('user') ?? null;
}

/** Rejects the request with `unauthorized` unless a member is signed in. */
export const requireAuth: AppMiddleware = async (c, next) => {
  authUser(c);
  await next();
};

/**
 * Marks a route as open to visitors and members alike. The session is already resolved for every /api
 * request, so this only documents intent: read the member with `maybeUser(c)`.
 */
export const optionalAuth: AppMiddleware = async (_c, next) => {
  await next();
};

/** Requires a signed-in member whose role is at least `role` (member < moderator < admin). */
export function requireRole(role: Role): AppMiddleware {
  return async (c, next) => {
    const user = authUser(c);
    if (!roleAtLeast(user.role, role)) throw AppError.forbidden(`This needs the ${role} role`);
    await next();
  };
}

/** Requires a signed-in member whose plan is at least `tier`; otherwise `upgrade_required` with `{ requiredTier }`. */
export function requireTier(tier: Tier): AppMiddleware {
  return async (c, next) => {
    const user = authUser(c);
    if (!tierAtLeast(user.tier, tier)) throw AppError.upgradeRequired(tier, `Upgrade to ${planFor(tier).name} to unlock this`);
    await next();
  };
}

// ---------------------------------------------------------------------------
// Registration policy
// ---------------------------------------------------------------------------

export interface RegistrationAttempt {
  input: RegisterInput;
  mode: RegistrationMode;
  /** true while the platform has no members yet; the first member is always let in and becomes the admin */
  isFirstUser: boolean;
  clientIp: string;
}

export interface RegistrationGuardResult {
  /** set to true when this guard validated `input.inviteCode`; required by someone when the mode is "invite" */
  inviteAccepted?: boolean;
  /** runs right after the member is created — e.g. to mark the invite as used */
  onRegistered?: (user: User) => void;
}

/**
 * A check that runs before a member is created. Throw an AppError to reject the registration;
 * return nothing (or a result) to let it through.
 */
export type RegistrationGuard = (attempt: RegistrationAttempt) => void | RegistrationGuardResult | Promise<void | RegistrationGuardResult>;

export interface Registration {
  /** push your guard here from `register(app, ctx)` */
  guards: RegistrationGuard[];
  /** the mode in force: the admin's choice if one was saved, otherwise the REGISTRATION setting */
  mode(): RegistrationMode;
  /** saves the admin's choice; pass null to go back to the configured default */
  setMode(mode: RegistrationMode | null): void;
}

const REGISTRATION_SETTING = 'core.registration';

export function createRegistration(config: Config, settings: SettingsStore): Registration {
  return {
    guards: [],
    mode() {
      const saved = settings.get<string>(REGISTRATION_SETTING);
      return (REGISTRATION_MODES as readonly string[]).includes(saved ?? '') ? (saved as RegistrationMode) : config.registration;
    },
    setMode(mode) {
      if (mode === null) settings.delete(REGISTRATION_SETTING);
      else settings.set(REGISTRATION_SETTING, mode);
    },
  };
}

// ---------------------------------------------------------------------------
// Auth service
// ---------------------------------------------------------------------------

export interface NewUserInput extends Omit<CreateUserInput, 'passwordHash'> {
  password: string;
}

export interface SessionMeta {
  userAgent?: string;
  ip?: string;
}

export interface Auth {
  /**
   * Creates a member the same way registration does (password hashing, first member / ADMIN_EMAIL becomes
   * admin, starting credits) and emits `user.registered`. Used by the register route, the seed and tests.
   */
  createUser(input: NewUserInput): Promise<User>;
  /** Opens a session and returns the token to hand to the client (it is stored only as a hash). */
  createSession(userId: string, meta?: SessionMeta): { token: string; session: RequestSession };
  /**
   * The member and session behind a token, or null when it is unknown, expired or the member is suspended.
   * `refreshed` is true when this call pushed the session's expiry out again (rolling expiry).
   */
  resolveToken(token: string, via: RequestSession['via']): { user: User; session: RequestSession; refreshed: boolean } | null;
  revokeSession(sessionId: string): void;
  /** Signs a member out everywhere (optionally keeping one session). Returns how many sessions ended. */
  revokeSessions(userId: string, exceptSessionId?: string): number;
  verifyPassword(userId: string, password: string): Promise<boolean>;
  /** Replaces the password and ends every other session of the member. */
  setPassword(userId: string, password: string, keepSessionId?: string): Promise<void>;
}

export interface AuthDeps {
  config: Config;
  db: Db;
  log: Logger;
  bus: EventBus;
  users: Users;
  registration: Registration;
  rateLimits: RateLimits;
}

interface SessionRow {
  id: string;
  user_id: string;
  expires_at: string;
  refreshed_at: string;
}

export interface AuthHandle {
  auth: Auth;
  /** Resolves the session for every /api request and enforces the CSRF rules. */
  middleware: AppMiddleware;
  routes(app: App): void;
  stop(): void;
}

export function createAuth(deps: AuthDeps): AuthHandle {
  const { config, db, log, bus, users, registration, rateLimits } = deps;

  const allowedOrigins = new Set(config.corsOrigins);

  const sweepSessions = (): void => {
    try {
      db.run('DELETE FROM sessions WHERE expires_at < ?', nowIso());
    } catch (err) {
      log.warn('Removing expired sessions failed', { error: err });
    }
  };
  sweepSessions();
  const sweeper = setInterval(sweepSessions, SESSION_SWEEP_MS);
  sweeper.unref();

  // A real hash to compare against when the email is unknown, so both cases take the same time.
  let decoyHash: Promise<string> | null = null;
  const decoy = (): Promise<string> => (decoyHash ??= hashPassword(randomToken(), config.scryptCost));

  const auth: Auth = {
    async createUser(input) {
      const { password, ...rest } = input;
      const email = rest.email.trim().toLowerCase();
      if (users.getByEmail(email)) throw AppError.conflict('An account with this email already exists', { field: 'email' });
      const passwordHash = await hashPassword(password, config.scryptCost);
      // Everything from here to the insert is synchronous, so two simultaneous sign-ups cannot both be "first".
      const isAdmin = users.count() === 0 || (config.adminEmail !== null && email === config.adminEmail);
      const role: Role = rest.role ?? (isAdmin ? 'admin' : 'member');
      // The owner of the platform gets the top plan: they should never be locked out of their own library.
      const tier: Tier = rest.tier ?? (isAdmin ? 'elite' : 'free');
      const user = users.create({
        ...rest,
        email,
        passwordHash,
        role,
        tier,
        aiCredits: rest.aiCredits ?? planFor(tier).monthlyAiCredits,
      });
      log.info('member registered', { userId: user.id, role: user.role });
      bus.emit('user.registered', { userId: user.id });
      if (user.onboarded) bus.emit('user.onboarded', { userId: user.id });
      return users.getById(user.id) ?? user;
    },
    createSession(userId, meta = {}) {
      const token = randomToken(32);
      const id = newId();
      const now = nowIso();
      const expiresAt = isoFromNow(SESSION_TTL_MS);
      db.run(
        `INSERT INTO sessions (id, token_hash, user_id, user_agent, ip, created_at, refreshed_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        sha256Hex(token),
        userId,
        (meta.userAgent ?? '').slice(0, 255),
        (meta.ip ?? '').slice(0, 64),
        now,
        now,
        expiresAt,
      );
      return { token, session: { id, userId, via: 'bearer', expiresAt } };
    },
    resolveToken(token, via) {
      if (token.length < 20 || token.length > 200) return null;
      const row = db.get<SessionRow>('SELECT id, user_id, expires_at, refreshed_at FROM sessions WHERE token_hash = ?', sha256Hex(token));
      if (!row) return null;
      const now = Date.now();
      if (Date.parse(row.expires_at) <= now) {
        db.run('DELETE FROM sessions WHERE id = ?', row.id);
        return null;
      }
      const user = users.getById(row.user_id);
      if (!user || user.status !== 'active') return null;
      let expiresAt = row.expires_at;
      const refreshed = now - Date.parse(row.refreshed_at) > SESSION_REFRESH_AFTER_MS;
      if (refreshed) {
        expiresAt = isoFromNow(SESSION_TTL_MS);
        db.run('UPDATE sessions SET expires_at = ?, refreshed_at = ? WHERE id = ?', expiresAt, nowIso(), row.id);
      }
      return { user, session: { id: row.id, userId: user.id, via, expiresAt }, refreshed };
    },
    revokeSession(sessionId) {
      db.run('DELETE FROM sessions WHERE id = ?', sessionId);
    },
    revokeSessions(userId, exceptSessionId) {
      return db.run('DELETE FROM sessions WHERE user_id = ? AND id <> ?', userId, exceptSessionId ?? '').changes;
    },
    async verifyPassword(userId, password) {
      const row = db.get<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', userId);
      return row ? verifyPassword(password, row.password_hash) : false;
    },
    async setPassword(userId, password, keepSessionId) {
      const passwordHash = await hashPassword(password, config.scryptCost);
      const changed = db.run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', passwordHash, nowIso(), userId).changes;
      if (changed === 0) throw AppError.notFound('Member not found');
      auth.revokeSessions(userId, keepSessionId);
    },
  };

  const setSessionCookie = (c: AppContext, token: string): void => {
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: config.cookieSecure,
      path: '/',
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
    });
  };
  const clearSessionCookie = (c: AppContext): void => {
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: config.cookieSecure, httpOnly: true, sameSite: 'Lax' });
  };

  const clientIp = (c: AppContext): string => {
    if (config.trustProxy > 0) {
      const forwarded = (c.req.header('x-forwarded-for') ?? '')
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean);
      // Each trusted proxy appends the address it saw; the entry our outermost proxy added is the client.
      const candidate = forwarded[forwarded.length - config.trustProxy];
      if (candidate) return candidate;
    }
    return c.env?.incoming?.socket?.remoteAddress ?? 'local';
  };

  const bearerToken = (c: AppContext): string | null => {
    const header = c.req.header('authorization');
    if (!header) return null;
    const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
    return match?.[1] ?? null;
  };

  const sameHost = (c: AppContext, origin: string): boolean => {
    try {
      return new URL(origin).host === c.req.header('host');
    } catch {
      return false;
    }
  };

  const middleware: AppMiddleware = async (c, next) => {
    c.set('clientIp', clientIp(c));
    c.set('user', null);
    c.set('session', null);

    const bearer = bearerToken(c);
    const cookie = bearer ? undefined : getCookie(c, SESSION_COOKIE);
    const resolved = bearer ? auth.resolveToken(bearer, 'bearer') : cookie ? auth.resolveToken(cookie, 'cookie') : null;
    if (resolved) {
      c.set('user', resolved.user);
      c.set('session', resolved.session);
      const lastSeen = resolved.user.lastSeenAt;
      if (!lastSeen || Date.now() - Date.parse(lastSeen) > 5 * 60_000) users.touch(resolved.user.id);
    }

    if (!SAFE_METHODS.has(c.req.method) && resolved?.session.via !== 'bearer') {
      // Browsers attach cookies on their own, so a cookie alone never proves the member meant to do this.
      const origin = c.req.header('origin');
      if (origin && !allowedOrigins.has(origin) && !sameHost(c, origin)) {
        throw AppError.forbidden('This request came from a site that is not allowed to act for you');
      }
      if (resolved && !c.req.header(CLIENT_HEADER)) {
        throw AppError.forbidden(`Requests that change data must send the ${CLIENT_HEADER} header`);
      }
    }

    await next();

    // Rolling expiry: when the session was extended, renew the browser's cookie with it —
    // unless this very request signed out or started a different session.
    if (cookie && resolved?.refreshed && c.get('session')?.id === resolved.session.id) setSessionCookie(c, cookie);
  };

  const registerByIp = rateLimits.limiter({ name: 'auth.register', limit: 10, windowMs: 60 * 60_000 });
  const loginByIp = rateLimits.limiter({ name: 'auth.login.ip', limit: 30, windowMs: 15 * 60_000 });
  const loginByEmail = rateLimits.limiter({ name: 'auth.login.email', limit: 10, windowMs: 15 * 60_000 });

  const startSession = (c: AppContext, user: User): AuthResult => {
    const { token, session } = auth.createSession(user.id, { userAgent: c.req.header('user-agent'), ip: c.get('clientIp') });
    setSessionCookie(c, token);
    c.set('user', user);
    c.set('session', { ...session, via: 'cookie' });
    return { user: users.toMe(user), token };
  };

  const routes = (app: App): void => {
    app.post('/api/auth/register', async (c) => {
      const limit = registerByIp.take(c.get('clientIp'));
      if (!limit.allowed) throw rateLimited(limit, 'Too many sign-ups from this network. Please try again later.');

      const input = await parseBody(c, RegisterSchema);
      const mode = registration.mode();
      const isFirstUser = users.count() === 0;
      if (mode === 'closed' && !isFirstUser) throw AppError.forbidden('Registration is closed right now');

      const attempt: RegistrationAttempt = { input, mode, isFirstUser, clientIp: c.get('clientIp') };
      const results: RegistrationGuardResult[] = [];
      for (const guard of registration.guards) {
        const result = await guard(attempt);
        if (result) results.push(result);
      }
      if (mode === 'invite' && !isFirstUser && !results.some((result) => result.inviteAccepted === true)) {
        throw AppError.forbidden('A valid invite code is needed to join');
      }

      const user = await auth.createUser({ email: input.email, password: input.password, name: input.name, handle: input.handle });
      for (const result of results) {
        try {
          result.onRegistered?.(user);
        } catch (err) {
          log.error('A registration follow-up failed', { error: err, userId: user.id });
        }
      }
      return ok(c, startSession(c, user), 201);
    });

    app.post('/api/auth/login', async (c) => {
      const byIp = loginByIp.take(c.get('clientIp'));
      if (!byIp.allowed) throw rateLimited(byIp, 'Too many sign-in attempts. Please wait a few minutes and try again.');

      const input = await parseBody(c, LoginSchema);
      const byEmail = loginByEmail.take(input.email);
      if (!byEmail.allowed) throw rateLimited(byEmail, 'Too many sign-in attempts for this account. Please wait a few minutes and try again.');

      const row = db.get<{ id: string; password_hash: string }>('SELECT id, password_hash FROM users WHERE email = ?', input.email);
      const matches = await verifyPassword(input.password, row?.password_hash ?? (await decoy()));
      if (!row || !matches) throw AppError.unauthorized('Incorrect email or password');

      const user = users.getById(row.id);
      if (!user) throw AppError.unauthorized('Incorrect email or password');
      if (user.status !== 'active') throw AppError.forbidden('This account has been suspended. Contact support if you think this is a mistake.');

      if (needsRehash(row.password_hash, config.scryptCost)) {
        db.run('UPDATE users SET password_hash = ? WHERE id = ?', await hashPassword(input.password, config.scryptCost), user.id);
      }
      loginByEmail.reset(input.email);
      return ok(c, startSession(c, user));
    });

    app.post('/api/auth/logout', (c) => {
      const session = c.get('session');
      if (session) auth.revokeSession(session.id);
      c.set('session', null);
      c.set('user', null);
      clearSessionCookie(c);
      return ok(c, {});
    });

    app.get('/api/auth/me', requireAuth, (c) => ok(c, users.toMe(authUser(c))));
  };

  return {
    auth,
    middleware,
    routes,
    stop() {
      clearInterval(sweeper);
    },
  };
}

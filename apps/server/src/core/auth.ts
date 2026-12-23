import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  type AuthResult,
  type PasswordResetStatus,
  type RegisterInput,
  type Role,
  type Tier,
  CloseAccountSchema,
  LoginSchema,
  PASSWORD_RESET_TTL_MS,
  RegisterSchema,
  ResetPasswordSchema,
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
  /**
   * true for the registration that founds the platform: it is let in whatever the mode and becomes the admin.
   * In development and in a single-user install that is the first account; on a hosted production server it is
   * the ADMIN_EMAIL account, or the one that presents the setup code, while there is no admin yet.
   */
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

/**
 * Who may become the first admin.
 *
 * In development, in tests and in a single-user install (the desktop app) the first account is the admin,
 * with no ceremony. A hosted production server is reachable by strangers before its owner has signed up, so
 * there the claim needs proof: the account registered with ADMIN_EMAIL when that is set, otherwise a one-time
 * setup code that the server prints to its log. Either way it only works while there is no admin.
 */
export interface Bootstrap {
  /** true while an admin account can still be claimed by registering */
  pending(): boolean;
  /** true while the first account must be created with the setup code */
  setupRequired(): boolean;
  /** The setup code to show the operator, or null when none is needed. It is created on first use and kept until an admin exists. */
  setupCode(): string | null;
  /** Whether an account registered with this email (and setup code) becomes an admin. */
  claimsAdmin(email: string, setupCode: string | undefined): boolean;
  /** Whether this registration founds the platform, and is therefore let in whatever the registration mode. */
  isFounder(email: string, setupCode: string | undefined): boolean;
  /** Called after an admin was created: the setup code is spent. */
  settle(): void;
}

const SETUP_CODE_SETTING = 'core.setupCode';
const SETUP_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Twelve characters without look-alikes, grouped for reading off a log line: "K7QF-2M9X-HTRC". */
function newSetupCode(): string {
  // 32 symbols divide 256 evenly, so every symbol is equally likely.
  const chars = [...randomBytes(12)].map((byte) => SETUP_CODE_ALPHABET[byte % SETUP_CODE_ALPHABET.length]);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8, 12)].map((group) => group.join('')).join('-');
}

const normalizeSetupCode = (code: string): string => code.replace(/[^a-z0-9]/gi, '').toUpperCase();

export function createBootstrap(config: Config, db: Db, settings: SettingsStore, users: Users): Bootstrap {
  const hosted = config.isProduction && !config.standalone;
  const hasAdmin = (): boolean => db.get("SELECT 1 AS found FROM users WHERE role = 'admin' AND status <> 'deleted' LIMIT 1") !== undefined;

  const bootstrap: Bootstrap = {
    pending: () => (hosted ? !hasAdmin() : users.count() === 0),
    setupRequired: () => hosted && config.adminEmail === null && !hasAdmin(),
    setupCode() {
      if (!bootstrap.setupRequired()) return null;
      const saved = settings.get<unknown>(SETUP_CODE_SETTING);
      if (typeof saved === 'string' && saved.length > 0) return saved;
      const code = newSetupCode();
      settings.set(SETUP_CODE_SETTING, code);
      return code;
    },
    isFounder: (email, setupCode) => (hosted ? bootstrap.claimsAdmin(email, setupCode) : users.count() === 0),
    claimsAdmin(email, setupCode) {
      if (!hosted) return users.count() === 0 || (config.adminEmail !== null && email === config.adminEmail);
      if (hasAdmin()) return false;
      if (config.adminEmail !== null) return email === config.adminEmail;
      const expected = bootstrap.setupCode();
      if (expected === null || setupCode === undefined) return false;
      const given = Buffer.from(normalizeSetupCode(setupCode));
      const wanted = Buffer.from(normalizeSetupCode(expected));
      return given.length === wanted.length && timingSafeEqual(given, wanted);
    },
    settle() {
      if (settings.has(SETUP_CODE_SETTING)) settings.delete(SETUP_CODE_SETTING);
    },
  };
  return bootstrap;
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
  /** the one-time setup code, when the caller is the registration form of a hosted install without an admin */
  setupCode?: string;
}

export interface SessionMeta {
  userAgent?: string;
  ip?: string;
}

export interface Auth {
  /**
   * Creates a member the same way registration does (password hashing, the founding account becomes the
   * admin — see `Bootstrap` —, starting credits) and emits `user.registered`. Used by the register route,
   * the seed and tests.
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
  /**
   * Issues a one-time token with which the member can choose a new password (valid for 24 hours). Any earlier
   * token of the member stops working. Only its hash is stored: hand the token on, it cannot be read again.
   */
  createPasswordReset(userId: string, createdBy?: string | null): { token: string; expiresAt: string };
  /** The member a reset token belongs to, or null when the token is unknown, used or expired. */
  passwordResetUser(token: string): User | null;
  /**
   * Spends a reset token: sets the new password and ends every session of the member. Throws `bad_request`
   * when the token is unknown, used or expired.
   */
  resetPassword(token: string, password: string): Promise<void>;
}

export interface AuthDeps {
  config: Config;
  db: Db;
  log: Logger;
  bus: EventBus;
  users: Users;
  registration: Registration;
  bootstrap: Bootstrap;
  rateLimits: RateLimits;
  /** called after one session ended (sign-out, expiry): its realtime streams must end with it */
  onSessionRevoked?: (sessionId: string) => void;
  /** called after a member's sessions ended, except `exceptSessionId` when given */
  onSessionsRevoked?: (userId: string, exceptSessionId?: string) => void;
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
  const { config, db, log, bus, users, registration, bootstrap, rateLimits } = deps;

  const allowedOrigins = new Set(config.corsOrigins);

  const sweepSessions = (): void => {
    try {
      const now = nowIso();
      const expired = db.all<{ id: string }>('DELETE FROM sessions WHERE expires_at < ? RETURNING id', now);
      for (const { id } of expired) deps.onSessionRevoked?.(id);
      db.run('DELETE FROM password_resets WHERE expires_at < ?', now);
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
      if (users.getByEmail(email)) throw AppError.fieldConflict('email', 'An account with this email already exists');
      const passwordHash = await hashPassword(password, config.scryptCost);
      const { setupCode, ...profile } = rest;
      // Everything from here to the insert is synchronous, so two simultaneous sign-ups cannot both be "first".
      const isAdmin = profile.role === undefined && bootstrap.claimsAdmin(email, setupCode);
      const role: Role = profile.role ?? (isAdmin ? 'admin' : 'member');
      // The owner of the platform gets the top plan: they should never be locked out of their own library.
      const tier: Tier = profile.tier ?? (isAdmin ? 'elite' : 'free');
      const user = users.create({
        ...profile,
        email,
        passwordHash,
        role,
        tier,
        aiCredits: profile.aiCredits ?? planFor(tier).monthlyAiCredits,
      });
      if (user.role === 'admin') bootstrap.settle();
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
        auth.revokeSession(row.id);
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
      // A stream is authorized once, when it opens: it has to end with the session that opened it.
      deps.onSessionRevoked?.(sessionId);
    },
    revokeSessions(userId, exceptSessionId) {
      const ended = db.run('DELETE FROM sessions WHERE user_id = ? AND id <> ?', userId, exceptSessionId ?? '').changes;
      deps.onSessionsRevoked?.(userId, exceptSessionId);
      return ended;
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
    createPasswordReset(userId, createdBy = null) {
      const user = users.getById(userId);
      if (!user || user.status === 'deleted') throw AppError.notFound('Member not found');
      const token = randomToken(32);
      const expiresAt = isoFromNow(PASSWORD_RESET_TTL_MS);
      db.transaction(() => {
        db.run('DELETE FROM password_resets WHERE user_id = ?', userId);
        db.run(
          'INSERT INTO password_resets (id, token_hash, user_id, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
          newId(),
          sha256Hex(token),
          userId,
          createdBy,
          nowIso(),
          expiresAt,
        );
      });
      return { token, expiresAt };
    },
    passwordResetUser(token) {
      if (token.length < 20 || token.length > 200) return null;
      const row = db.get<{ user_id: string; expires_at: string }>('SELECT user_id, expires_at FROM password_resets WHERE token_hash = ?', sha256Hex(token));
      if (!row || Date.parse(row.expires_at) <= Date.now()) return null;
      const user = users.getById(row.user_id);
      return user && user.status !== 'deleted' ? user : null;
    },
    async resetPassword(token, password) {
      const invalid = (): AppError =>
        AppError.badRequest('This reset link is not valid any more. Ask an admin of the community for a new one.', [
          { path: ['token'], message: 'This reset link is not valid any more', code: 'custom' },
        ]);
      const user = auth.passwordResetUser(token);
      if (!user) throw invalid();
      const passwordHash = await hashPassword(password, config.scryptCost);
      db.transaction(() => {
        // The token is spent by deleting it: of two simultaneous requests with one link, only one gets through.
        const spent = db.run('DELETE FROM password_resets WHERE token_hash = ? AND expires_at > ?', sha256Hex(token), nowIso()).changes;
        if (spent === 0) throw invalid();
        db.run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', passwordHash, nowIso(), user.id);
        db.run('DELETE FROM password_resets WHERE user_id = ?', user.id);
      });
      auth.revokeSessions(user.id);
      log.info('password reset with a link', { userId: user.id });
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

  let warnedAboutProxy = false;
  const clientIp = (c: AppContext): string => {
    if (config.trustProxy === 0 && !warnedAboutProxy && c.req.header('x-forwarded-for')) {
      // Said once: with a proxy in front and TRUST_PROXY=0, every member shares the proxy's address and
      // therefore one sign-in and sign-up rate limit.
      warnedAboutProxy = true;
      log.warn(
        'A request arrived through a proxy (it carries X-Forwarded-For) but TRUST_PROXY is 0, so every client is ' +
          'seen as the proxy and shares its rate limits. Set TRUST_PROXY to the number of proxies in front of the server.',
      );
    }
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
  // Both sign-in limits count failed attempts only. The per-account one is keyed by address and email together:
  // keyed by email alone, anyone who knows a member's email could keep that member locked out.
  const loginByAccount = rateLimits.limiter({ name: 'auth.login.account', limit: 10, windowMs: 15 * 60_000 });
  const resetByIp = rateLimits.limiter({ name: 'auth.reset', limit: 30, windowMs: 15 * 60_000 });
  const closeByMember = rateLimits.limiter({ name: 'auth.close', limit: 10, windowMs: 60 * 60_000 });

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
      const isFirstUser = bootstrap.isFounder(input.email, input.setupCode);
      if (bootstrap.setupRequired() && !isFirstUser) {
        // Nobody joins a hosted server before its owner has: the code in the server log proves who that is.
        const message = input.setupCode
          ? 'That setup code is not right. Copy it from the server log.'
          : 'This server has not been set up yet. Enter the setup code from the server log to create the admin account.';
        throw new AppError('forbidden', message, { field: 'setupCode', fields: { setupCode: message } });
      }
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

      const user = await auth.createUser({
        email: input.email,
        password: input.password,
        name: input.name,
        handle: input.handle,
        setupCode: input.setupCode,
      });
      for (const result of results) {
        try {
          result.onRegistered?.(user);
        } catch (err) {
          log.error('A registration follow-up failed', { error: err, userId: user.id });
        }
      }
      // A follow-up may have changed the member (an invite code that grants a plan): answer with the record as it is now.
      return ok(c, startSession(c, users.getById(user.id) ?? user), 201);
    });

    app.post('/api/auth/login', async (c) => {
      const ip = c.get('clientIp');
      const byIp = loginByIp.take(ip);
      if (!byIp.allowed) throw rateLimited(byIp, 'Too many sign-in attempts. Please wait a few minutes and try again.');

      const input = await parseBody(c, LoginSchema);
      const account = `${ip} ${input.email}`;
      const byAccount = loginByAccount.take(account);
      if (!byAccount.allowed) throw rateLimited(byAccount, 'Too many sign-in attempts for this account. Please wait a few minutes and try again.');

      const row = db.get<{ id: string; password_hash: string }>('SELECT id, password_hash FROM users WHERE email = ?', input.email);
      const matches = await verifyPassword(input.password, row?.password_hash ?? (await decoy()));
      if (!row || !matches) throw AppError.unauthorized('Incorrect email or password');

      const user = users.getById(row.id);
      if (!user) throw AppError.unauthorized('Incorrect email or password');
      // The password was right: this attempt is not charged to either limit, whatever the account's status.
      loginByAccount.reset(account);
      loginByIp.refund(ip);
      if (user.status !== 'active') throw AppError.forbidden('This account has been suspended. Contact support if you think this is a mistake.');

      if (needsRehash(row.password_hash, config.scryptCost)) {
        db.run('UPDATE users SET password_hash = ? WHERE id = ?', await hashPassword(input.password, config.scryptCost), user.id);
      }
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

    // Password recovery. The server sends no email: an admin issues the link (POST /api/users/:userId/password-reset)
    // and passes it on. These two endpoints are what the link's page calls.
    const takeReset = (c: AppContext): void => {
      const limit = resetByIp.take(c.get('clientIp'));
      if (!limit.allowed) throw rateLimited(limit, 'Too many attempts. Please wait a few minutes and try again.');
    };
    app.get('/api/auth/reset/:token', (c) => {
      takeReset(c);
      const body: PasswordResetStatus = { valid: auth.passwordResetUser(c.req.param('token')) !== null };
      return ok(c, body);
    });
    app.post('/api/auth/reset', async (c) => {
      takeReset(c);
      const input = await parseBody(c, ResetPasswordSchema);
      await auth.resetPassword(input.token, input.newPassword);
      return ok(c, {});
    });

    // Closing the account is the member's own decision, confirmed with the password. The row is anonymised
    // rather than removed, so conversations the member took part in keep an author ("Deleted member").
    app.delete('/api/me', requireAuth, async (c) => {
      const me = authUser(c);
      const limit = closeByMember.take(me.id);
      if (!limit.allowed) throw rateLimited(limit, 'Too many attempts. Please try again later.');
      const input = await parseBody(c, CloseAccountSchema);
      if (!(await auth.verifyPassword(me.id, input.password))) {
        throw AppError.badRequest('password: That is not your password', [{ path: ['password'], message: 'That is not your password', code: 'custom' }]);
      }
      if (me.role === 'admin') {
        const admins = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'active'")?.n ?? 0;
        if (admins <= 1) throw AppError.conflict('You are the only admin. Make another member an admin before you close this account.');
      }
      users.close(me.id);
      c.set('session', null);
      c.set('user', null);
      clearSessionCookie(c);
      return ok(c, {});
    });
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

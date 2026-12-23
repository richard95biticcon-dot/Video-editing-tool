import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import pkg from '../../package.json' with { type: 'json' };
import { LOG_LEVELS, type LogLevel } from './logger.ts';

export const VERSION: string = pkg.version;

export const RUNTIME_ENVS = ['development', 'test', 'production'] as const;
export type RuntimeEnv = (typeof RUNTIME_ENVS)[number];

export const REGISTRATION_MODES = ['open', 'invite', 'closed'] as const;
export type RegistrationMode = (typeof REGISTRATION_MODES)[number];

/**
 * Origins of the native shells, which always may call the API with credentials:
 * Capacitor on iOS (`capacitor://localhost`) and Android (`http://localhost`, or `https://localhost` with the
 * https scheme), and the desktop app's bundled UI (`app://guild`, the custom protocol the Electron shell registers).
 */
export const NATIVE_ORIGINS = ['capacitor://localhost', 'http://localhost', 'https://localhost', 'app://guild'] as const;

/** Origins of the Vite dev server, trusted outside production only. */
const DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'] as const;

export interface StripeConfig {
  secretKey: string | null;
  webhookSecret: string | null;
  publishableKey: string | null;
  /** Stripe price ids for the paid plans; null until configured */
  prices: {
    proMonthly: string | null;
    proYearly: string | null;
    eliteMonthly: string | null;
    eliteYearly: string | null;
  };
}

export interface Config {
  env: RuntimeEnv;
  isProduction: boolean;
  version: string;
  port: number;
  host: string;
  /** directory for the database, the generated secret and anything else the server persists */
  dataDir: string;
  /** SQLite file, or ":memory:" */
  databasePath: string;
  contentDir: string;
  /** reload the lesson library automatically when files under contentDir change */
  contentWatch: boolean;
  webDist: string;
  /** key material for session-independent secrets (API key encryption, signatures). Never log it. */
  appSecret: string;
  /** the URL members use to reach this server, without a trailing slash */
  publicUrl: string;
  /** false when PUBLIC_URL was not set and `publicUrl` is only the localhost default */
  publicUrlConfigured: boolean;
  /** every origin allowed to call the API with credentials (public URL, CORS_ORIGINS, native shells) */
  corsOrigins: string[];
  /** default registration mode; an admin can override it at runtime (see ctx.registration) */
  registration: RegistrationMode;
  /** the account that registers with this email becomes the admin while the platform has none */
  adminEmail: string | null;
  /** where members write for help (SUPPORT_EMAIL); null means the built-in default. An admin can override it in the app. */
  supportEmail: string | null;
  anthropicApiKey: string | null;
  stripe: StripeConfig;
  /**
   * Single-user / local install (the desktop app running its own server): the secret is generated and kept
   * in dataDir even in production, cookies are not marked Secure, and the server listens on loopback by default.
   */
  standalone: boolean;
  cookieSecure: boolean;
  /** number of reverse proxies in front of the server whose X-Forwarded-For entry can be trusted */
  trustProxy: number;
  /**
   * How long an idle keep-alive connection stays open, in milliseconds. It must be longer than the idle timeout
   * of the proxy in front (usually 60 s), or the proxy sends a request on a connection Node is closing.
   */
  keepAliveTimeoutMs: number;
  /** maximum request body size in bytes */
  bodyLimitBytes: number;
  /** set to false to disable every rate limit (tests) */
  rateLimits: boolean;
  /** scrypt work factor N (a power of two); lowered in tests to keep them fast */
  scryptCost: number;
  logLevel: LogLevel;
}

/** Everything that can be passed to `createApp(options)` instead of (and with priority over) environment variables. */
export interface ConfigOverrides {
  env?: RuntimeEnv;
  port?: number;
  host?: string;
  dataDir?: string;
  databasePath?: string;
  contentDir?: string;
  contentWatch?: boolean;
  webDist?: string;
  appSecret?: string;
  publicUrl?: string;
  corsOrigins?: string[];
  registration?: RegistrationMode;
  adminEmail?: string | null;
  supportEmail?: string | null;
  anthropicApiKey?: string | null;
  stripe?: Partial<Omit<StripeConfig, 'prices'>> & { prices?: Partial<StripeConfig['prices']> };
  standalone?: boolean;
  cookieSecure?: boolean;
  trustProxy?: number;
  keepAliveTimeoutMs?: number;
  bodyLimitBytes?: number;
  rateLimits?: boolean;
  scryptCost?: number;
  logLevel?: LogLevel;
}

export type Env = Record<string, string | undefined>;

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

const text = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

function oneOf<T extends string>(name: string, value: string | undefined, allowed: readonly T[]): T | undefined {
  const v = text(value)?.toLowerCase();
  if (v === undefined) return undefined;
  if ((allowed as readonly string[]).includes(v)) return v as T;
  throw new ConfigError(`${name} must be one of: ${allowed.join(', ')} (got "${v}")`);
}

function integer(name: string, value: string | undefined, min: number, max: number): number | undefined {
  const v = text(value);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new ConfigError(`${name} must be an integer from ${min} to ${max} (got "${v}")`);
  return n;
}

function bool(name: string, value: string | undefined): boolean | undefined {
  const v = text(value)?.toLowerCase();
  if (v === undefined) return undefined;
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  throw new ConfigError(`${name} must be true or false (got "${v}")`);
}

function originOf(name: string, value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ConfigError(`${name} must be a full URL such as https://guild.example.com (got "${value}")`);
  }
  // `URL.origin` is "null" for custom schemes (capacitor://, app://), so build it by hand.
  return `${url.protocol}//${url.host}`;
}

/**
 * The repository root when running from a checkout (source or bundle), otherwise the working directory.
 * Packaged builds (Electron) pass every path explicitly, so this is only a development default.
 */
export function findRepoRoot(from: string = import.meta.dirname): string {
  let dir = resolve(from);
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, 'package.json')) && existsSync(join(dir, 'apps', 'server')) && existsSync(join(dir, 'packages'))) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

const SECRET_FILE = 'app-secret';
const MIN_SECRET_LENGTH = 32;

/** Reads the secret persisted in dataDir, creating it on first use (owner-only permissions). */
function persistedSecret(dataDir: string): string {
  const file = join(dataDir, SECRET_FILE);
  if (existsSync(file)) {
    const existing = readFileSync(file, 'utf8').trim();
    if (existing.length >= MIN_SECRET_LENGTH) return existing;
  }
  mkdirSync(dataDir, { recursive: true });
  const secret = randomBytes(48).toString('base64url');
  writeFileSync(file, `${secret}\n`, { mode: 0o600 });
  try {
    chmodSync(file, 0o600);
  } catch {
    // Filesystems without POSIX permissions (some Windows setups) — the file still works.
  }
  return secret;
}

const isLoopbackHttp = (url: string): boolean => /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(url);

/**
 * Builds the configuration from explicit overrides first, then environment variables, then safe defaults.
 * Pass `env = {}` to ignore the process environment entirely (tests do).
 */
export function loadConfig(overrides: ConfigOverrides = {}, env: Env = process.env): Config {
  const defaultEnv: RuntimeEnv = typeof __GUILD_BUNDLED__ !== 'undefined' && __GUILD_BUNDLED__ ? 'production' : 'development';
  const runtimeEnv = overrides.env ?? oneOf('NODE_ENV', env.NODE_ENV, RUNTIME_ENVS) ?? defaultEnv;
  const isProduction = runtimeEnv === 'production';
  const standalone = overrides.standalone ?? bool('GUILD_STANDALONE', env.GUILD_STANDALONE) ?? false;

  const root = findRepoRoot();
  // Relative paths are anchored to the repository root (where .env lives), not to the working directory:
  // npm runs workspace scripts from apps/server, so "./data" would otherwise mean a different folder for
  // "npm run dev" than for "npm start". Outside a checkout the root is the working directory.
  const abs = (p: string): string => (isAbsolute(p) ? p : resolve(root, p));

  const port = overrides.port ?? integer('PORT', env.PORT, 0, 65535) ?? 8787;
  const host = overrides.host ?? text(env.HOST) ?? (standalone ? '127.0.0.1' : '0.0.0.0');
  const dataDir = abs(overrides.dataDir ?? text(env.DATA_DIR) ?? join(root, 'data'));
  const rawDatabasePath = overrides.databasePath ?? text(env.DATABASE_PATH) ?? join(dataDir, 'guild.sqlite');
  const databasePath = rawDatabasePath === ':memory:' ? rawDatabasePath : abs(rawDatabasePath);
  const contentDir = abs(overrides.contentDir ?? text(env.CONTENT_DIR) ?? join(root, 'content'));
  const webDist = abs(overrides.webDist ?? text(env.WEB_DIST) ?? join(root, 'apps', 'web', 'dist'));

  const explicitPublicUrl = text(overrides.publicUrl) ?? text(env.PUBLIC_URL);
  const publicUrl = explicitPublicUrl ? originOf('PUBLIC_URL', explicitPublicUrl) : `http://localhost:${port || 8787}`;

  let appSecret = text(overrides.appSecret) ?? text(env.APP_SECRET);
  if (appSecret !== undefined && appSecret.length < MIN_SECRET_LENGTH) {
    throw new ConfigError(`APP_SECRET must be at least ${MIN_SECRET_LENGTH} characters long. Generate one with: openssl rand -base64 48`);
  }
  if (appSecret === undefined) {
    if (isProduction && !standalone) {
      throw new ConfigError(
        'APP_SECRET is required in production. Generate one with "openssl rand -base64 48", set it in the environment ' +
          '(or .env) and keep it stable: it encrypts stored API keys.',
      );
    }
    appSecret = persistedSecret(dataDir);
  }

  const extraOrigins = (overrides.corsOrigins ?? (text(env.CORS_ORIGINS)?.split(',') ?? []))
    .map((o) => o.trim())
    .filter(Boolean)
    .map((o) => originOf('CORS_ORIGINS', o));
  const corsOrigins = [...new Set([publicUrl, ...extraOrigins, ...NATIVE_ORIGINS, ...(isProduction ? [] : DEV_ORIGINS)])];

  const adminEmail = overrides.adminEmail !== undefined ? overrides.adminEmail : (text(env.ADMIN_EMAIL) ?? null);
  const supportEmail = (overrides.supportEmail !== undefined ? overrides.supportEmail : (text(env.SUPPORT_EMAIL) ?? null))?.trim().toLowerCase() || null;
  if (supportEmail !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) {
    throw new ConfigError(`SUPPORT_EMAIL must be an email address (got "${supportEmail}")`);
  }
  const anthropicApiKey =
    overrides.anthropicApiKey !== undefined ? overrides.anthropicApiKey : (text(env.ANTHROPIC_API_KEY) ?? null);

  const cookieSecure =
    overrides.cookieSecure ??
    bool('COOKIE_SECURE', env.COOKIE_SECURE) ??
    (isProduction && !standalone && !(explicitPublicUrl !== undefined && isLoopbackHttp(publicUrl)));

  const scryptCost = overrides.scryptCost ?? integer('SCRYPT_COST', env.SCRYPT_COST, 1024, 1 << 20) ?? 1 << 15;
  if ((scryptCost & (scryptCost - 1)) !== 0) throw new ConfigError('SCRYPT_COST must be a power of two');

  return {
    env: runtimeEnv,
    isProduction,
    version: VERSION,
    port,
    host,
    dataDir,
    databasePath,
    contentDir,
    contentWatch: overrides.contentWatch ?? bool('CONTENT_WATCH', env.CONTENT_WATCH) ?? false,
    webDist,
    appSecret,
    publicUrl,
    publicUrlConfigured: explicitPublicUrl !== undefined,
    corsOrigins,
    registration: overrides.registration ?? oneOf('REGISTRATION', env.REGISTRATION, REGISTRATION_MODES) ?? 'open',
    adminEmail: adminEmail ? adminEmail.trim().toLowerCase() : null,
    supportEmail,
    anthropicApiKey: anthropicApiKey || null,
    stripe: {
      secretKey: overrides.stripe?.secretKey ?? text(env.STRIPE_SECRET_KEY) ?? null,
      webhookSecret: overrides.stripe?.webhookSecret ?? text(env.STRIPE_WEBHOOK_SECRET) ?? null,
      publishableKey: overrides.stripe?.publishableKey ?? text(env.STRIPE_PUBLISHABLE_KEY) ?? null,
      prices: {
        proMonthly: overrides.stripe?.prices?.proMonthly ?? text(env.STRIPE_PRICE_PRO_MONTHLY) ?? null,
        proYearly: overrides.stripe?.prices?.proYearly ?? text(env.STRIPE_PRICE_PRO_YEARLY) ?? null,
        eliteMonthly: overrides.stripe?.prices?.eliteMonthly ?? text(env.STRIPE_PRICE_ELITE_MONTHLY) ?? null,
        eliteYearly: overrides.stripe?.prices?.eliteYearly ?? text(env.STRIPE_PRICE_ELITE_YEARLY) ?? null,
      },
    },
    standalone,
    cookieSecure,
    trustProxy: overrides.trustProxy ?? integer('TRUST_PROXY', env.TRUST_PROXY, 0, 10) ?? 0,
    keepAliveTimeoutMs: overrides.keepAliveTimeoutMs ?? integer('KEEP_ALIVE_TIMEOUT_MS', env.KEEP_ALIVE_TIMEOUT_MS, 1000, 600_000) ?? 75_000,
    bodyLimitBytes: overrides.bodyLimitBytes ?? integer('BODY_LIMIT_BYTES', env.BODY_LIMIT_BYTES, 1024, 100 * 1024 * 1024) ?? 1024 * 1024,
    rateLimits: overrides.rateLimits ?? bool('RATE_LIMITS', env.RATE_LIMITS) ?? true,
    scryptCost,
    logLevel: overrides.logLevel ?? oneOf('LOG_LEVEL', env.LOG_LEVEL, LOG_LEVELS) ?? (runtimeEnv === 'test' ? 'silent' : 'info'),
  };
}

/** True when the web build exists; checked per request so a build made later is picked up without a restart. */
export function webBuildExists(config: Pick<Config, 'webDist'>): boolean {
  try {
    return statSync(join(config.webDist, 'index.html')).isFile();
  } catch {
    return false;
  }
}

/**
 * Loads `.env` from the repository root (or the working directory) into process.env.
 * Variables that are already set win, so real environment variables always override the file.
 */
export function loadDotEnv(): string | null {
  for (const file of new Set([join(findRepoRoot(), '.env'), resolve(process.cwd(), '.env')])) {
    if (!existsSync(file)) continue;
    process.loadEnvFile(file);
    return file;
  }
  return null;
}

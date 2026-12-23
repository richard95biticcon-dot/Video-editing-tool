/**
 * Test support for the server and every module:
 *
 *   const t = createTestApp();
 *   const ada = await t.signUp({ tier: 'pro' });
 *   const res = await ada.get<Me>('/api/auth/me');
 *   expect(res.status).toBe(200);
 *   await t.close();
 *
 * Each test app has its own temporary database and reads the small fixture library in
 * `apps/server/test/fixtures/content` — never the real `content/` directory.
 */
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ApiFailure, ApiResponse, Me, Role, Tier } from '@guild/shared';
import { type CreateAppOptions, type GuildApp, createApp } from './app.ts';
import { CLIENT_HEADER, SESSION_COOKIE } from './core/auth.ts';
import type { UserPatch } from './core/users.ts';

/** The fixture library used by tests. */
export const FIXTURE_CONTENT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'test', 'fixtures', 'content');

/** What the fixture library contains, so tests do not have to hard-code ids. */
export const FIXTURE = {
  categories: ['offers-monetization', 'acquisition'],
  tracks: ['offers', 'email-marketing'],
  /** every valid lesson, in library order */
  lessons: [
    'offers/offer-statement-basics',
    'offers/find-the-weakest-lever',
    'offers/proof-before-promise',
    'offers/guarantee-you-can-afford',
    'email-marketing/welcome-email-first-win',
    'email-marketing/newsletter-one-idea-rule',
  ],
  /** a module 1 lesson: open to every tier */
  freeLesson: 'offers/offer-statement-basics',
  /** a module 2 lesson: needs the pro tier */
  proLesson: 'offers/guarantee-you-can-afford',
  /** planned in the curriculum but not written */
  plannedOnlyLesson: 'offers/offer-foundations-part-4',
  /** index of the correct option of quiz questions 1-3, the same in every fixture lesson */
  quizAnswers: [1, 0, 3],
  /** a file that fails validation on purpose; it shows up in `ctx.content.problems` and is never served */
  invalidFile: 'lessons/offers/draft-without-sections.md',
} as const;

export const TEST_PASSWORD = 'correct-horse-battery';

/** A parsed API response. `data` throws a readable error when the call failed, which keeps tests short. */
export interface TestResponse<T> {
  status: number;
  headers: Headers;
  /** the parsed envelope, or null when the response was not JSON */
  body: ApiResponse<T> | null;
  /** the raw response text */
  text: string;
  ok: boolean;
  /** the payload of a successful response; throws if the request failed */
  readonly data: T;
  /** the error of a failed response, or null */
  error: ApiFailure['error'] | null;
}

export interface TestRequestInit {
  /** sent as JSON */
  body?: unknown;
  headers?: Record<string, string>;
  query?: Record<string, string | number | boolean | undefined>;
}

/** Makes requests as one identity (a signed-in member, or a visitor). */
export interface TestClient {
  request<T = unknown>(method: string, path: string, init?: TestRequestInit): Promise<TestResponse<T>>;
  get<T = unknown>(path: string, init?: TestRequestInit): Promise<TestResponse<T>>;
  post<T = unknown>(path: string, body?: unknown, init?: TestRequestInit): Promise<TestResponse<T>>;
  put<T = unknown>(path: string, body?: unknown, init?: TestRequestInit): Promise<TestResponse<T>>;
  patch<T = unknown>(path: string, body?: unknown, init?: TestRequestInit): Promise<TestResponse<T>>;
  delete<T = unknown>(path: string, init?: TestRequestInit): Promise<TestResponse<T>>;
  /** The raw fetch Response, for streams and static files. */
  raw(method: string, path: string, init?: TestRequestInit): Promise<Response>;
}

export interface SignUpOptions {
  email?: string;
  password?: string;
  name?: string;
  handle?: string;
  /** defaults to "member" — even for the first member, unlike real registration */
  role?: Role;
  /** defaults to "free" */
  tier?: Tier;
  aiCredits?: number;
  /** defaults to true, so tests start with a fully set-up member */
  onboarded?: boolean;
}

/** A member created for a test, with a client that is signed in as them (bearer token). */
export interface TestMember extends TestClient {
  id: string;
  email: string;
  handle: string;
  password: string;
  /** the session token (send as `Authorization: Bearer`) */
  token: string;
  /** the member as returned by the API at sign-up time */
  me: Me;
  /** a second client for the same member that authenticates like the browser does: cookie + X-Guild-Client */
  browser: TestClient;
  /** reloads the member from the database */
  fresh(): Me;
  /** changes the member directly in the database (tier, role, status, xp...) */
  update(patch: UserPatch & { tier?: Tier; aiCredits?: number }): Me;
}

export interface TestApp extends GuildApp {
  /** requests without any credentials */
  anon: TestClient;
  /** Creates a member directly (no HTTP, no rate limits) and returns a signed-in client. */
  signUp(options?: SignUpOptions): Promise<TestMember>;
  /** A client with arbitrary default headers (for example a browser-style cookie client). */
  client(headers?: Record<string, string>): TestClient;
  /** Waits for asynchronous event handlers to finish. */
  settled(): Promise<void>;
  /** the temporary directory holding this app's database (deleted by `close()`) */
  dataDir: string;
}

export interface TestAppOptions extends CreateAppOptions {
  /** copy the fixture library to a temporary directory so the test can add, change or delete files */
  writableContent?: boolean;
}

function buildClient(guild: GuildApp, defaults: Record<string, string>): TestClient {
  const raw = (method: string, path: string, init: TestRequestInit = {}): Promise<Response> => {
    const headers: Record<string, string> = { ...defaults, ...init.headers };
    let url = path;
    if (init.query) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(init.query)) if (value !== undefined) params.set(key, String(value));
      const qs = params.toString();
      if (qs) url += (url.includes('?') ? '&' : '?') + qs;
    }
    let body: string | undefined;
    if (init.body !== undefined) {
      body = typeof init.body === 'string' ? init.body : JSON.stringify(init.body);
      if (!Object.keys(headers).some((name) => name.toLowerCase() === 'content-type')) headers['Content-Type'] = 'application/json';
    }
    return Promise.resolve(guild.app.request(url, { method, headers, body }));
  };

  const request = async <T>(method: string, path: string, init?: TestRequestInit): Promise<TestResponse<T>> => {
    const res = await raw(method, path, init);
    const text = await res.text();
    let body: ApiResponse<T> | null = null;
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed !== null && typeof parsed === 'object' && 'ok' in parsed) body = parsed as ApiResponse<T>;
    } catch {
      body = null;
    }
    return {
      status: res.status,
      headers: res.headers,
      body,
      text,
      ok: body?.ok === true,
      get data(): T {
        if (body?.ok === true) return body.data;
        throw new Error(`${method} ${path} failed with ${res.status}: ${body ? JSON.stringify(body.error) : text.slice(0, 300)}`);
      },
      error: body && !body.ok ? body.error : null,
    };
  };

  return {
    raw,
    request,
    get: (path, init) => request('GET', path, init),
    post: (path, body, init) => request('POST', path, { ...init, body }),
    put: (path, body, init) => request('PUT', path, { ...init, body }),
    patch: (path, body, init) => request('PATCH', path, { ...init, body }),
    delete: (path, init) => request('DELETE', path, init),
  };
}

/**
 * A complete app for one test file or one test: real routes, real modules, a temporary database and the
 * fixture library. Always `await t.close()` when done (it also deletes the temporary files).
 */
export function createTestApp(options: TestAppOptions = {}): TestApp {
  const { writableContent, ...appOptions } = options;
  // Pass `dataDir` to reopen another test app's database (restart tests); that app's owner deletes it.
  const ownsDataDir = appOptions.dataDir === undefined;
  const dataDir = appOptions.dataDir ?? mkdtempSync(join(tmpdir(), 'guild-test-'));
  let contentDir = appOptions.contentDir ?? FIXTURE_CONTENT_DIR;
  if (writableContent) {
    contentDir = join(dataDir, 'content');
    cpSync(FIXTURE_CONTENT_DIR, contentDir, { recursive: true });
  }

  let guild: GuildApp;
  try {
    guild = createApp({
      env: 'test',
      processEnv: {},
      dataDir,
      webDist: join(dataDir, 'web-dist'),
      appSecret: 'test-secret-test-secret-test-secret-test-secret',
      publicUrl: 'http://localhost',
      logLevel: 'silent',
      rateLimits: false,
      scryptCost: 1024,
      ...appOptions,
      contentDir,
    });
  } catch (err) {
    if (ownsDataDir) rmSync(dataDir, { recursive: true, force: true });
    throw err;
  }

  let counter = 0;
  const { ctx } = guild;

  const signUp = async (opts: SignUpOptions = {}): Promise<TestMember> => {
    counter += 1;
    const password = opts.password ?? TEST_PASSWORD;
    const user = await ctx.auth.createUser({
      email: opts.email ?? `member${counter}@example.com`,
      password,
      name: opts.name ?? `Member ${counter}`,
      handle: opts.handle,
      role: opts.role ?? 'member',
      tier: opts.tier ?? 'free',
      aiCredits: opts.aiCredits,
      onboarded: opts.onboarded ?? true,
    });
    const { token } = ctx.auth.createSession(user.id, { userAgent: 'vitest' });
    const fresh = (): Me => {
      const current = ctx.users.getById(user.id);
      if (!current) throw new Error(`Test member ${user.id} no longer exists`);
      return ctx.users.toMe(current);
    };
    return {
      ...buildClient(guild, { Authorization: `Bearer ${token}` }),
      browser: buildClient(guild, { Cookie: `${SESSION_COOKIE}=${token}`, [CLIENT_HEADER]: 'web' }),
      id: user.id,
      email: user.email,
      handle: user.handle,
      password,
      token,
      me: ctx.users.toMe(user),
      fresh,
      update(patch) {
        const { tier, aiCredits, ...rest } = patch;
        ctx.users.update(user.id, rest);
        if (tier !== undefined) ctx.users.setTier(user.id, tier, { source: 'test' });
        if (aiCredits !== undefined) ctx.users.setCredits(user.id, aiCredits);
        return fresh();
      },
    };
  };

  return {
    ...guild,
    dataDir,
    anon: buildClient(guild, {}),
    client: (headers = {}) => buildClient(guild, headers),
    signUp,
    settled: () => ctx.bus.settled(),
    async close() {
      await guild.close();
      if (ownsDataDir) rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

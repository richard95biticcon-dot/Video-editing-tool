/**
 * What every journey needs: members who exist (signed up through the API, so a test only clicks through the
 * part of the product it is about), pages opened as those members with the project's window size, and a
 * watch on everything those pages do, so a crash or a 5xx fails the test that caused it.
 */
import { randomBytes } from 'node:crypto';
import { type APIRequestContext, type BrowserContext, type BrowserContextOptions, type Page, expect, test as base } from '@playwright/test';

export const PASSWORD = 'correct-horse-battery-staple';

/** The first account of each server. Created through the interface by first-run.setup.ts. */
export const OWNER = { name: 'Olive Owner', email: 'olive@example.com', handle: 'olive_owner' } as const;

/** The fixture library (e2e/fixtures/content): 2 tracks, 6 published lessons, 1 file that fails validation. */
export const LIBRARY = {
  lessons: 6,
  tracks: 2,
  track: { id: 'offers', title: 'Irresistible Offers', path: '/learn/offers' },
  otherTrack: { id: 'email-marketing', title: 'Email Marketing', path: '/learn/email-marketing' },
  /** module 1: open to every plan */
  free: {
    id: 'offers/offer-statement-basics',
    path: '/learn/offers/offer-statement-basics',
    title: 'Write a One-Sentence Offer Statement Buyers Understand',
  },
  free2: {
    id: 'offers/find-the-weakest-lever',
    path: '/learn/offers/find-the-weakest-lever',
    title: 'Find the Weakest Lever in Your Offer Before You Change the Price',
  },
  /** module 2: needs Pro */
  pro: {
    id: 'offers/guarantee-you-can-afford',
    path: '/learn/offers/guarantee-you-can-afford',
    title: 'Design a Guarantee You Can Afford to Honor',
  },
  /** the right option of questions 1 to 3, the same in every fixture lesson */
  quizAnswers: [
    'Rewrite the vague part and leave the passing parts alone',
    'Before you change anything',
    'Colleagues already know the context and silently fill in what is missing',
  ],
  quizWrongAnswers: ['Rewrite the whole thing from a blank page', 'After you see which numbers improved', 'Outsiders are more critical by nature'],
  brokenFile: 'lessons/offers/draft-without-sections.md',
} as const;

export type Tier = 'free' | 'pro' | 'elite';

interface Envelope<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string; details?: unknown };
}

export interface ApiResult<T> {
  status: number;
  data: T | null;
  error: { code: string; message: string; details?: unknown } | null;
}

/** The server's JSON API as one member (or as a visitor), for arranging a scene and checking its outcome. */
export class Api {
  constructor(readonly request: APIRequestContext) {}

  /** The call without any expectation: for asserting on refusals. */
  async call<T = unknown>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
    const response = await this.request.fetch(path, { method, data: body === undefined ? undefined : (body as object) });
    const text = await response.text();
    let envelope: Envelope<T> | null = null;
    try {
      envelope = JSON.parse(text) as Envelope<T>;
    } catch {
      envelope = null;
    }
    return { status: response.status(), data: envelope?.data ?? null, error: envelope?.error ?? null };
  }

  private async expectOk<T>(method: string, path: string, body?: unknown): Promise<T> {
    const result = await this.call<T>(method, path, body);
    expect(result.error, `${method} ${path} answered ${result.status} ${result.error?.code ?? ''}: ${result.error?.message ?? ''}`).toBeNull();
    return result.data as T;
  }

  get<T = unknown>(path: string): Promise<T> {
    return this.expectOk<T>('GET', path);
  }
  post<T = unknown>(path: string, body?: unknown): Promise<T> {
    return this.expectOk<T>('POST', path, body ?? {});
  }
  put<T = unknown>(path: string, body?: unknown): Promise<T> {
    return this.expectOk<T>('PUT', path, body ?? {});
  }
  patch<T = unknown>(path: string, body?: unknown): Promise<T> {
    return this.expectOk<T>('PATCH', path, body ?? {});
  }
  delete<T = unknown>(path: string): Promise<T> {
    return this.expectOk<T>('DELETE', path);
  }
}

export interface MeSnapshot {
  id: string;
  handle: string;
  name: string;
  role: string;
  tier: Tier;
  xp: number;
  level: number;
  streak: number;
  onboarded: boolean;
  aiCredits: number;
  settings: Record<string, unknown>;
}

export interface Member {
  id: string;
  name: string;
  /** the first name, as the app greets them */
  firstName: string;
  email: string;
  handle: string;
  password: string;
  api: Api;
  /** A new tab in this member's browser. */
  page(): Promise<Page>;
  me(): Promise<MeSnapshot>;
}

export interface MemberOptions {
  /** a first name; a unique surname is added so two tests never share a handle */
  name?: string;
  tier?: Tier;
  /** false leaves the member in front of the welcome wizard */
  onboarded?: boolean;
}

export interface App {
  /** true in the phone project: bottom tab bar and the /me hub instead of the sidebar */
  phone: boolean;
  baseURL: string;
  /** A page nobody is signed in on. */
  visitor(): Promise<Page>;
  /** A new member, signed up and signed in. */
  member(options?: MemberOptions): Promise<Member>;
  /** The owner (admin) of this server. */
  owner(): Promise<Member>;
  /** A page in a browser that has signed in through the API with these credentials. */
  signIn(email: string, password?: string): Promise<{ page: Page; api: Api }>;
  /** A short random word, for titles a test must find again among other tests' data. */
  tag(): string;
  /** Messages the page logged as crashes or failed server calls so far. */
  problems(): string[];
  /** Responses that are allowed to be 5xx in this test (matched against "<status> <method> <path>"). */
  allowServerError(pattern: RegExp): void;
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

function randomWord(length = 6): string {
  const bytes = randomBytes(length);
  let word = '';
  for (let i = 0; i < length; i += 1) word += LETTERS[(bytes[i] ?? 0) % LETTERS.length];
  return word;
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export const test = base.extend<{ app: App }>({
  app: async (
    { browser, playwright, baseURL, viewport, isMobile, hasTouch, deviceScaleFactor, locale, timezoneId, colorScheme, serviceWorkers },
    use,
  ) => {
    if (!baseURL) throw new Error('The project has no baseURL');
    const contexts: BrowserContext[] = [];
    const requests: APIRequestContext[] = [];
    const problems: string[] = [];
    const allowed: RegExp[] = [];

    const contextOptions: BrowserContextOptions = {
      baseURL,
      viewport,
      isMobile,
      hasTouch,
      deviceScaleFactor,
      locale,
      timezoneId,
      colorScheme,
      serviceWorkers,
    };

    function watch(page: Page): void {
      page.on('pageerror', (error) => problems.push(`page error on ${page.url()}: ${String(error)}`));
      page.on('response', (response) => {
        if (response.status() < 500 || !response.url().includes('/api/')) return;
        const line = `${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`;
        if (!allowed.some((pattern) => pattern.test(line))) problems.push(line);
      });
    }

    async function newApi(): Promise<Api> {
      // The header is the one the web client sends; the server refuses cookie-authenticated writes without it.
      const request = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'X-Guild-Client': 'web' } });
      requests.push(request);
      return new Api(request);
    }

    async function browserFor(api: Api | null): Promise<BrowserContext> {
      const context = await browser.newContext({ ...contextOptions, storageState: api ? await api.request.storageState() : undefined });
      context.on('page', watch);
      contexts.push(context);
      return context;
    }

    function toMember(api: Api, user: { id: string; name: string; handle: string }, email: string, password: string): Member {
      let context: BrowserContext | null = null;
      return {
        id: user.id,
        name: user.name,
        firstName: user.name.split(' ')[0] ?? user.name,
        email,
        handle: user.handle,
        password,
        api,
        async page() {
          context ??= await browserFor(api);
          return context.newPage();
        },
        me: () => api.get<MeSnapshot>('/api/auth/me'),
      };
    }

    let owner: Member | null = null;
    async function getOwner(): Promise<Member> {
      if (owner) return owner;
      const api = await newApi();
      const result = await api.post<{ user: { id: string; name: string; handle: string } }>('/api/auth/login', { email: OWNER.email, password: PASSWORD });
      owner = toMember(api, result.user, OWNER.email, PASSWORD);
      return owner;
    }

    const app: App = {
      phone: Boolean(isMobile),
      baseURL,
      async visitor() {
        const context = await browserFor(null);
        return context.newPage();
      },
      async member(options = {}) {
        const first = options.name ?? 'Mia';
        const surname = capitalize(randomWord());
        const name = `${first} ${surname}`;
        const email = `${first}.${surname}@example.com`.toLowerCase();
        const api = await newApi();
        const result = await api.post<{ user: { id: string; name: string; handle: string } }>('/api/auth/register', { name, email, password: PASSWORD });
        if (options.onboarded !== false) await api.patch('/api/me', { onboarded: true });
        if (options.tier && options.tier !== 'free') {
          const admin = await getOwner();
          await admin.api.patch(`/api/admin/members/${result.user.id}/tier`, { tier: options.tier });
        }
        return toMember(api, result.user, email, PASSWORD);
      },
      owner: getOwner,
      async signIn(email, password = PASSWORD) {
        const api = await newApi();
        await api.post('/api/auth/login', { email, password });
        const context = await browserFor(api);
        return { page: await context.newPage(), api };
      },
      tag: () => randomWord(7),
      problems: () => [...problems],
      allowServerError(pattern) {
        allowed.push(pattern);
      },
    };

    await use(app);

    for (const context of contexts) await context.close();
    for (const request of requests) await request.dispose();
    expect(problems, 'the app crashed or the server failed during this journey').toEqual([]);
  },
});

export { expect };

/** Things that must never be on a finished page. */
const BROKEN_MARKERS = ['This page hit a problem', 'The app hit a problem', 'Something went wrong', 'You appear to be offline', 'is being built', 'No such endpoint', 'undefined', 'NaN', '[object Object]'];

/**
 * The page is whole: one visible h1 (pages under /settings share the frame's), none of the texts a broken page
 * shows, and nothing wider than the window.
 */
export async function expectHealthy(page: Page, label = page.url()): Promise<void> {
  await expect(page.locator('h1'), `${label} has exactly one h1`).toHaveCount(1);
  await expect(page.locator('h1')).toBeVisible();
  // Skeletons are gone, so what is measured below is the finished page.
  await expect(page.locator('main [aria-busy="true"]'), `${label} is still loading`).toHaveCount(0);
  const text = await page.locator('main').innerText();
  for (const marker of BROKEN_MARKERS) {
    expect(text.includes(marker), `${label} shows "${marker}"`).toBe(false);
  }
  await expectNoSidewaysScroll(page, label);
}

export async function expectNoSidewaysScroll(page: Page, label = page.url()): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${label} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(0);
}

/** Answers the fixture quiz on a lesson page; `correct` chooses how many answers are right (3 by default). */
export async function answerQuiz(page: Page, correct = 3): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    const option = i < correct ? LIBRARY.quizAnswers[i] : LIBRARY.quizWrongAnswers[i];
    await page.getByRole('radio', { name: option as string, exact: true }).check();
  }
  await page.getByRole('button', { name: 'Check answers' }).click();
}

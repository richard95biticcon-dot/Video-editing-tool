/**
 * One member's first day, told against the production build with every module loaded: sign up, onboarding,
 * a lesson with its quiz, the lesson discussion, the community, search, plans and the admin console. The
 * library is the fixture library (2 tracks, 6 lessons): `offers/offer-statement-basics` is free,
 * `offers/guarantee-you-can-afford` needs Pro.
 */
import { type APIRequestContext, type Browser, type BrowserContext, type Page, expect, test } from '@playwright/test';

const FREE_LESSON = '/learn/offers/offer-statement-basics';
const PRO_LESSON = '/learn/offers/guarantee-you-can-afford';
const PASSWORD = 'correct-horse-battery-staple';
const QUESTION_TITLE = 'How specific does the statement need to be?';

const OWNER = { name: 'Olive Owner', email: 'olive@example.com' };
const MEMBER = { name: 'Felix Free', email: 'felix@example.com' };

/** Things that must never be on a finished page. */
const BROKEN = ['This page hit a problem', 'The app hit a problem', 'is being built', 'This page does not exist', 'No such endpoint'];

test.describe.configure({ mode: 'serial' });

let owner: BrowserContext;
let page: Page;
const pageErrors: string[] = [];
const serverErrors: string[] = [];

function watch(target: Page): void {
  target.on('pageerror', (error) => pageErrors.push(`${target.url()}: ${String(error)}`));
  target.on('response', (response) => {
    if (response.url().includes('/api/') && response.status() >= 500) serverErrors.push(`${response.status()} ${response.url()}`);
  });
}

async function signedInContext(browser: Browser, email: string, viewport = { width: 1280, height: 800 }): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  const res = await context.request.post('/api/auth/login', { data: { email, password: PASSWORD }, headers: { 'X-Guild-Client': 'web' } });
  expect(res.ok()).toBe(true);
  return context;
}

async function api<T>(request: APIRequestContext, path: string): Promise<T> {
  const res = await request.get(path);
  expect(res.ok(), `${path} answered ${res.status()}`).toBe(true);
  return ((await res.json()) as { data: T }).data;
}

/** One heading, nothing broken on screen, nothing wider than the screen. */
async function expectHealthyPage(target: Page, route: string): Promise<void> {
  await target.goto(route);
  await expect(target.locator('h1'), `${route} has one h1`).toHaveCount(1);
  await expect(target.locator('h1')).toBeVisible();
  const text = await target.locator('body').innerText();
  for (const marker of BROKEN) expect(text, `${route} shows "${marker}"`).not.toContain(marker);
  const overflow = await target.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${route} scrolls sideways`).toBeLessThanOrEqual(0);
}

test.beforeAll(async ({ browser }) => {
  owner = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  page = await owner.newPage();
  watch(page);
});

test.afterAll(async () => {
  await owner.close();
});

test('a visitor reads the landing page, signs up and finishes onboarding', async () => {
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  // The numbers on the page are the library's, not invented ones.
  await expect(page.getByText(/\b6 lessons\b/).first()).toBeVisible();

  await page.getByRole('link', { name: 'Join free' }).first().click();
  await expect(page).toHaveURL(/\/register/);
  await page.getByLabel('Name').fill(OWNER.name);
  await page.getByLabel('Email').fill(OWNER.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  // A new member starts in the welcome wizard and can leave it for the dashboard at any point.
  await expect(page).toHaveURL(/\/welcome/);
  await expect(page.locator('h1')).toBeVisible();
  await page.getByRole('button', { name: 'Skip to my dashboard' }).click();
  await expect(page).toHaveURL(/\/home/);
  await expect(page.locator('h1')).toContainText('Olive');

  // The dashboard cards come from five different features; all of them render.
  for (const heading of ['Start learning', 'From the community', 'Your progress', 'Ask the coach', 'Upcoming events', 'Leaderboard']) {
    await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
  }
  const me = await api<{ onboarded: boolean; role: string; xp: number }>(owner.request, '/api/auth/me');
  expect(me).toMatchObject({ onboarded: true, role: 'admin', xp: 50 });
});

test('a lesson is read, its quiz passed and the lesson completed, which earns XP and a badge', async () => {
  await page.goto('/learn');
  await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
  await page.goto('/learn/offers');
  await page.getByRole('link', { name: /Write a One-Sentence Offer Statement/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`${FREE_LESSON}$`));
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Write a One-Sentence Offer Statement');
  await expect(page.getByRole('heading', { name: 'The Core Idea' })).toBeVisible();

  await page.getByRole('radio', { name: 'Rewrite the vague part and leave the passing parts alone' }).check();
  await page.getByRole('radio', { name: 'Before you change anything' }).check();
  await page.getByRole('radio', { name: 'Colleagues already know the context and silently fill in what is missing' }).check();
  await page.getByRole('button', { name: 'Check answers' }).click();
  await expect(page.getByText('Passed: 3 of 3 correct')).toBeVisible();

  await page.getByRole('button', { name: 'Mark complete' }).click();
  await expect
    .poll(async () => (await api<{ xp: number; streak: number }>(owner.request, '/api/auth/me')).xp)
    // 50 onboarding + 20 quiz + 10 perfect score + 50 lesson
    .toBe(130);
  const stats = await api<{ lessonsCompleted: number; quizzesPassed: number }>(owner.request, '/api/learning/stats');
  expect(stats).toMatchObject({ lessonsCompleted: 1, quizzesPassed: 1 });
  const notifications = await api<{ items: { type: string }[] }>(owner.request, '/api/messaging/notifications');
  expect(notifications.items.some((item) => item.type === 'badge')).toBe(true);

  // The other features' slots sit inside the lesson page.
  await expect(page.getByRole('heading', { name: 'Ask the coach' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Lesson discussion' })).toBeVisible();
});

test('a question asked under the lesson shows up in the community and in search', async () => {
  await page.goto(FREE_LESSON);
  const discussion = page.getByRole('region', { name: 'Lesson discussion' });
  await discussion.getByRole('button', { name: 'Ask or share' }).click();
  await discussion.getByLabel('Title').fill(QUESTION_TITLE);
  await discussion.getByLabel('Details').fill('I can make mine pass the test, but it reads like a legal clause.');
  await discussion.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(discussion.getByText(QUESTION_TITLE)).toBeVisible();

  await page.goto('/community');
  await expect(page.getByText(QUESTION_TITLE).first()).toBeVisible();
  await page.getByText(QUESTION_TITLE).first().click();
  await expect(page).toHaveURL(/\/community\/post\//);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(QUESTION_TITLE);

  await page.goto('/search?q=statement');
  await expect(page.getByRole('link', { name: /Write a One-Sentence Offer Statement/ }).first()).toBeVisible();
  await expect(page.getByText(QUESTION_TITLE).first()).toBeVisible();
});

test('every signed-in page renders for the owner, including the admin console', async () => {
  const routes = [
    '/home', '/learn', '/learn/paths', '/learn/offers', '/saved', '/search?q=offer',
    '/community', '/community/s/questions', '/members', '/u/olive_owner',
    '/messages', '/notifications', '/events', '/leaderboard', '/achievements',
    '/coach', '/tools', '/tools/offer-grader', '/upgrade', '/me',
    '/settings/profile', '/settings/account', '/settings/appearance', '/settings/learning', '/settings/ai', '/settings/billing',
    '/admin', '/admin/members', '/admin/moderation', '/admin/invites', '/admin/content', '/admin/settings', '/admin/audit',
  ];
  for (const route of routes) await expectHealthyPage(page, route);
  await page.goto('/admin/content');
  await expect(page.getByText('offers').first()).toBeVisible();
});

test('a free member is offered an upgrade instead of a Pro lesson, and cannot open the admin console', async ({ browser }) => {
  const registered = await owner.request.post('/api/auth/register', {
    data: { name: MEMBER.name, email: MEMBER.email, password: PASSWORD },
    headers: { 'X-Guild-Client': 'web' },
  });
  expect(registered.status()).toBe(201);

  const context = await signedInContext(browser, MEMBER.email);
  const memberPage = await context.newPage();
  watch(memberPage);
  try {
    // Registered, not yet onboarded: the app sends the member to the wizard first.
    await memberPage.goto('/home');
    await expect(memberPage.getByText('Finish setting up your account')).toBeVisible();

    await memberPage.goto(PRO_LESSON);
    await expect(memberPage.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(memberPage.getByRole('heading', { name: /part of Pro/ })).toBeVisible();
    await expect(memberPage.getByRole('heading', { name: 'The Core Idea' })).toHaveCount(0);
    const lesson = await api<{ body: string | null; quiz: unknown }>(context.request, '/api/learning/lessons/offers/guarantee-you-can-afford');
    expect(lesson).toMatchObject({ body: null, quiz: null });

    await memberPage.goto('/upgrade');
    await expect(memberPage.getByRole('heading', { level: 1, name: 'Choose your plan' })).toBeVisible();
    await memberPage.goto('/admin');
    await expect(memberPage.getByRole('heading', { level: 1, name: 'This area is for the team' })).toBeVisible();
    expect((await context.request.get('/api/admin/overview')).status()).toBe(403);
  } finally {
    await context.close();
  }
});

test('the main screens fit a phone', async ({ browser }) => {
  const context = await signedInContext(browser, OWNER.email, { width: 360, height: 740 });
  const phone = await context.newPage();
  watch(phone);
  try {
    for (const route of ['/home', '/learn', '/learn/offers', FREE_LESSON, '/community', '/messages', '/notifications', '/events', '/leaderboard', '/achievements', '/coach', '/tools', '/upgrade', '/me', '/settings/profile', '/admin']) {
      await expectHealthyPage(phone, route);
    }
    await phone.goto('/home');
    await expect(phone.getByRole('link', { name: 'Learn', exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
});

test('the public pages render signed out, and unknown addresses get the not-found page', async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const visitor = await context.newPage();
  watch(visitor);
  try {
    for (const route of ['/', '/pricing', '/sources', '/guidelines', '/terms', '/privacy', '/login', '/register']) await expectHealthyPage(visitor, route);
    await visitor.goto('/definitely/not/here');
    await expect(visitor.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
    // A signed-out visitor who asks for an app page is sent to sign in.
    await visitor.goto('/learn');
    await expect(visitor).toHaveURL(/\/login/);
  } finally {
    await context.close();
  }
});

test('nothing crashed along the way', () => {
  expect(pageErrors).toEqual([]);
  expect(serverErrors).toEqual([]);
});

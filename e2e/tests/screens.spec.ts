/**
 * A picture of every main screen in the light and the dark theme, at this project's window size, with a list of
 * measured problems next to each: things outside the window, cut-off text, weak contrast, small touch targets.
 * For looking at, not for passing: it only runs when asked.
 *
 *   E2E_SCREENSHOTS=1 npx playwright test screens          (pictures in e2e/test-results/screens)
 *   E2E_SCREENS_DIR=/some/folder ...                        (to keep them elsewhere)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { type AuditFinding, auditPage } from '../support/audit.ts';
import { type App, type Member, LIBRARY, expect, test } from '../support/app.ts';

const OUT = resolve(process.env.E2E_SCREENS_DIR ?? 'e2e/test-results/screens');

test.skip(!process.env.E2E_SCREENSHOTS, 'set E2E_SCREENSHOTS=1 to capture the screens');
test.describe.configure({ mode: 'serial' });

const report: Record<string, AuditFinding[]> = {};

async function capture(app: App, page: Page, name: string, options: { fullPage?: boolean } = {}): Promise<void> {
  const size = app.phone ? 'phone' : 'desktop';
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
    // Let fonts, the Markdown chunk and entrance animations settle.
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(450);
    const dir = join(OUT, size, theme);
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: join(dir, `${name}.png`), fullPage: options.fullPage ?? true, animations: 'disabled' });
    const findings = await auditPage(page, { touch: app.phone });
    if (findings.length > 0) report[`${size}/${theme}/${name}`] = findings;
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

/** Kept between the tests of this file: a member's browser belongs to one test, so each test signs in again. */
interface Scene {
  maya: Pick<Member, 'email' | 'handle'>;
  sam: Pick<Member, 'email' | 'handle'>;
  postId: string;
  eventId: string;
  conversationPath: string;
}

async function buildScene(app: App): Promise<Scene> {
  const owner = await app.owner();
  const maya = await app.member({ name: 'Maya', tier: 'pro' });
  const leo = await app.member({ name: 'Leo', tier: 'pro' });
  const sam = await app.member({ name: 'Sam' });

  await maya.api.patch('/api/me', {
    headline: 'Lifecycle marketer for subscription boxes',
    bio: 'Rebuilding a welcome sequence this month. Happy to trade teardowns on onboarding emails.',
    business: { businessName: 'Crate & Kettle', industry: 'Subscription tea', audience: 'People who gift tea', offer: 'A monthly tea box', stage: 'growing' },
  });
  for (const lesson of [LIBRARY.free.id, LIBRARY.free2.id]) {
    await maya.api.post(`/api/learning/lessons/${lesson}/quiz`, { answers: [1, 0, 3] });
    await maya.api.post(`/api/learning/lessons/${lesson}/complete`);
  }
  await maya.api.put(`/api/learning/lessons/${LIBRARY.pro.id}/bookmark`);
  await maya.api.put(`/api/learning/lessons/${LIBRARY.free.id}/note`, { body: 'Test the offer statement on two people outside the team before Friday.' });
  await leo.api.post(`/api/learning/lessons/${LIBRARY.free.id}/quiz`, { answers: [1, 0, 3] });
  await leo.api.post(`/api/learning/lessons/${LIBRARY.free.id}/complete`);

  const post = await maya.api.post<{ id: string }>('/api/posts', {
    space: 'wins',
    kind: 'win',
    title: 'Rewrote the welcome email: replies went from 2 to 11 in a week',
    body: 'I used the **first-win** structure from the email track.\n\n- Old subject: "Welcome to Crate & Kettle"\n- New subject: "Your first cup, in four minutes"\n\nThe only other change was moving the brewing guide above the fold. Has anyone tested this on a paid list?',
  });
  await leo.api.put(`/api/posts/${post.id}/reactions/celebrate`);
  await sam.api.put(`/api/posts/${post.id}/reactions/like`);
  const comment = await leo.api.post<{ id: string }>(`/api/posts/${post.id}/comments`, { body: `Nice. What did the reply rate look like before, @${maya.handle}?` });
  await maya.api.post(`/api/posts/${post.id}/comments`, { body: 'About 2 in 400. Tiny list, so treat it as a direction, not a result.', parentId: comment.id });
  await sam.api.post('/api/posts', { space: 'questions', kind: 'question', title: 'How long should a guarantee run for a service business?', body: 'Thirty days feels standard, but my delivery takes six weeks.' });
  await leo.api.post('/api/posts', { space: 'feedback', title: 'Teardown request: pricing page for a bookkeeping service', body: 'Three plans, one call to action each. What would you cut?' }).catch(() => undefined);
  await leo.api.put(`/api/members/${maya.handle}/follow`);
  await sam.api.put(`/api/members/${maya.handle}/follow`);
  await maya.api.put(`/api/members/${leo.handle}/follow`);
  await maya.api.post('/api/posts', { title: 'Does the four-test checklist work for B2B offers?', body: 'Mine passes "specific" but fails "timely" every time.', lessonId: LIBRARY.free.id });

  const day = 86_400_000;
  const event = await owner.api.post<{ id: string }>('/api/messaging/events', {
    title: 'Live offer teardown: bring one offer',
    description: 'We take three offers apart **live** and rebuild them with the four tests.\n\n1. Post your offer in the thread beforehand\n2. Join five minutes early',
    startsAt: new Date(Date.now() + 2 * day).toISOString(),
    endsAt: new Date(Date.now() + 2 * day + 3_600_000).toISOString(),
    joinUrl: 'https://meet.example.com/teardown',
    capacity: 40,
  });
  await owner.api.post('/api/messaging/events', {
    title: 'Pro roundtable: pricing experiments that paid off',
    description: 'Members share one pricing test each.',
    startsAt: new Date(Date.now() + 9 * day).toISOString(),
    endsAt: new Date(Date.now() + 9 * day + 5_400_000).toISOString(),
    minTier: 'pro',
  });
  await maya.api.post(`/api/messaging/events/${event.id}/rsvp`, { status: 'going' }).catch(() => maya.api.post(`/api/messaging/events/${event.id}/rsvp`));
  await leo.api.post(`/api/messaging/events/${event.id}/rsvp`, { status: 'going' }).catch(() => leo.api.post(`/api/messaging/events/${event.id}/rsvp`));

  const conversation = await leo.api.post<{ id?: string; conversation?: { id: string } }>('/api/messaging/conversations', {
    handles: [maya.handle],
    body: 'Saw your welcome email post. Want to swap teardowns this week?',
  });
  const conversationId = conversation.conversation?.id ?? conversation.id ?? '';
  await maya.api.post(`/api/messaging/conversations/${conversationId}/messages`, { body: 'Yes please. I will send mine tonight: it is the one with the brewing guide.' });
  await leo.api.post(`/api/messaging/conversations/${conversationId}/messages`, { body: 'Perfect. Mine is a pricing page, three plans, too many bullet points.' });

  await sam.api.post('/api/reports', { targetType: 'post', targetId: post.id, reason: 'In the wrong space: this reads like a question, not a win.' });
  await owner.api.post('/api/billing/codes', { code: `PARTNER-${app.tag().toUpperCase()}`, tier: 'pro', maxUses: 25, note: 'Podcast listeners' });
  return {
    maya: { email: maya.email, handle: maya.handle },
    sam: { email: sam.email, handle: sam.handle },
    postId: post.id,
    eventId: event.id,
    conversationPath: `/messages/${conversationId}`,
  };
}

let scene: Scene;

test('public pages', async ({ app }) => {
  scene = await buildScene(app);
  const page = await app.visitor();
  for (const [name, route] of [['landing', '/'], ['pricing', '/pricing'], ['login', '/login'], ['register', '/register'], ['sources', '/sources'], ['guidelines', '/guidelines'], ['not-found', '/nowhere/at/all']] as const) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await capture(app, page, `public-${name}`);
  }
  await page.goto('/register');
  await page.getByRole('button', { name: 'Create account' }).click();
  await capture(app, page, 'public-register-errors');
});

test('the welcome wizard', async ({ app }) => {
  const fresh = await app.member({ name: 'Wren', onboarded: false });
  const page = await fresh.page();
  await page.goto('/welcome');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await capture(app, page, 'welcome-1-goal');
  await page.getByRole('radio', { name: /Win my first customers/ }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await capture(app, page, 'welcome-2-interests');
  await page.getByRole('button', { name: 'Continue' }).click();
  await capture(app, page, 'welcome-3-business');
  await page.getByRole('button', { name: 'Continue' }).click();
  await capture(app, page, 'welcome-4-pace');
  await page.getByRole('button', { name: 'Continue' }).click();
  await capture(app, page, 'welcome-5-plan');
  await page.goto('/home');
  await capture(app, page, 'home-not-onboarded');
});

test('a member’s screens', async ({ app }) => {
  test.setTimeout(300_000);
  const { page } = await app.signIn(scene.maya.email);
  const routes: [string, string][] = [
    ['home', '/home'],
    ['learn', '/learn'],
    ['learn-paths', '/learn/paths'],
    ['track', LIBRARY.track.path],
    ['lesson', LIBRARY.free.path],
    ['lesson-pro', LIBRARY.pro.path],
    ['saved', '/saved'],
    ['search', '/search?q=offer'],
    ['search-empty', '/search?q=zzzqqq'],
    ['community', '/community'],
    ['community-space', '/community/s/wins'],
    ['post', `/community/post/${scene.postId}`],
    ['members', '/members'],
    ['profile', `/u/${scene.maya.handle}`],
    ['messages', '/messages'],
    ['conversation', scene.conversationPath],
    ['notifications', '/notifications'],
    ['events', '/events'],
    ['event', `/events/${scene.eventId}`],
    ['leaderboard', '/leaderboard'],
    ['achievements', '/achievements'],
    ['coach', '/coach'],
    ['tools', '/tools'],
    ['tool-offer-grader', '/tools/offer-grader'],
    ['upgrade', '/upgrade'],
    ['me', '/me'],
    ['settings-profile', '/settings/profile'],
    ['settings-account', '/settings/account'],
    ['settings-appearance', '/settings/appearance'],
    ['settings-learning', '/settings/learning'],
    ['settings-ai', '/settings/ai'],
    ['settings-billing', '/settings/billing'],
  ];
  for (const [name, route] of routes) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await capture(app, page, name);
  }

  // Overlays: the composer, a menu, the quiz after answering.
  await page.goto('/community');
  await page.getByRole('button', { name: 'New post' }).first().click();
  await expect(page.getByRole('dialog', { name: 'New post' })).toBeVisible();
  await capture(app, page, 'overlay-composer', { fullPage: false });
  await page.keyboard.press('Escape');

  await page.goto('/messages');
  await page.getByRole('button', { name: 'New message' }).first().click();
  await expect(page.getByRole('dialog', { name: 'New message' })).toBeVisible();
  await capture(app, page, 'overlay-new-message', { fullPage: false });

  await page.goto(LIBRARY.free.path);
  await page.getByRole('heading', { name: 'Check your understanding' }).scrollIntoViewIfNeeded();
  await capture(app, page, 'lesson-quiz-result', { fullPage: false });

  if (!app.phone) {
    await page.goto('/home');
    await page.getByRole('banner').getByRole('button', { name: /^Notifications/ }).click();
    await capture(app, page, 'overlay-bell', { fullPage: false });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Account menu/ }).click();
    await capture(app, page, 'overlay-account-menu', { fullPage: false });
  }
});

test('a free member’s screens', async ({ app }) => {
  const { page } = await app.signIn(scene.sam.email);
  for (const [name, route] of [['free-home', '/home'], ['free-lesson-locked', LIBRARY.pro.path], ['free-track', LIBRARY.track.path], ['free-space-locked', '/community/s/pro-lounge'], ['free-upgrade', '/upgrade'], ['free-admin-refused', '/admin'], ['free-settings-billing', '/settings/billing']] as const) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await capture(app, page, name);
  }
});

test('the admin console', async ({ app }) => {
  const owner = await app.owner();
  const page = await owner.page();
  for (const [name, route] of [['admin-overview', '/admin'], ['admin-members', '/admin/members'], ['admin-moderation', '/admin/moderation'], ['admin-invites', '/admin/invites'], ['admin-content', '/admin/content'], ['admin-settings', '/admin/settings'], ['admin-audit', '/admin/audit'], ['admin-event-new', '/events/new'], ['admin-settings-ai', '/settings/ai']] as const) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await capture(app, page, name);
  }
  await page.goto('/admin/members');
  await page.getByRole('button', { name: /^Actions for/ }).first().click();
  await capture(app, page, 'admin-member-actions', { fullPage: false });
});

test.afterAll(() => {
  if (Object.keys(report).length === 0) return;
  mkdirSync(OUT, { recursive: true });
  const size = Object.keys(report)[0]?.split('/')[0] ?? 'screens';
  writeFileSync(join(OUT, `audit-${size}.json`), JSON.stringify(report, null, 2));
});

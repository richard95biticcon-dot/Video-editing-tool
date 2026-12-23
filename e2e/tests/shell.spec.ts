/**
 * The frame around everything: the navigation of each form factor, every route rendering whole (one heading,
 * no error state, nothing wider than the window, down to a 360px phone), the public pages, and unknown addresses.
 */
import { LIBRARY, expect, expectHealthy, expectNoSidewaysScroll, test } from '../support/app.ts';
import { auditPage } from '../support/audit.ts';

const MEMBER_ROUTES = [
  '/home',
  '/learn',
  '/learn/paths',
  LIBRARY.track.path,
  LIBRARY.otherTrack.path,
  LIBRARY.free.path,
  LIBRARY.pro.path,
  '/saved',
  '/search',
  '/search?q=offer',
  '/community',
  '/community/s/questions',
  '/community/s/elite-roundtable',
  '/members',
  '/messages',
  '/notifications',
  '/events',
  '/leaderboard',
  '/achievements',
  '/coach',
  '/tools',
  '/tools/offer-grader',
  '/tools/hook-lab',
  '/tools/copy-critique',
  '/tools/lesson-action-plan',
  '/upgrade',
  '/me',
  '/settings/profile',
  '/settings/account',
  '/settings/appearance',
  '/settings/learning',
  '/settings/ai',
  '/settings/billing',
];

const ADMIN_ROUTES = ['/admin', '/admin/members', '/admin/moderation', '/admin/invites', '/admin/content', '/admin/settings', '/admin/audit', '/events/new', '/settings/ai'];

const PUBLIC_ROUTES = ['/', '/pricing', '/sources', '/guidelines', '/terms', '/privacy', '/login', '/register'];

test('the navigation of this form factor reaches every section', async ({ app }) => {
  const member = await app.member({ name: 'Nia' });
  const page = await member.page();
  await page.goto('/home');
  const nav = page.getByRole('navigation', { name: 'Main' });

  if (app.phone) {
    // Five fixed tabs at the bottom; everything else is one tap away on the "Me" hub.
    for (const [tab, heading] of [['Learn', 'Library'], ['Community', 'Community'], ['Coach', /What are you working on/], ['Me', 'Me'], ['Home', /Nia/]] as const) {
      await nav.getByRole('link', { name: tab, exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expect(nav.getByRole('link', { name: tab, exact: true })).toHaveAttribute('aria-current', 'page');
    }
    const tabs = await nav.getByRole('link').all();
    expect(tabs).toHaveLength(5);
    for (const tab of tabs) {
      const box = await tab.boundingBox();
      expect(box?.height ?? 0, 'a tab is at least 44px tall').toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0, 'a tab is at least 44px wide').toBeGreaterThanOrEqual(44);
    }
    await expect(page.getByRole('complementary').getByRole('link', { name: 'Leaderboard' })).toHaveCount(0);

    await nav.getByRole('link', { name: 'Me', exact: true }).click();
    for (const [link, heading] of [['Paths', /paths/i], ['Members', 'Members'], ['Messages', 'Messages'], ['Events', 'Events'], ['Tools', 'AI tools'], ['Leaderboard', 'Leaderboard'], ['Achievements', 'Achievements']] as const) {
      await page.getByRole('main').getByRole('link', { name: link, exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await page.goBack();
      await expect(page.getByRole('heading', { level: 1, name: 'Me' })).toBeVisible();
    }
    await page.getByRole('main').getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
    await page.getByRole('banner').getByRole('link', { name: /^Notifications/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible();
  } else {
    for (const [link, heading] of [
      ['Library', 'Library'],
      ['Paths', /paths/i],
      ['Saved', 'Saved'],
      ['Feed', 'Community'],
      ['Members', 'Members'],
      ['Messages', 'Messages'],
      ['Events', 'Events'],
      ['Notifications', 'Notifications'],
      ['AI coach', /What are you working on/],
      ['Tools', 'AI tools'],
      ['Leaderboard', 'Leaderboard'],
      ['Achievements', 'Achievements'],
      ['Home', /Nia/],
    ] as const) {
      await nav.getByRole('link', { name: link, exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expect(nav.getByRole('link', { name: link, exact: true })).toHaveAttribute('aria-current', 'page');
    }
    // A free member is offered the upgrade from the sidebar; the bell opens the latest notifications in place.
    await page.getByRole('complementary').getByRole('link', { name: /See plans/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Choose your plan' })).toBeVisible();
    await page.getByRole('banner').getByRole('button', { name: /^Notifications/ }).click();
    await expect(page.getByRole('link', { name: /all notifications/i })).toBeVisible();
    await page.keyboard.press('Escape');
    // The keyboard reaches the content first.
    await page.goto('/learn');
    await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  }
});

test('every page a member can open renders whole', async ({ app }) => {
  test.slow();
  const member = await app.member({ name: 'Ruth', tier: 'pro' });
  const page = await member.page();
  for (const route of MEMBER_ROUTES) {
    await page.goto(route);
    await expectHealthy(page, route);
  }
  await page.goto(`/u/${member.handle}`);
  await expectHealthy(page, 'own profile');
});

test('every page of the admin console renders whole', async ({ app }) => {
  const owner = await app.owner();
  const page = await owner.page();
  for (const route of ADMIN_ROUTES) {
    await page.goto(route);
    await expectHealthy(page, route);
  }
});

test('the public pages render signed out, with honest numbers and working links', async ({ app }) => {
  const page = await app.visitor();
  for (const route of PUBLIC_ROUTES) {
    await page.goto(route);
    await expectHealthy(page, route);
  }

  await page.goto('/pricing');
  await expect(page.getByRole('heading', { name: 'Pro', exact: true }).first()).toBeVisible();
  await expect(page.getByText('$49').first()).toBeVisible();
  await page.goto('/sources');
  await expect(page.getByText(LIBRARY.track.title).first()).toBeVisible();
  await page.goto('/login');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await page.getByLabel('Email').fill('nobody@example.com');
  await page.getByLabel('Password', { exact: true }).fill('not-a-real-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /incorrect|wrong|not match/i })).toBeVisible();

  // The footer's links lead to real pages.
  await page.goto('/');
  for (const name of ['Community guidelines', 'Sources and credits', 'Terms', 'Privacy', 'Pricing']) {
    await page.getByRole('contentinfo').getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('This page does not exist')).toHaveCount(0);
    await page.goBack();
  }
});

test('an address that does not exist gets the not-found page, signed in or out, and the API answers in kind', async ({ app }) => {
  const visitor = await app.visitor();
  await visitor.goto('/definitely/not/here');
  await expect(visitor.getByRole('heading', { level: 1, name: 'This page does not exist' })).toBeVisible();
  await visitor.goto('/learn');
  await expect(visitor).toHaveURL(/\/login\?next=%2Flearn/);

  const member = await app.member({ name: 'Lou' });
  const page = await member.page();
  await page.goto('/learn/no-such-track');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('main')).toContainText(/not found|does not exist|no such|could not find/i);
  await page.goto('/learn/offers/no-such-lesson');
  await expect(page.getByRole('main')).toContainText(/not found|does not exist|no such|could not find/i);
  await page.goto('/u/nobody_by_this_name');
  await expect(page.getByRole('main')).toContainText(/not found|does not exist|no such|could not find|no member/i);
  await page.goto('/community/post/01zzzzzzzzzzzzzzzzzzzzzzzz');
  await expect(page.getByRole('main')).toContainText(/not found|does not exist|no longer|could not find|removed/i);
  await page.goto('/nowhere');
  await expect(page.getByRole('heading', { level: 1, name: 'This page does not exist' })).toBeVisible();
  // There is a way back into the app.
  await page.getByRole('link', { name: 'Go to home' }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Lou');

  const missing = await member.api.call('GET', '/api/no/such/endpoint');
  expect(missing.status).toBe(404);
  expect(missing.error?.code).toBe('not_found');
});

test('nothing falls apart on a 360px phone', async ({ app }) => {
  test.skip(!app.phone, 'the narrow sweep runs once, in the phone project');
  test.slow();
  const member = await app.member({ name: 'Zoe', tier: 'pro' });
  const page = await member.page();
  await page.setViewportSize({ width: 360, height: 740 });
  for (const route of MEMBER_ROUTES) {
    await page.goto(route);
    await expectHealthy(page, `${route} at 360px`);
  }

  const owner = await app.owner();
  const adminPage = await owner.page();
  await adminPage.setViewportSize({ width: 360, height: 740 });
  for (const route of ADMIN_ROUTES) {
    await adminPage.goto(route);
    await expectHealthy(adminPage, `${route} at 360px`);
  }

  const visitor = await app.visitor();
  await visitor.setViewportSize({ width: 360, height: 740 });
  for (const route of PUBLIC_ROUTES) {
    await visitor.goto(route);
    await expectHealthy(visitor, `${route} at 360px`);
  }

  // Dialogs are sheets on a phone and must fit too.
  await page.goto('/community');
  await page.getByRole('button', { name: 'New post' }).first().click();
  await expect(page.getByRole('dialog', { name: 'New post' })).toBeVisible();
  await expectNoSidewaysScroll(page, 'post composer at 360px');
  const box = await page.getByRole('dialog', { name: 'New post' }).boundingBox();
  expect(box?.width ?? 999).toBeLessThanOrEqual(360);
});

test('nothing sticks out of the window or is cut off, and on a phone every control is big enough for a thumb', async ({ app }) => {
  test.slow();
  const member = await app.member({ name: 'Thea', tier: 'pro' });
  await member.api.post('/api/posts', { space: 'wins', kind: 'win', title: `A long title that has to wrap on a narrow screen ${app.tag()}`, body: 'Short body.' });
  await member.api.post(`/api/learning/lessons/${LIBRARY.free.id}/complete`);
  const page = await member.page();
  const screens = ['/home', '/learn', LIBRARY.track.path, LIBRARY.free.path, '/search?q=offer', '/community', '/members', `/u/${member.handle}`, '/messages', '/notifications', '/events', '/leaderboard', '/achievements', '/coach', '/tools', '/upgrade', '/me', '/settings/profile', '/settings/account', '/settings/ai', '/settings/billing'];

  for (const route of screens) {
    await page.goto(route);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
    const findings = await auditPage(page, { touch: app.phone });

    // Decorative shapes may bleed off the edge; anything with words in it may not.
    const outside = findings.filter((finding) => finding.kind === 'offscreen' && finding.labelled);
    expect(outside, `${route}: content outside the window`).toEqual([]);
    const cut = findings.filter((finding) => finding.kind === 'clipped');
    expect(cut, `${route}: text cut off without an ellipsis`).toEqual([]);

    // 44px for every button, field, tab and menu entry, and for every link in the bars around the page. Links
    // that are words in the content (a member's name, "Continue here") are text, and stay text-sized.
    const small = findings.filter((finding) => finding.kind === 'touch' && (finding.tag !== 'a' || finding.region !== 'main'));
    expect(small, `${route}: controls smaller than 44px`).toEqual([]);
  }
});

test('on a phone the tab of the page you are on is in view, even when the row of tabs does not fit', async ({ app }) => {
  test.skip(!app.phone, 'the rows fit on a desktop window');
  const owner = await app.owner();
  const page = await owner.page();

  for (const [route, nav, link] of [
    ['/settings/billing', 'Settings sections', 'Billing'],
    ['/settings/ai', 'Settings sections', 'AI'],
    ['/admin/audit', 'Admin sections', 'Audit log'],
    ['/admin/content', 'Admin sections', 'Content'],
  ] as const) {
    await page.goto(route);
    const current = page.getByRole('navigation', { name: nav }).getByRole('link', { name: link, exact: true });
    await expect(current).toHaveAttribute('aria-current', 'page');
    await expect(current, `${route}: the current tab is on screen`).toBeInViewport({ ratio: 1 });
  }

  // Tapping a tab at the far end keeps working from there.
  await page.goto('/settings/profile');
  const tabs = page.getByRole('navigation', { name: 'Settings sections' });
  await tabs.getByRole('link', { name: 'Billing', exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/billing$/);
  await expect(tabs.getByRole('link', { name: 'Billing', exact: true })).toBeInViewport({ ratio: 1 });
});

test('the server sends the headers and the cookie a careful browser expects', async ({ app }) => {
  const page = await app.visitor();
  const response = await page.request.get('/');
  const headers = response.headers();
  expect(headers['content-security-policy']).toContain("default-src 'self'");
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['content-security-policy']).not.toContain("script-src 'self' 'unsafe-inline'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBeTruthy();

  // Hashed assets are cached for good; the page that names them is not.
  const html = await response.text();
  const asset = /\/assets\/[^"']+\.js/.exec(html)?.[0];
  expect(asset).toBeTruthy();
  const script = await page.request.get(asset as string);
  expect(script.headers()['cache-control']).toMatch(/immutable|max-age=31536000/);
  expect(headers['cache-control']).toMatch(/no-cache|no-store|max-age=0/);
  expect((await page.request.get('/assets/definitely-not-there.js')).status()).toBe(404);

  // The session cookie cannot be read by scripts, and a write without the app's header is refused.
  const login = await page.request.post('/api/auth/login', {
    data: { email: 'olive@example.com', password: 'correct-horse-battery-staple' },
    headers: { 'X-Guild-Client': 'web' },
  });
  const cookie = login.headers()['set-cookie'] ?? '';
  expect(cookie).toMatch(/guild_session=/);
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=(Lax|Strict)/i);
  expect(JSON.stringify(await login.json())).not.toMatch(/password|hash/i);
  const forged = await page.request.patch('/api/me', { data: { name: 'Forged Name' } });
  expect(forged.status()).toBe(403);
  const fromElsewhere = await page.request.patch('/api/me', { data: { name: 'Forged Name' }, headers: { 'X-Guild-Client': 'web', Origin: 'https://evil.example' } });
  expect(fromElsewhere.status()).toBe(403);
  await page.request.post('/api/auth/logout', { headers: { 'X-Guild-Client': 'web' } });
});

test('each page names itself in the browser tab', async ({ app }) => {
  const member = await app.member({ name: 'Tab' });
  const page = await member.page();
  for (const [route, title] of [
    ['/home', /^Home · /],
    ['/learn', /^Library · /],
    [LIBRARY.track.path, new RegExp(`^${LIBRARY.track.title} · `)],
    [LIBRARY.free.path, new RegExp(`^${LIBRARY.free.title} · `)],
    ['/community', /^Community · /],
    ['/achievements', /^Achievements · /],
    ['/settings/billing', /· /],
    ['/nowhere', /^Page not found · /],
  ] as const) {
    await page.goto(route);
    await expect(page).toHaveTitle(title);
  }
});

/**
 * The admin console: who may open it, managing a member, deciding on a reported post, the health of the
 * lesson library, an announcement, and the audit log that records all of it.
 */
import { LIBRARY, expect, expectHealthy, test } from '../support/app.ts';

test('the console is for the team: a member is turned away by the page and by the server', async ({ app }) => {
  const member = await app.member({ name: 'Moe' });
  const page = await member.page();
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1, name: 'This area is for the team' })).toBeVisible();
  await page.goto('/admin/members');
  await expect(page.getByRole('heading', { level: 1, name: 'This area is for the team' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Members' })).toHaveCount(0);
  if (!app.phone) await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Admin' })).toHaveCount(0);

  for (const path of ['/api/admin/overview', '/api/admin/members', '/api/admin/reports', '/api/admin/content', '/api/admin/audit', '/api/billing/codes']) {
    expect((await member.api.call('GET', path)).status, path).toBe(403);
  }
});

test('the admin finds a member, changes their plan, suspends and reinstates them', async ({ app }) => {
  const owner = await app.owner();
  const member = await app.member({ name: 'Tess' });
  const page = await owner.page();
  const row = page.getByRole('table', { name: 'Members' }).getByRole('row').filter({ hasText: member.email });

  await test.step('the overview counts the real installation', async () => {
    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'Card payments' })).toContainText('Not set up');
    await expect(page.getByRole('listitem').filter({ hasText: 'Platform AI connection' })).toContainText('Not connected');
    await expect(page.getByRole('listitem').filter({ hasText: 'Lesson files with problems' })).toContainText('1');
    await expectHealthy(page, 'admin overview');
  });

  await test.step('search narrows the table to the member', async () => {
    await page.getByRole('navigation', { name: 'Admin sections' }).getByRole('link', { name: 'Members' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Members' })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Search members' }).fill(member.email);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Explorer');
    await expect(page.getByRole('table', { name: 'Members' }).getByRole('row')).toHaveCount(2);
  });

  await test.step('a new plan applies at once, for the member too', async () => {
    await page.getByRole('button', { name: `Actions for ${member.name}` }).click();
    await page.getByRole('menuitemradio', { name: 'Pro' }).click();
    const confirm = page.getByRole('dialog');
    if (await confirm.isVisible().catch(() => false)) await confirm.getByRole('button', { name: /Change|Confirm|Save|Move/ }).click();
    await expect(row).toContainText('Pro');
    await expect.poll(async () => (await member.me()).tier).toBe('pro');
    expect((await member.api.get<{ body: string | null }>(`/api/learning/lessons/${LIBRARY.pro.id}`)).body).toContain('## The Core Idea');
  });

  await test.step('a suspended member is signed out and cannot sign in', async () => {
    await page.getByRole('button', { name: `Actions for ${member.name}` }).click();
    await page.getByRole('menuitem', { name: 'Suspend' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox').first().fill('Repeated spam in the wins space');
    await dialog.getByRole('button', { name: /^Suspend/ }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toContainText('Suspended');

    expect((await member.api.call('GET', '/api/auth/me')).status).toBe(401);
    const visitor = await app.visitor();
    await visitor.goto('/login');
    await visitor.getByLabel('Email').fill(member.email);
    await visitor.getByLabel('Password', { exact: true }).fill(member.password);
    await visitor.getByRole('button', { name: 'Sign in' }).click();
    await expect(visitor.getByRole('alert').filter({ hasText: /suspended/i })).toBeVisible();
    await expect(visitor).toHaveURL(/\/login/);
  });

  await test.step('reinstating lets them back in', async () => {
    await page.getByRole('button', { name: `Actions for ${member.name}` }).click();
    await page.getByRole('menuitem', { name: 'Reinstate' }).click();
    const dialog = page.getByRole('dialog');
    if (await dialog.isVisible().catch(() => false)) await dialog.getByRole('button', { name: /^Reinstate/ }).click();
    await expect(row).toContainText('Active');
    const again = await app.signIn(member.email);
    expect(await again.api.get('/api/auth/me')).toMatchObject({ tier: 'pro' });
  });

  await test.step('every step is in the audit log', async () => {
    await page.goto('/admin/audit');
    await page.getByRole('searchbox', { name: 'Search the log' }).fill(member.handle);
    const log = page.getByRole('list', { name: 'Audit log, newest first' });
    await expect(log.getByRole('listitem')).toHaveCount(3);
    await expect(log).toContainText(`Changed the plan of ${member.name} (@${member.handle}) from Explorer to Pro`);
    await expect(log).toContainText(`Suspended ${member.name} (@${member.handle}): Repeated spam in the wins space`);
    await expect(log).toContainText(`Reinstated ${member.name}`);
    await expect(log.getByRole('listitem').first()).toContainText(owner.name);
    await expectHealthy(page, 'audit log');
  });
});

test('a member reports a post; the admin reads it in the queue and removes it', async ({ app }) => {
  const owner = await app.owner();
  const author = await app.member({ name: 'Spam' });
  const reporter = await app.member({ name: 'Rex' });
  const tag = app.tag();
  const title = `Buy my course now ${tag}`;
  const post = await author.api.post<{ id: string }>('/api/posts', { space: 'wins', title, body: `Message me for a discount link ${tag}.` });

  await test.step('the report takes a reason and thanks the reporter', async () => {
    const page = await reporter.page();
    await page.goto(`/community/post/${post.id}`);
    await page.getByRole('button', { name: 'Post actions' }).click();
    await page.getByRole('menuitem', { name: 'Report' }).click();
    const dialog = page.getByRole('dialog', { name: 'Report this post' });
    await expect(dialog.getByRole('radio', { name: 'Spam or self-promotion' })).toBeChecked();
    await dialog.getByRole('textbox', { name: /^Details/ }).fill(`An advert, not a win ${tag}.`);
    await dialog.getByRole('button', { name: 'Send report' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('region', { name: 'Notifications' }).getByRole('status').first()).toBeVisible();
  });

  const page = await owner.page();
  const report = page.getByRole('article', { name: 'Report about a post' }).filter({ hasText: title });
  await test.step('the queue shows who reported what, with the text of the post', async () => {
    await page.goto('/admin/moderation');
    await expect(page.getByRole('heading', { level: 1, name: 'Moderation' })).toBeVisible();
    await expect(report).toContainText(`An advert, not a win ${tag}.`);
    await expect(report).toContainText(`Reported by ${reporter.name}`);
    await expect(report).toContainText(`by ${author.name}`);
    await expect(report.getByRole('group', { name: 'Text of the reported post' })).toContainText(`Message me for a discount link ${tag}.`);
    await expectHealthy(page, 'moderation queue');
  });

  await test.step('removing the post closes the report and takes the post out of the community', async () => {
    await report.getByRole('button', { name: 'Remove post' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /Remove|Delete/ }).last().click();
    await expect(dialog).toBeHidden();
    await expect(report).toHaveCount(0);

    expect((await reporter.api.call('GET', `/api/posts/${post.id}`)).status).toBe(404);
    await page.getByLabel('Status').selectOption({ label: 'Resolved' });
    const closed = page.getByRole('article', { name: 'Report about a post' }).filter({ hasText: `An advert, not a win ${tag}.` });
    await expect(closed).toContainText(`Resolved by ${owner.name}`);
    await expect(closed).toContainText('The content was removed');
    await expect(closed.getByRole('button', { name: 'Reopen' })).toBeVisible();

    const memberPage = await reporter.page();
    await memberPage.goto('/community/s/wins');
    await expect(memberPage.getByRole('heading', { level: 1 })).toContainText('Wins');
    await expect(memberPage.getByText(title)).toHaveCount(0);
    await memberPage.goto(`/community/post/${post.id}`);
    await expect(memberPage.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(memberPage.getByText(`Message me for a discount link ${tag}.`)).toHaveCount(0);
  });
});

test('content health lists the file that failed validation, and the library can be reloaded', async ({ app }) => {
  const owner = await app.owner();
  const page = await owner.page();
  await page.goto('/admin/content');
  await expect(page.getByRole('heading', { level: 1, name: 'Content' })).toBeVisible();

  await expect(page.getByText(LIBRARY.brokenFile)).toBeVisible();
  await expect(page.getByText('the quiz must have exactly 3 questions', { exact: false })).toBeVisible();
  const tracks = page.getByRole('table', { name: 'Lessons per track' });
  await expect(tracks.getByRole('row').filter({ hasText: LIBRARY.track.title })).toContainText('4 of 40');
  await expect(tracks.getByRole('row').filter({ hasText: LIBRARY.otherTrack.title })).toContainText('2 of 40');
  await expectHealthy(page, 'content health');

  await page.getByRole('button', { name: 'Reload library' }).click();
  await expect(page.getByRole('region', { name: 'Notifications' }).getByRole('status').first()).toBeVisible();
  // Still six lessons, still one broken file, and the broken lesson is not served to anyone.
  expect(await owner.api.get('/api/health')).toMatchObject({ lessons: LIBRARY.lessons });
  expect((await owner.api.call('GET', '/api/learning/lessons/offers/draft-without-sections')).status).toBe(404);
});

test('an announcement from the admin reaches a member’s notifications', async ({ app }) => {
  const owner = await app.owner();
  const member = await app.member({ name: 'Ann' });
  const title = `Office hours move to Thursday ${app.tag()}`;
  const memberPage = await member.page();
  await memberPage.goto('/home');

  const page = await owner.page();
  await page.goto('/admin/settings');
  await expect(page.getByRole('radio', { name: /^Open to everyone/ })).toBeChecked();
  await page.getByRole('button', { name: 'Review and send' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await page.getByLabel(/^Title/).fill(title);
  await page.getByLabel(/^Message/).fill('Same link, one day later. Bring a page you want reviewed.');
  await page.getByRole('textbox', { name: /^Link/ }).fill('/events');
  await page.getByRole('button', { name: 'Review and send' }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toContainText(title);
  await confirm.getByRole('button', { name: /^Send/ }).click();
  await expect(confirm).toBeHidden();
  await expect(page.getByRole('main').getByText(title).first()).toBeVisible();
  await expectHealthy(page, 'admin settings');

  // It arrives while the member is on the dashboard, and is in their list afterwards.
  await expect(memberPage.getByRole('banner').getByRole(app.phone ? 'link' : 'button', { name: /^Notifications, \d+ unread/ })).toBeVisible();
  await memberPage.goto('/notifications');
  await expect(memberPage.getByRole('main').getByText(title).first()).toBeVisible();
});

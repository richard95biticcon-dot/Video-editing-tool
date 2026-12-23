/**
 * The community: writing a post, the comments, reactions and follows it attracts, what the author is told,
 * the discussion under a lesson, spaces that belong to a plan, and the member directory.
 */
import { LIBRARY, expect, expectHealthy, test } from '../support/app.ts';

test('one member posts; another reacts, comments and follows; the author is told about each', async ({ app }) => {
  const author = await app.member({ name: 'Cora' });
  const reader = await app.member({ name: 'Ravi' });
  const tag = app.tag();
  const title = `Two replies from one rewrite ${tag}`;
  const authorPage = await author.page();

  await test.step('the composer says what is missing, then publishes', async () => {
    await authorPage.goto('/community');
    await expect(authorPage.getByRole('heading', { level: 1, name: 'Community' })).toBeVisible();
    await authorPage.getByRole('button', { name: 'New post' }).first().click();
    const composer = authorPage.getByRole('dialog', { name: 'New post' });
    await composer.getByRole('button', { name: 'Publish' }).click();
    await expect(composer.getByText('Choose a space for your post')).toBeVisible();
    await expect(composer.getByText('Give your post a title of at least 3 characters')).toBeVisible();
    await expect(composer.getByText('Write something before you post')).toBeVisible();

    // A space that belongs to a paid plan cannot be chosen by a free member.
    await expect(composer.getByRole('option', { name: /Pro Lounge/ })).toBeDisabled();
    await composer.getByLabel('Space').selectOption({ label: 'Wins' });
    await composer.getByLabel('Kind').selectOption({ label: 'Win' });
    await composer.getByLabel('Title').fill(title);
    await composer.getByLabel('Post', { exact: true }).fill('Rewrote the offer statement and got **two** replies from a cold list.');
    await composer.getByRole('button', { name: 'Preview' }).click();
    await expect(composer.locator('strong', { hasText: 'two' })).toBeVisible();
    await composer.getByRole('button', { name: 'Publish' }).click();
    await expect(composer).toBeHidden();

    await expect(authorPage.getByRole('article', { name: title })).toBeVisible();
    await expect(authorPage.getByRole('region', { name: 'Notifications' }).getByText('+10 XP')).toBeVisible();
    // The first post earns a badge, announced on the spot.
    await expect(authorPage.getByRole('status').filter({ hasText: 'New badge' })).toContainText('Said Hello');
    await expectHealthy(authorPage, 'community feed');
  });

  const readerPage = await reader.page();
  await test.step('another member finds the post in its space, reacts and comments', async () => {
    await readerPage.goto('/community/s/wins');
    await expect(readerPage.getByRole('heading', { level: 1 })).toContainText('Wins');
    const card = readerPage.getByRole('article', { name: title });
    await card.getByRole('button', { name: 'Celebrate' }).click();
    await expect(card.getByRole('button', { name: /Celebrate/ })).toHaveAttribute('aria-pressed', 'true');
    await card.getByRole('link', { name: title }).click();
    await expect(readerPage).toHaveURL(/\/community\/post\//);
    await expect(readerPage.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(readerPage.getByRole('group', { name: 'Reactions to this post' }).getByRole('button', { name: /Celebrate/ })).toHaveAttribute('aria-pressed', 'true');

    await expect(readerPage.getByRole('button', { name: 'Comment', exact: true })).toBeDisabled();
    await readerPage.getByLabel('Add a comment').fill(`Which line did you change, @${author.handle}?`);
    await readerPage.getByRole('button', { name: 'Comment', exact: true }).click();
    const comments = readerPage.getByRole('region', { name: /^(Comments|\d+ comments?)$/ });
    await expect(comments.getByText('Which line did you change')).toBeVisible();
    // The mention is a link to the member.
    await expect(comments.getByRole('link', { name: `@${author.handle}` })).toHaveAttribute('href', `/u/${author.handle}`);
    await expectHealthy(readerPage, 'post page');
  });

  await test.step('the reader follows the author from their profile', async () => {
    await readerPage.getByRole('article', { name: title }).getByRole('link', { name: author.name, exact: true }).click();
    await expect(readerPage).toHaveURL(new RegExp(`/u/${author.handle}$`));
    await expect(readerPage.getByRole('heading', { level: 1, name: author.name })).toBeVisible();
    await readerPage.getByRole('button', { name: `Follow ${author.name}` }).click();
    await expect(readerPage.getByRole('button', { name: /^Following/ })).toBeVisible();
    await expect(readerPage.getByRole('button', { name: /1 follower\b/ })).toBeVisible();
    await expect(readerPage.getByRole('tabpanel', { name: 'Posts' }).getByText(title)).toBeVisible();
    await expectHealthy(readerPage, 'member profile');

    // The "Following" feed is now that author's posts.
    await readerPage.goto('/community');
    await readerPage.getByRole('radio', { name: 'Following' }).click();
    await expect(readerPage.getByRole('article', { name: title })).toBeVisible();
  });

  await test.step('the author sees the reaction, the comment and the follower, and answers', async () => {
    await authorPage.goto('/notifications');
    const list = authorPage.getByRole('main');
    await expect(list.getByText(new RegExp(`${reader.name}.*(commented|replied|mentioned)`)).first()).toBeVisible();
    await expect(list.getByText(new RegExp(`${reader.name}.*(reacted|celebrat|liked)`, 'i')).first()).toBeVisible();
    await expect(list.getByText(new RegExp(`${reader.name}.*follow`)).first()).toBeVisible();
    await expectHealthy(authorPage, 'notifications');

    await authorPage.goto('/community');
    await authorPage.getByRole('article', { name: title }).getByRole('link', { name: /1 comment/ }).click();
    const comment = authorPage.getByRole('region', { name: /^(Comments|\d+ comments?)$/ }).getByRole('article').filter({ hasText: 'Which line did you change' }).first();
    await comment.getByRole('button', { name: 'Reply' }).click();
    await authorPage.getByLabel(/Reply to|Your reply|Write a reply/).fill('The first one: I named the result instead of the service.');
    await authorPage.getByRole('button', { name: /^(Reply|Post reply|Send reply)$/ }).last().click();
    await expect(authorPage.getByRole('region', { name: /^(Comments|\d+ comments?)$/ }).getByText('I named the result instead of the service.')).toBeVisible();
  });

  await test.step('the numbers on the post and the profile add up', async () => {
    const posts = await author.api.get<{ items: { title: string; commentCount: number; reactionCount?: number }[] }>('/api/posts?limit=50');
    const post = posts.items.find((item) => item.title === title);
    expect(post?.commentCount).toBe(2);
    const profile = await reader.api.get<{ counts: { followers: number; posts: number }; isFollowing: boolean }>(`/api/members/${author.handle}`);
    expect(profile).toMatchObject({ counts: { followers: 1, posts: 1 }, isFollowing: true });
  });
});

test('a question asked under a lesson appears in the lesson discussion and in the community', async ({ app }) => {
  const member = await app.member({ name: 'Dana' });
  const page = await member.page();
  const title = `How specific must the statement be ${app.tag()}`;

  await page.goto(LIBRARY.free.path);
  const discussion = page.getByRole('region', { name: 'Lesson discussion' });
  await discussion.getByRole('button', { name: 'Ask or share' }).click();
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Details').fill('Mine passes the four tests, but it reads like a legal clause.');
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(discussion.getByText(title)).toBeVisible();

  await page.goto('/community');
  const card = page.getByRole('article', { name: title });
  await expect(card).toBeVisible();
  // The post says which lesson it belongs to, and links back to it.
  await expect(card.getByRole('link', { name: new RegExp(LIBRARY.free.title) })).toHaveAttribute('href', LIBRARY.free.path);

  // A discussion under a locked lesson is locked with it.
  const locked = await member.api.call('GET', `/api/posts?lessonId=${encodeURIComponent(LIBRARY.pro.id)}`);
  expect(locked.status).toBe(402);
});

test('spaces that belong to a plan are closed to free members, and the directory finds people', async ({ app }) => {
  const free = await app.member({ name: 'Finn' });
  const pro = await app.member({ name: 'Petra', tier: 'pro' });
  const tag = app.tag();
  const title = `Pricing page teardown swap ${tag}`;

  const proPage = await pro.page();
  await proPage.goto('/community/s/pro-lounge');
  await proPage.getByRole('button', { name: 'New post' }).first().click();
  const composer = proPage.getByRole('dialog', { name: 'New post' });
  await expect(composer.getByLabel('Space')).toHaveValue('pro-lounge');
  await composer.getByLabel('Title').fill(title);
  await composer.getByLabel('Post', { exact: true }).fill('Looking for one person to swap pricing page teardowns with this week.');
  await composer.getByRole('button', { name: 'Publish' }).click();
  await expect(proPage.getByRole('article', { name: title })).toBeVisible();

  const freePage = await free.page();
  await freePage.goto('/community/s/pro-lounge');
  await expect(freePage.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(freePage.getByRole('link', { name: /Upgrade|See plans|Unlock|Compare plans/i }).first()).toBeVisible();
  await expect(freePage.getByText(title)).toHaveCount(0);
  await freePage.goto('/community');
  await expect(freePage.getByRole('heading', { level: 1, name: 'Community' })).toBeVisible();
  await expect(freePage.getByText(title)).toHaveCount(0);
  expect((await free.api.call('GET', '/api/posts?space=pro-lounge')).status).toBe(402);

  await freePage.goto('/members');
  await freePage.getByRole('searchbox', { name: 'Search members' }).fill(pro.name);
  const directory = freePage.getByRole('list', { name: 'Members' });
  await expect(directory.getByRole('link', { name: pro.name })).toBeVisible();
  await expect(directory.getByRole('listitem')).toHaveCount(1);
  await expect(directory).toContainText('Pro');
  await expectHealthy(freePage, 'member directory');
});

test('a member edits and deletes their own post; nobody else is offered either', async ({ app }) => {
  const author = await app.member({ name: 'Edie' });
  const other = await app.member({ name: 'Noel' });
  const tag = app.tag();
  const post = await author.api.post<{ id: string }>('/api/posts', { space: 'questions', kind: 'question', title: `Which metric first ${tag}`, body: 'Replies or clicks?' });

  const page = await author.page();
  await page.goto(`/community/post/${post.id}`);
  await page.getByRole('button', { name: 'Post actions' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const editor = page.getByRole('dialog');
  await editor.getByLabel('Title').fill(`Which metric should come first ${tag}`);
  await editor.getByLabel('Post', { exact: true }).fill('Replies or clicks? Edited: for a cold list of 400.');
  await editor.getByRole('button', { name: /^Save/ }).click();
  await expect(editor).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: `Which metric should come first ${tag}` })).toBeVisible();
  await expect(page.getByText('for a cold list of 400.')).toBeVisible();

  // Another member gets neither action, in the menu or from the server.
  const otherPage = await other.page();
  await otherPage.goto(`/community/post/${post.id}`);
  await otherPage.getByRole('button', { name: 'Post actions' }).click();
  await expect(otherPage.getByRole('menuitem', { name: 'Report' })).toBeVisible();
  await expect(otherPage.getByRole('menuitem', { name: 'Edit' })).toHaveCount(0);
  await expect(otherPage.getByRole('menuitem', { name: 'Delete' })).toHaveCount(0);
  expect((await other.api.call('PATCH', `/api/posts/${post.id}`, { title: 'Hijacked title' })).status).toBeGreaterThanOrEqual(403);
  expect((await other.api.call('DELETE', `/api/posts/${post.id}`)).status).toBeGreaterThanOrEqual(403);

  await page.getByRole('button', { name: 'Post actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Delete/ }).click();
  await expect(page).toHaveURL(/\/community(\/s\/questions)?$/);
  await expect(page.getByText(`Which metric should come first ${tag}`)).toHaveCount(0);
  expect((await other.api.call('GET', `/api/posts/${post.id}`)).status).toBe(404);
});

test('hostile text in a post is shown as text: no script runs, no unsafe link survives', async ({ app }) => {
  const author = await app.member({ name: 'Mal' });
  const tag = app.tag();
  const post = await author.api.post<{ id: string }>('/api/posts', {
    space: 'questions',
    title: `<img src=x onerror="window.__pwned=1"> ${tag}`,
    body: `<script>window.__pwned = 1</script>\n\n<img src=x onerror="window.__pwned=1">\n\n[click me](javascript:window.__pwned=1)\n\n[fine](https://example.com/page) and **bold**.`,
  });

  const page = await author.page();
  for (const route of [`/community/post/${post.id}`, '/community', '/home', `/search?q=${tag}`]) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned), `${route} ran injected script`).toBeUndefined();
    expect(await page.locator('main img[src="x"], main script').count(), `${route} rendered raw HTML`).toBe(0);
    expect(await page.locator('main a[href^="javascript:" i]').count(), `${route} kept a javascript: link`).toBe(0);
  }
  await page.goto(`/community/post/${post.id}`);
  await expect(page.locator('strong', { hasText: 'bold' })).toBeVisible();
  const safe = page.getByRole('link', { name: /fine/ });
  await expect(safe).toHaveAttribute('href', 'https://example.com/page');
  await expect(safe).toHaveAttribute('rel', /noopener/);
  await expect(safe).toHaveAttribute('target', '_blank');
});

/**
 * The library: browsing to a lesson, the quiz, completing it (which is where XP, the streak and the first
 * badges come from), locked lessons, search, bookmarks and notes.
 */
import { LIBRARY, answerQuiz, expect, expectHealthy, test } from '../support/app.ts';

test('a member browses to a lesson, fails and then passes the quiz, completes it and earns XP, a streak and badges', async ({ app }) => {
  const member = await app.member({ name: 'Lena' });
  const page = await member.page();

  await test.step('from the dashboard to the library, a track and its first lesson', async () => {
    await page.goto('/home');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: app.phone ? 'Learn' : 'Library', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
    await expect(page.getByText(`${LIBRARY.lessons} lessons in ${LIBRARY.tracks} tracks`)).toBeVisible();
    await expectHealthy(page, 'library');

    // The category filter narrows the list to one track, and clears again.
    await page.getByRole('button', { name: 'Lead Generation & Traffic' }).click();
    await expect(page.getByRole('status').filter({ hasText: '1 track' })).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(`^${LIBRARY.track.title}`) })).toHaveCount(0);
    await page.getByRole('button', { name: 'All categories' }).click();

    await page.getByRole('link', { name: new RegExp(`^${LIBRARY.track.title}`) }).click();
    await expect(page).toHaveURL(new RegExp(`${LIBRARY.track.path}$`));
    await expect(page.getByRole('heading', { level: 1, name: LIBRARY.track.title })).toBeVisible();
    await expect(page.getByText('Not started yet')).toBeVisible();
    // Lessons the curriculum plans but nobody has written are announced, not linked.
    await expect(page.getByRole('list', { name: 'Lessons being written' }).first()).toContainText('Coming soon');
    await expectHealthy(page, 'track page');

    await page.getByRole('link', { name: new RegExp(LIBRARY.free.title) }).first().click();
    await expect(page).toHaveURL(new RegExp(`${LIBRARY.free.path}$`));
  });

  await test.step('the lesson has its eight parts and the neighbours other features add', async () => {
    await expect(page.getByRole('heading', { level: 1, name: LIBRARY.free.title })).toBeVisible();
    for (const section of ['The Core Idea', 'The Baseline', 'The Upgrade', 'How to Apply It', 'Worked Example', 'Common Mistakes', 'Action Step']) {
      await expect(page.getByRole('heading', { level: 2, name: section, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('heading', { name: 'Check your understanding' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Ask the coach about this lesson' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Lesson discussion' })).toBeVisible();
    await expectHealthy(page, 'lesson page');

    // The lesson's two-column table is read without scrolling it sideways, on a phone too.
    const table = page.getByRole('group', { name: 'Table' });
    await expect(table.getByRole('cell', { name: 'Could a stranger repeat it back after reading it once?' })).toBeVisible();
    expect(await table.evaluate((node) => node.scrollWidth - node.clientWidth), 'the table fits its frame').toBeLessThanOrEqual(0);
  });

  await test.step('one right answer out of three is not a pass, and every answer is explained', async () => {
    await expect(page.getByRole('button', { name: 'Check answers' })).toBeDisabled();
    await answerQuiz(page, 1);
    await expect(page.getByText('Not yet: 1 of 3 correct')).toBeVisible();
    await expect(page.getByText(/^Why:/).first()).toBeVisible();
    expect((await member.me()).xp, 'a failed quiz earns nothing').toBe(50);
  });

  await test.step('a clean second attempt passes and pays XP', async () => {
    await page.getByRole('button', { name: 'Try again' }).click();
    await answerQuiz(page, 3);
    await expect(page.getByText('Passed: 3 of 3 correct')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Notifications' }).getByText('+30 XP')).toBeVisible();
  });

  await test.step('marking the lesson complete counts it and starts the streak', async () => {
    await page.getByRole('button', { name: 'Mark complete' }).click();
    await expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Notifications' }).getByText('+50 XP')).toBeVisible();
    // The chip in the top bar follows without a reload: 50 for setting up, 30 for a perfect quiz, 50 for the lesson.
    await expect(page.getByRole('link', { name: /Level 2, 130 XP, 1-day streak/ })).toBeVisible();
    expect(await member.me()).toMatchObject({ xp: 130, level: 2, streak: 1 });
  });

  await test.step('the badges are on the achievements page and in the notifications', async () => {
    await page.goto('/achievements');
    await expect(page.getByRole('button', { name: /^First Step: earned/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Checked: earned/ })).toBeVisible();
    await expect(page.getByText('1 of 5 lessons since Monday.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'The last seven days' })).toContainText('lesson completed');
    await expectHealthy(page, 'achievements');

    await page.goto('/notifications');
    await expect(page.getByText(/First Step/).first()).toBeVisible();
  });

  await test.step('the track and the dashboard show the progress', async () => {
    await page.goto(LIBRARY.track.path);
    await expect(page.getByRole('progressbar', { name: `Progress in ${LIBRARY.track.title}` })).toContainText('25%');
    await expect(page.getByRole('button', { name: /Module 1 .* 1 of 3 lessons done/ })).toBeVisible();
    await page.goto('/home');
    await expect(page.getByText('1 of 5 lessons this week')).toBeVisible();
  });
});

test('a lesson that needs Pro shows a free member the way to upgrade, not the lesson', async ({ app }) => {
  const member = await app.member({ name: 'Freya' });
  const page = await member.page();

  await page.goto(LIBRARY.track.path);
  await page.getByRole('button', { name: /^Module 2/ }).click();
  await page.getByRole('link', { name: new RegExp(LIBRARY.pro.title) }).click();
  await expect(page).toHaveURL(new RegExp(`${LIBRARY.pro.path}$`));

  await expect(page.getByRole('heading', { level: 1, name: LIBRARY.pro.title })).toBeVisible();
  await expect(page.getByRole('heading', { name: /part of Pro/ })).toBeVisible();
  // Not the body, not the quiz: the server never sent them.
  await expect(page.getByRole('heading', { name: 'The Core Idea' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Check answers' })).toHaveCount(0);
  const lesson = await member.api.get<{ body: string | null; quiz: unknown }>(`/api/learning/lessons/${LIBRARY.pro.id}`);
  expect(lesson).toMatchObject({ body: null, quiz: null });
  expect((await member.api.call('POST', `/api/learning/lessons/${LIBRARY.pro.id}/complete`)).status).toBe(402);
  await expectHealthy(page, 'locked lesson');

  await page.getByRole('link', { name: /Upgrade|See plans|Unlock/i }).first().click();
  await expect(page).toHaveURL(/\/upgrade/);
  await expect(page.getByRole('heading', { level: 1, name: 'Choose your plan' })).toBeVisible();
});

test('search finds lessons and community posts, and never leaks a locked lesson through its snippet', async ({ app }) => {
  const member = await app.member({ name: 'Sasha' });
  const tag = app.tag();
  await member.api.post('/api/posts', { space: 'questions', title: `Guarantee wording ${tag}`, body: `Has anyone tested a ${tag} guarantee on a service offer?` });
  const page = await member.page();

  await page.goto('/home');
  if (app.phone) {
    await page.getByRole('banner').getByRole('link', { name: 'Search' }).click();
    await page.getByRole('main').getByRole('searchbox', { name: 'Search' }).fill('guarantee');
    await page.getByRole('main').getByRole('searchbox', { name: 'Search' }).press('Enter');
  } else {
    await page.getByRole('banner').getByRole('searchbox', { name: 'Search' }).fill('guarantee');
    await page.getByRole('banner').getByRole('searchbox', { name: 'Search' }).press('Enter');
  }
  await expect(page).toHaveURL(/\/search\?q=guarantee/);

  const locked = page.getByRole('link', { name: new RegExp(LIBRARY.pro.title) });
  await expect(locked).toBeVisible();
  await expect(locked).toContainText('Locked');
  await expect(page.getByRole('link', { name: new RegExp(`Guarantee wording ${tag}`) })).toBeVisible();
  await expectHealthy(page, 'search results');

  // A phrase that only occurs in lesson bodies. An open lesson answers with the passage; the locked one can be
  // found, but shows its public summary: its body never leaves the server.
  await page.goto('/search?q=' + encodeURIComponent('clarity problems in disguise'));
  await expect(page.getByRole('link', { name: new RegExp(LIBRARY.free.title) })).toContainText('disguise');
  const lockedByBody = page.getByRole('link', { name: new RegExp(LIBRARY.pro.title) });
  await expect(lockedByBody).toContainText('Use the affordable guarantee');
  await expect(lockedByBody).not.toContainText('disguise');
  const hits = await member.api.get<{ url: string; snippet: string }[]>('/api/search/lessons?q=' + encodeURIComponent('clarity problems in disguise'));
  expect(hits.find((hit) => hit.url.endsWith(LIBRARY.pro.path))?.snippet).not.toContain('disguise');

  // The scope lives in the address, so it survives a reload and the back button.
  await page.getByRole('radio', { name: 'Community' }).click();
  await expect(page).toHaveURL(/scope=community/);
  await expect(page.getByRole('radio', { name: 'Community' })).toBeChecked();
  await expect(page.getByRole('link', { name: new RegExp(LIBRARY.free.title) })).toHaveCount(0);

  await page.goto('/search?q=' + encodeURIComponent('zzzqqqxxnothing'));
  await expect(page.getByRole('heading', { name: /No results|Nothing found|No matches/i })).toBeVisible();
  await expectHealthy(page, 'empty search');
});

test('a bookmark and a private note are kept with the lesson and listed under Saved', async ({ app }) => {
  const member = await app.member({ name: 'Nora' });
  const page = await member.page();
  const note = `Try this on the pricing page on Monday ${app.tag()}.`;

  await page.goto(LIBRARY.free2.path);
  await page.getByRole('button', { name: 'Bookmark', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Bookmarked' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Add a note' }).click();
  await page.getByLabel('Your private note').fill(note);
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByRole('region', { name: 'Your note' }).getByText('Saved')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Your private note')).toHaveValue(note);
  await expect(page.getByRole('button', { name: 'Bookmarked' })).toBeVisible();

  await page.goto('/saved');
  await expect(page.getByRole('heading', { level: 1, name: 'Saved' })).toBeVisible();
  await expect(page.getByRole('tabpanel').getByRole('link', { name: new RegExp(LIBRARY.free2.title) })).toBeVisible();
  await expectHealthy(page, 'saved bookmarks');
  await page.getByRole('tab', { name: /Notes/ }).click();
  await expect(page.getByRole('tabpanel').getByText(note)).toBeVisible();
  await expectHealthy(page, 'saved notes');

  // Removing the bookmark empties the list again.
  await page.goto(LIBRARY.free2.path);
  await page.getByRole('button', { name: 'Bookmarked' }).click();
  await expect(page.getByRole('button', { name: 'Bookmark', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.goto('/saved');
  await expect(page.getByRole('tabpanel').getByRole('link', { name: new RegExp(LIBRARY.free2.title) })).toHaveCount(0);

  // Another member sees neither.
  const other = await app.member({ name: 'Omar' });
  const notes = await other.api.get<{ items: unknown[] }>('/api/learning/notes');
  expect(notes.items).toEqual([]);
});

test('learning paths lay several tracks out as one route, and count their lessons in plain English', async ({ app }) => {
  const member = await app.member({ name: 'Pat' });
  const page = await member.page();
  await page.goto('/learn/paths');
  await expect(page.getByRole('heading', { level: 1, name: 'Learning paths' })).toBeVisible();

  const path = page.getByRole('article', { name: 'Your First Customers' });
  await expect(path).toContainText('0 of 4 lessons');
  await path.getByRole('button', { name: /^See the route/ }).click();
  await expect(path.getByRole('link', { name: LIBRARY.track.title }).first()).toBeVisible();
  // One lesson is "1 lesson".
  await expect(page.getByRole('article', { name: 'Words That Sell' })).toContainText('0 of 1 lesson');
  await expect(page.getByRole('main')).not.toContainText('1 lessons');
  await expectHealthy(page, 'learning paths');

  await path.getByRole('link', { name: 'Start path' }).click();
  await expect(page).toHaveURL(/\/learn\/offers/);
});

test('the lesson page answers to its keyboard shortcuts', async ({ app }) => {
  test.skip(app.phone, 'shortcuts are for keyboards');
  const member = await app.member({ name: 'Kay' });
  const page = await member.page();
  await page.goto(LIBRARY.free.path);
  await expect(page.getByRole('heading', { level: 1, name: LIBRARY.free.title })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'The Core Idea' })).toBeVisible();

  await page.keyboard.press('?');
  const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(help).toContainText('Mark the lesson complete');
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();

  await page.keyboard.press('b');
  await expect(page.getByRole('button', { name: 'Bookmarked' })).toBeVisible();
  // Typing in a field is typing, not a shortcut.
  await page.getByLabel('Your private note').fill('b is for bookmark, n is for next');
  await expect(page).toHaveURL(new RegExp(`${LIBRARY.free.path}$`));
  await expect(page.getByRole('button', { name: 'Bookmarked' })).toBeVisible();
  await page.getByRole('heading', { level: 1 }).click();

  await page.keyboard.press('n');
  await expect(page).toHaveURL(new RegExp(`${LIBRARY.free2.path}$`));
  await expect(page.getByRole('heading', { level: 1, name: LIBRARY.free2.title })).toBeVisible();
  await page.keyboard.press('p');
  await expect(page).toHaveURL(new RegExp(`${LIBRARY.free.path}$`));
  await expect(page.getByRole('heading', { level: 1, name: LIBRARY.free.title })).toBeVisible();
  await page.keyboard.press('/');
  await expect(page.getByRole('banner').getByRole('searchbox', { name: 'Search' })).toBeFocused();
});

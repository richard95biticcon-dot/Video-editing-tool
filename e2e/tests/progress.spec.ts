/**
 * Progress: the leaderboard ranks members by the XP they earned, and the achievements page explains where
 * every point and badge came from.
 */
import { LIBRARY, expect, expectHealthy, test } from '../support/app.ts';

test('the leaderboard ranks a member who finished a lesson above one who has not', async ({ app }) => {
  const learner = await app.member({ name: 'Lars' });
  const idler = await app.member({ name: 'Ines' });
  await learner.api.post(`/api/learning/lessons/${LIBRARY.free.id}/quiz`, { answers: [1, 0, 3] });
  await learner.api.post(`/api/learning/lessons/${LIBRARY.free.id}/complete`);

  const page = await learner.page();
  await page.goto('/leaderboard');
  await expect(page.getByRole('heading', { level: 1, name: 'Leaderboard' })).toBeVisible();
  const mine = page.getByRole('region', { name: 'Your position' });
  await expect(mine).toContainText(learner.name);
  await expect(mine).toContainText('130 XP');
  await expectHealthy(page, 'leaderboard');

  for (const period of ['This month', 'All time']) {
    await page.getByRole('radio', { name: period }).click();
    await expect(page.getByRole('radio', { name: period })).toBeChecked();
    await expect(page.getByRole('region', { name: 'Your position' })).toContainText('130 XP');
  }

  interface Board {
    me: { rank: number; xp: number } | null;
  }
  const first = await learner.api.get<Board>('/api/gamification/leaderboard?period=week');
  const second = await idler.api.get<Board>('/api/gamification/leaderboard?period=week');
  expect(first.me?.xp).toBe(130);
  expect(second.me?.xp).toBe(50);
  expect(first.me?.rank ?? 0).toBeLessThan(second.me?.rank ?? 0);

  // The dashboard card is the same board.
  await page.goto('/home');
  await expect(page.getByRole('heading', { name: 'Leaderboard', exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByText('130 XP').first()).toBeVisible();
});

test('achievements explain XP, show each badge with its progress, and the profile shows them to others', async ({ app }) => {
  const member = await app.member({ name: 'Bea' });
  await member.api.post(`/api/learning/lessons/${LIBRARY.free.id}/quiz`, { answers: [1, 0, 3] });
  await member.api.post(`/api/learning/lessons/${LIBRARY.free.id}/complete`);
  const page = await member.page();

  await page.goto('/achievements');
  await expect(page.getByText('130 XP in total')).toBeVisible();
  await expect(page.getByText('2 of 26 earned')).toBeVisible();

  await page.getByRole('button', { name: 'How XP works' }).click();
  const rules = page.getByRole('dialog');
  await expect(rules).toContainText(/lesson/i);
  await expect(rules).toContainText('50');
  await page.keyboard.press('Escape');
  await expect(rules).toBeHidden();

  await page.getByRole('button', { name: /^Finding Your Feet: locked, 1 of 10/ }).click();
  const badge = page.getByRole('dialog');
  await expect(badge).toContainText('Finding Your Feet');
  await expect(badge).toContainText(/10 lessons/);
  await badge.getByRole('button', { name: 'Close' }).first().click();

  await page.getByRole('radio', { name: /^Earned/ }).click();
  await expect(page.getByRole('button', { name: /^First Step: earned/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Finding Your Feet/ })).toHaveCount(0);

  const recent = page.getByRole('list').filter({ hasText: 'Lesson completed' }).last();
  await expect(recent).toContainText('+50 XP');
  await expectHealthy(page, 'achievements');

  // Somebody else looking at the profile sees the badges and the lesson count.
  const visitor = await app.member({ name: 'Vic' });
  const other = await visitor.page();
  await other.goto(`/u/${member.handle}`);
  const side = other.getByRole('complementary', { name: 'Achievements and learning' });
  await expect(side).toContainText('First Step');
  await expect(side).toContainText(/Lessons? completed\s*1/);
  // The reading time is shown whole, not cut to fit its tile.
  await expect(side.getByText('4 min', { exact: true })).toBeVisible();
  await expectHealthy(other, 'profile with badges');
});

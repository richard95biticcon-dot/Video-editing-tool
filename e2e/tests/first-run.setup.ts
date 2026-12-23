/**
 * The first visit to a new installation: the landing page, sign-up (the first account becomes the admin), the
 * welcome wizard and the home dashboard. Everything else in the suite depends on the account made here.
 */
import { LIBRARY, OWNER, PASSWORD, expect, expectHealthy, test } from '../support/app.ts';

test('a visitor reads the landing page, signs up as the first member, finishes the wizard and lands on the dashboard', async ({ app }) => {
  const page = await app.visitor();

  await test.step('the landing page describes the real library', async () => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // The numbers are the library's own, not invented ones.
    await expect(page.getByText(`${LIBRARY.lessons} lessons in ${LIBRARY.tracks} tracks`).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Explorer' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pro', exact: true })).toBeVisible();
    await expectHealthy(page, 'landing page');
  });

  await test.step('the sign-up form explains what is missing', async () => {
    await page.getByRole('link', { name: 'Join free' }).first().click();
    await expect(page).toHaveURL(/\/register$/);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Enter your name')).toBeVisible();
    await expect(page.getByText('Enter your email address')).toBeVisible();
    await expect(page.getByText('Choose a password')).toBeVisible();

    await page.getByLabel('Name').fill(OWNER.name);
    await page.getByLabel('Email').fill('not-an-address');
    await page.getByLabel('Password', { exact: true }).fill('short');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('alert').filter({ hasText: /email/i })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: /8 characters/i })).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  await test.step('signing up opens the welcome wizard', async () => {
    await page.getByLabel('Email').fill(OWNER.email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome, Olive');
  });

  await test.step('the wizard asks for a goal, interests, the business and a pace', async () => {
    await page.getByRole('radio', { name: /Win my first customers/ }).check();
    await page.getByLabel('In your own words').fill('Ten new clients by March');
    await page.getByRole('radio', { name: /Practising/ }).check();
    await expectHealthy(page, 'wizard step 1');
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Which topics pull you in?' })).toBeVisible();
    await page.getByRole('button', { name: LIBRARY.track.title, exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /1 (track )?picked/i })).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Tell us about your business' })).toBeVisible();
    await page.getByLabel('Business or project name').fill('Northside Bike Repair');
    await page.getByLabel('Industry or niche').fill('Bicycle workshop');
    await page.getByLabel('Who you sell to').fill('Commuters who ride every day and cannot be without their bike');
    await page.getByLabel('What you sell').fill('An annual tune-up plan with same-day repairs');
    await page.getByLabel('Stage').selectOption({ label: 'First customers' });
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'How much can you commit to each week?' })).toBeVisible();
    await page.getByRole('radio', { name: /Steady: 3 lessons a week/ }).check();
    await expectHealthy(page, 'wizard step 4');
    await page.getByRole('button', { name: 'Continue' }).click();
  });

  await test.step('the plan is built from the answers', async () => {
    await expect(page.getByRole('heading', { level: 1, name: 'Your starting plan' })).toBeVisible();
    const answers = page.getByRole('list', { name: 'Your answers' });
    await expect(answers).toContainText('win my first customers');
    await expect(answers).toContainText('3 lessons a week');
    await expect(page.getByRole('heading', { name: LIBRARY.track.title })).toBeVisible();
    await expectHealthy(page, 'wizard plan');
    await page.getByRole('button', { name: 'Go to my dashboard' }).click();
  });

  await test.step('the dashboard greets the member and every card renders', async () => {
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Olive');
    for (const heading of ['Start learning', 'From the community', 'Your progress', 'Ask the coach', 'Upcoming events', 'Leaderboard']) {
      await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible();
    }
    await expect(page.getByText('0 of 3 lessons this week')).toBeVisible();
    await expect(page.getByText('Finish setting up your account')).toHaveCount(0);
    await expectHealthy(page, 'home dashboard');
  });

  await test.step('the first account is the admin, on the top plan, with the answers saved', async () => {
    const owner = await app.owner();
    const me = await owner.me();
    expect(me).toMatchObject({ handle: OWNER.handle, role: 'admin', tier: 'elite', onboarded: true, xp: 50 });
    expect(me.settings).toMatchObject({ weeklyGoal: 3, experience: 'intermediate', interests: [LIBRARY.track.id] });
    const profile = await owner.api.get<{ business: Record<string, string> }>('/api/auth/me');
    expect(profile.business).toMatchObject({ businessName: 'Northside Bike Repair', stage: 'first-customers' });
  });

  await test.step('a second visitor who signs up is an ordinary free member, and the address cannot be reused', async () => {
    const second = await app.visitor();
    await second.goto('/register');
    await second.getByLabel('Name').fill('Second Sam');
    await second.getByLabel('Email').fill(OWNER.email);
    await second.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await second.getByRole('button', { name: 'Create account' }).click();
    await expect(second.getByRole('alert').filter({ hasText: /already/i })).toBeVisible();

    await second.getByLabel('Email').fill('second.sam@example.com');
    await second.getByRole('button', { name: 'Create account' }).click();
    await expect(second).toHaveURL(/\/welcome$/);
    await second.getByRole('button', { name: 'Skip to my dashboard' }).click();
    await expect(second).toHaveURL(/\/home$/);
    const { api } = await app.signIn('second.sam@example.com');
    expect(await api.get('/api/auth/me')).toMatchObject({ role: 'member', tier: 'free', onboarded: true });
  });
});

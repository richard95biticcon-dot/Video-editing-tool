/**
 * Settings: the public profile, the theme, the weekly goal, changing the password, signing out and back in.
 */
import { PASSWORD, expect, expectHealthy, test } from '../support/app.ts';

test('a member edits their public profile, and the handle must be free', async ({ app }) => {
  const member = await app.member({ name: 'Pia' });
  const taken = await app.member({ name: 'Tom' });
  const page = await member.page();
  const handle = `pia_${app.tag()}`;

  await page.goto('/settings');
  await expect(page).toHaveURL(/\/settings\/profile$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  const save = page.getByRole('button', { name: 'Save profile' });
  await expect(save).toBeDisabled();

  await page.getByLabel('Handle').fill(taken.handle);
  await save.click();
  await expect(page.getByRole('alert').filter({ hasText: /taken|in use|already/i })).toBeVisible();

  // What is typed is turned into a valid handle as it is typed; one that is too short is refused.
  await page.getByLabel('Handle').fill('No Spaces');
  await expect(page.getByLabel('Handle')).toHaveValue('no_spaces');
  await page.getByLabel('Handle').fill('ab');
  await save.click();
  await expect(page.getByRole('alert').filter({ hasText: /3/ })).toBeVisible();

  await page.getByLabel('Name').fill('Pia Marlow');
  await page.getByLabel('Handle').fill(handle);
  await page.getByRole('textbox', { name: /^Headline/ }).fill('Email marketer for independent bookshops');
  await page.getByRole('textbox', { name: /^Bio/ }).fill('Working on a welcome sequence. Happy to trade teardowns.');
  await save.click();
  await expect(page.getByRole('region', { name: 'Notifications' }).getByRole('status').first()).toBeVisible();
  await expect(save).toBeDisabled();
  await expectHealthy(page, 'profile settings');

  // The profile page, as another member sees it.
  const other = await taken.page();
  await other.goto(`/u/${handle}`);
  await expect(other.getByRole('heading', { level: 1, name: 'Pia Marlow' })).toBeVisible();
  await expect(other.getByText('Email marketer for independent bookshops')).toBeVisible();
  await other.getByRole('tab', { name: 'About' }).click();
  await expect(other.getByRole('tabpanel', { name: 'About' })).toContainText('Happy to trade teardowns.');
  // The old address no longer leads anywhere.
  await other.goto(`/u/${member.handle}`);
  await expect(other.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(other.getByText('Pia Marlow')).toHaveCount(0);
});

test('the dark theme applies at once, survives a reload and follows the account to another browser', async ({ app }) => {
  const member = await app.member({ name: 'Dara' });
  const page = await member.page();
  const html = page.locator('html');

  await page.goto('/settings/appearance');
  await expect(html).toHaveAttribute('data-theme', 'light');
  const lightCanvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await page.getByRole('radio', { name: /^Dark/ }).check();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  const darkCanvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(darkCanvas).not.toBe(lightCanvas);
  await expect.poll(async () => (await member.me()).settings.theme).toBe('dark');
  await expectHealthy(page, 'appearance settings');

  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('radio', { name: /^Dark/ })).toBeChecked();

  // A browser that has never seen this member picks the theme up from the account.
  const elsewhere = await app.signIn(member.email);
  await elsewhere.page.goto('/home');
  await expect(elsewhere.page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('radio', { name: /^Light/ }).check();
  await expect(html).toHaveAttribute('data-theme', 'light');
});

test('the weekly goal set in settings is the goal on the dashboard', async ({ app }) => {
  const member = await app.member({ name: 'Wes' });
  const page = await member.page();
  await page.goto('/settings/learning');
  await page.getByRole('radio', { name: /^Daily: 7 lessons a week/ }).check();
  await page.getByRole('button', { name: 'Save goal' }).click();
  await expect(page.getByRole('button', { name: 'Save goal' })).toBeDisabled();
  await expectHealthy(page, 'learning settings');
  await page.goto('/home');
  await expect(page.getByText('0 of 7 lessons this week')).toBeVisible();
});

test('a member changes their password, signs out, and only the new password lets them back in', async ({ app }) => {
  const member = await app.member({ name: 'Paz' });
  const page = await member.page();
  const newPassword = 'a-much-better-passphrase-42';

  await test.step('the form checks the current password and the repetition', async () => {
    await page.goto('/settings/account');
    await expect(page.getByLabel('Email address')).toHaveValue(member.email);
    const change = page.getByRole('button', { name: 'Change password' });
    await expect(change).toBeDisabled();

    await page.getByLabel('Current password').fill(PASSWORD);
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Repeat the new password').fill('something-else-entirely');
    await change.click();
    await expect(page.getByRole('alert').filter({ hasText: /match|same/i })).toBeVisible();

    await page.getByLabel('Current password').fill('not-my-password');
    await page.getByLabel('Repeat the new password').fill(newPassword);
    await change.click();
    await expect(page.getByRole('alert').filter({ hasText: /current password|incorrect|wrong/i })).toBeVisible();
    await expectHealthy(page, 'account settings');
  });

  await test.step('with the right current password it is changed, and this browser stays signed in', async () => {
    await page.getByLabel('Current password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByRole('region', { name: 'Notifications' }).getByRole('status').first()).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Email address')).toHaveValue(member.email);
  });

  await test.step('signing out returns to the sign-in screen and closes the app', async () => {
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/home');
    await expect(page).toHaveURL(/\/login/);
  });

  await test.step('the old password is refused, the new one opens the dashboard', async () => {
    await page.getByLabel('Email').fill(member.email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert').filter({ hasText: /incorrect|wrong|not match/i })).toBeVisible();

    await page.getByLabel('Password', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Paz');
  });
});

test('signing out from the account menu ends the session, and a deep link survives signing in', async ({ app }) => {
  const member = await app.member({ name: 'Sol' });
  const page = await member.page();

  await page.goto('/home');
  if (app.phone) {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Me', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Me' })).toBeVisible();
    await expectHealthy(page, 'me hub');
    await page.getByRole('button', { name: 'Sign out' }).click();
  } else {
    await page.getByRole('button', { name: `Account menu for ${member.name}` }).click();
    await expect(page.getByRole('menuitem', { name: 'Settings' })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
  }
  await expect(page).toHaveURL(/\/login/);
  expect((await member.api.call('GET', '/api/auth/me')).status).toBe(401);

  // Asking for a page while signed out leads to sign-in, and from there to that page.
  await page.goto('/achievements');
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel('Email').fill(member.email);
  await page.getByLabel('Password', { exact: true }).fill(member.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/achievements$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Achievements' })).toBeVisible();
});

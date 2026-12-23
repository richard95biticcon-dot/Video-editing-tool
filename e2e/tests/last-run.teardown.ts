/**
 * Who may join: the admin switches the community to invitation only and then closes it. Sign-ups by other
 * journeys would be refused while this runs, so it is the last thing each project does.
 */
import { PASSWORD, expect, expectHealthy, test } from '../support/app.ts';

test('the admin makes the community invitation only, then closes it; members keep signing in', async ({ app }) => {
  const owner = await app.owner();
  const existing = await app.member({ name: 'Edda' });
  const code = `JOIN-${app.tag().toUpperCase()}`;
  await owner.api.post('/api/billing/codes', { code, tier: 'free', maxUses: 1, note: 'One seat for the e2e suite' });
  const adminPage = await owner.page();
  const visitor = await app.visitor();
  const email = `ivy.${app.tag()}@example.com`;

  try {
    await test.step('invitation only: the admin chooses it in the console', async () => {
      await adminPage.goto('/admin/settings');
      await adminPage.getByRole('radio', { name: /^Invite only/ }).check();
      await adminPage.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(adminPage.getByRole('region', { name: 'Notifications' }).getByRole('status').first()).toBeVisible();
      expect(await owner.api.get('/api/config')).toMatchObject({ registrationOpen: true, inviteOnly: true });
    });

    await test.step('the landing page and the sign-up form say so, and ask for the code', async () => {
      await visitor.goto('/');
      await visitor.getByRole('link', { name: 'Join with your invite' }).first().click();
      await expect(visitor).toHaveURL(/\/register$/);
      await expect(visitor.getByRole('status').filter({ hasText: 'Invitation only' })).toBeVisible();
      await visitor.getByLabel('Name').fill('Ivy Invited');
      await visitor.getByLabel('Email').fill(email);
      await visitor.getByLabel('Password', { exact: true }).fill(PASSWORD);
      await visitor.getByRole('button', { name: 'Create account' }).click();
      await expect(visitor.getByRole('alert').filter({ hasText: 'Enter the invite code you were given' })).toBeVisible();

      await visitor.getByLabel('Invite code').fill('NOPE-NOPE-NOPE');
      await visitor.getByRole('button', { name: 'Create account' }).click();
      await expect(visitor.getByRole('alert').filter({ hasText: 'A valid invite code is needed to join' })).toBeVisible();
      await expect(visitor).toHaveURL(/\/register$/);
      await expectHealthy(visitor, 'sign-up, invitation only');
    });

    await test.step('with the code the visitor is in; the code was for one person', async () => {
      await visitor.getByLabel('Invite code').fill(code.toLowerCase());
      await visitor.getByRole('button', { name: 'Create account' }).click();
      await expect(visitor).toHaveURL(/\/welcome$/);
      await expect(visitor.getByRole('heading', { level: 1 })).toContainText('Ivy');

      const second = await app.visitor();
      const refused = await second.request.post('/api/auth/register', {
        data: { name: 'Late Larry', email: `larry.${app.tag()}@example.com`, password: PASSWORD, inviteCode: code },
        headers: { 'X-Guild-Client': 'web' },
      });
      expect(refused.status()).toBe(403);
    });

    await test.step('closed: nobody new can join, by the form or by the API', async () => {
      await adminPage.getByRole('radio', { name: /^Closed/ }).check();
      await adminPage.getByRole('button', { name: 'Save', exact: true }).click();
      await expect.poll(async () => (await owner.api.get<{ registrationOpen: boolean }>('/api/config')).registrationOpen).toBe(false);

      const closed = await app.visitor();
      await closed.goto('/register');
      await expect(closed.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(closed.getByRole('button', { name: 'Create account' })).toHaveCount(0);
      await expect(closed.getByRole('main')).toContainText(/closed|not taking new members|not open/i);
      await expectHealthy(closed, 'sign-up, closed');
      const refused = await closed.request.post('/api/auth/register', {
        data: { name: 'Nobody Now', email: `nobody.${app.tag()}@example.com`, password: PASSWORD },
        headers: { 'X-Guild-Client': 'web' },
      });
      expect(refused.status()).toBe(403);

      // The people who are already members sign in as usual.
      await closed.goto('/login');
      await closed.getByLabel('Email').fill(existing.email);
      await closed.getByLabel('Password', { exact: true }).fill(PASSWORD);
      await closed.getByRole('button', { name: 'Sign in' }).click();
      await expect(closed).toHaveURL(/\/home$/);
    });
  } finally {
    // Leave the door as it was found, whatever happened above.
    await owner.api.put('/api/admin/settings/registration', { mode: 'open' });
  }
  expect(await owner.api.get('/api/config')).toMatchObject({ registrationOpen: true, inviteOnly: false });
});

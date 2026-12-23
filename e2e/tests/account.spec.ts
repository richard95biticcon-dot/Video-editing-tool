/**
 * Getting back into an account, leaving for good, the operator's own Terms, and a report that closes when a
 * moderator deletes what it was about. The product sends no email, so each of these runs through a person:
 * an admin issues the reset link, the operator writes the Terms.
 */
import { PASSWORD, expect, expectHealthy, test } from '../support/app.ts';

test('an admin creates a reset link; the member chooses a new password with it and signs in', async ({ app }) => {
  const owner = await app.owner();
  const member = await app.member({ name: 'Lou' });
  const newPassword = 'a-fresh-passphrase-for-lou-7';
  const visitor = await app.visitor();
  let link = '';

  await test.step('the sign-in screen says who issues reset links', async () => {
    await visitor.goto('/login');
    await visitor.getByText('Forgot your password?').click();
    await expect(visitor.getByRole('main')).toContainText(/admin of this community can issue you a one-time reset link/i);
    await expect(visitor.getByRole('main')).toContainText(/does not send email/i);
    await expect(visitor.getByRole('main').getByRole('link', { name: /@/ })).toHaveAttribute('href', /^mailto:/);
    await expectHealthy(visitor, 'sign-in with the help open');
  });

  const adminPage = await owner.page();
  await test.step('the admin creates the link on the member’s page', async () => {
    await adminPage.goto(`/admin/members/${member.id}`);
    await expect(adminPage.getByRole('heading', { name: member.name })).toBeVisible();
    await expect(adminPage.getByRole('heading', { name: 'Sign-in and account' })).toBeVisible();
    await expectHealthy(adminPage, 'admin member page');
    await adminPage.getByRole('button', { name: 'Create password reset link' }).click();
    const dialog = adminPage.getByRole('dialog', { name: `Password reset link for ${member.name}` });
    await expect(dialog).toBeVisible();
    link = await dialog.getByLabel('One-time link').inputValue();
    // An absolute address on this community, the kind that can be pasted into a message.
    expect(link.startsWith(`${app.baseURL}/reset/`), link).toBe(true);
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step('the link opens a form that checks the new password', async () => {
    await visitor.goto(link);
    await expect(visitor.getByRole('heading', { level: 1, name: 'Choose a new password.' })).toBeVisible();
    await expectHealthy(visitor, 'reset page');
    await visitor.getByLabel('New password', { exact: true }).fill('short');
    await visitor.getByRole('button', { name: 'Change password' }).click();
    await expect(visitor.getByRole('alert').filter({ hasText: /8 characters/ })).toBeVisible();
    await visitor.getByLabel('New password', { exact: true }).fill(newPassword);
    await visitor.getByLabel('Repeat the new password').fill('something-else-entirely');
    await visitor.getByRole('button', { name: 'Change password' }).click();
    await expect(visitor.getByRole('alert').filter({ hasText: /not the same/ })).toBeVisible();
  });

  await test.step('choosing the password signs every device out', async () => {
    await visitor.getByLabel('Repeat the new password').fill(newPassword);
    await visitor.getByRole('button', { name: 'Change password' }).click();
    await expect(visitor.getByRole('heading', { name: 'Your password has been changed' })).toBeVisible();
    expect((await member.api.call('GET', '/api/auth/me')).status).toBe(401);
  });

  await test.step('the old password is refused and the new one opens the dashboard', async () => {
    await visitor.getByRole('link', { name: 'Sign in' }).first().click();
    await expect(visitor).toHaveURL(/\/login/);
    await visitor.getByLabel('Email').fill(member.email);
    await visitor.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await visitor.getByRole('button', { name: 'Sign in' }).click();
    await expect(visitor.getByRole('alert').filter({ hasText: /incorrect|wrong|not match/i })).toBeVisible();
    await visitor.getByLabel('Password', { exact: true }).fill(newPassword);
    await visitor.getByRole('button', { name: 'Sign in' }).click();
    await expect(visitor).toHaveURL(/\/home$/);
    await expect(visitor.getByRole('heading', { level: 1 })).toContainText('Lou');
  });

  await test.step('the link worked once, and creating it is in the audit log', async () => {
    const again = await app.visitor();
    await again.goto(link);
    await expect(again.getByRole('heading', { name: 'This reset link no longer works' })).toBeVisible();
    await expectHealthy(again, 'spent reset link');

    await adminPage.goto('/admin/audit');
    await adminPage.getByRole('searchbox', { name: 'Search the log' }).fill(member.handle);
    await expect(adminPage.getByRole('list', { name: 'Audit log, newest first' })).toContainText(/reset link/i);
  });
});

test('an admin corrects a mistyped email address, and the member signs in with the new one', async ({ app }) => {
  const owner = await app.owner();
  const member = await app.member({ name: 'Edie' });
  const corrected = `edie.${app.tag()}@example.com`;
  const page = await owner.page();

  await page.goto(`/admin/members/${member.id}`);
  await page.getByRole('button', { name: 'Change email' }).click();
  const dialog = page.getByRole('dialog', { name: `Change the email address of ${member.name}` });
  await dialog.getByLabel('New email address').fill('not-an-address');
  await dialog.getByRole('button', { name: 'Change email' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  // An address another member signs in with is refused next to the field.
  await dialog.getByLabel('New email address').fill(owner.email);
  await dialog.getByRole('button', { name: 'Change email' }).click();
  await expect(dialog.getByRole('alert').filter({ hasText: /already|in use|taken/i })).toBeVisible();
  await dialog.getByLabel('New email address').fill(corrected);
  await dialog.getByRole('button', { name: 'Change email' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('main').getByText(corrected).first()).toBeVisible();

  const visitor = await app.visitor();
  expect((await visitor.request.post('/api/auth/login', { data: { email: member.email, password: PASSWORD }, headers: { 'X-Guild-Client': 'web' } })).status()).toBe(401);
  await visitor.goto('/login');
  await visitor.getByLabel('Email').fill(corrected);
  await visitor.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await visitor.getByRole('button', { name: 'Sign in' }).click();
  await expect(visitor).toHaveURL(/\/home$/);
});

test('a member closes their account: they are signed out, cannot sign in again, and their name is gone', async ({ app }) => {
  const owner = await app.owner();
  const member = await app.member({ name: 'Quinn' });
  const friend = await app.member({ name: 'Fay' });
  const tag = app.tag();
  const post = await member.api.post<{ id: string }>('/api/posts', { space: 'wins', title: `Leaving note ${tag}`, body: `One last win before I go ${tag}.` });
  const page = await member.page();

  await test.step('the dialog says what is removed and what stays, and asks for the password', async () => {
    await page.goto('/settings/account');
    await page.getByRole('button', { name: 'Close my account' }).click();
    const dialog = page.getByRole('dialog', { name: 'Close your account?' });
    await expect(dialog.getByRole('heading', { name: 'What is removed' })).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'What stays' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Close my account for good' }).click();
    await expect(dialog.getByRole('alert').filter({ hasText: 'Enter your password to confirm' })).toBeVisible();
    await dialog.getByLabel('Your password').fill('not-my-password');
    await dialog.getByRole('button', { name: 'Close my account for good' }).click();
    await expect(dialog.getByRole('alert').filter({ hasText: /password/i })).toBeVisible();
    // A wrong password closes nothing.
    expect((await member.api.call('GET', '/api/auth/me')).status).toBe(200);
  });

  await test.step('with the right password the account is closed and the browser leaves the app', async () => {
    const dialog = page.getByRole('dialog', { name: 'Close your account?' });
    await dialog.getByLabel('Your password').fill(PASSWORD);
    await dialog.getByRole('button', { name: 'Close my account for good' }).click();
    await expect(page).toHaveURL(/\/login/);
    expect((await member.api.call('GET', '/api/auth/me')).status).toBe(401);
    await page.goto('/home');
    await expect(page).toHaveURL(/\/login/);
  });

  await test.step('the old credentials no longer sign in', async () => {
    await page.getByLabel('Email').fill(member.email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  await test.step('other members no longer find the person or their post', async () => {
    const other = await friend.page();
    await other.goto(`/u/${member.handle}`);
    await expect(other.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(other.getByText(member.name)).toHaveCount(0);
    expect((await friend.api.call('GET', `/api/users/${member.handle}`)).status).toBe(404);
    expect((await friend.api.call('GET', `/api/posts/${post.id}`)).status).toBe(404);
    await other.goto('/members');
    await other.getByRole('searchbox').first().fill(member.name);
    await expect(other.getByRole('main').getByText(member.name)).toHaveCount(0);
  });

  await test.step('the team sees a closed record that nobody can act on', async () => {
    const adminPage = await owner.page();
    await adminPage.goto(`/admin/members/${member.id}`);
    await expect(adminPage.getByRole('heading', { name: 'Deleted member' })).toBeVisible();
    await expect(adminPage.getByRole('main')).toContainText('The owner closed this account');
    await expect(adminPage.getByRole('main').getByText('Closed').first()).toBeVisible();
    await expect(adminPage.getByRole('main')).not.toContainText(member.email);
    await expect(adminPage.getByRole('button', { name: 'Create password reset link' })).toHaveCount(0);
    await expectHealthy(adminPage, 'closed member page');
    expect((await owner.api.call('POST', `/api/users/${member.id}/password-reset`)).status).toBeGreaterThanOrEqual(400);
  });
});

test('the operator publishes the Terms: they appear at /terms and in the sign-up line, and can be taken down again', async ({ app }) => {
  const owner = await app.owner();
  const tag = app.tag();
  const page = await owner.page();
  const visitor = await app.visitor();
  const terms = page.getByRole('heading', { name: 'Terms', exact: true }).locator('xpath=ancestor::*[contains(@class, "rounded")][1]');

  try {
    await test.step('the admin writes the Terms and publishes them', async () => {
      await page.goto('/admin/settings');
      await expect(page.getByRole('heading', { name: 'Terms', exact: true })).toBeVisible();
      await page.getByRole('textbox', { name: 'Terms in Markdown' }).fill(`# Who we are\n\nThe house rules of this community, edition ${tag}.\n\n- Be kind\n- No spam`);
      await terms.getByRole('button', { name: 'Publish terms' }).click();
      await expect.poll(async () => (await owner.api.get<{ legal: { terms: boolean } }>('/api/config')).legal.terms).toBe(true);
      await expect(terms).toContainText('Published.');
      await expectHealthy(page, 'admin settings with published Terms');
    });

    await test.step('a visitor reads them at /terms', async () => {
      await visitor.goto('/terms');
      await expect(visitor.getByRole('heading', { level: 1, name: 'Terms of Service' })).toBeVisible();
      await expect(visitor.getByRole('heading', { level: 2, name: 'Who we are' })).toBeVisible();
      await expect(visitor.getByRole('main')).toContainText(`The house rules of this community, edition ${tag}.`);
      await expect(visitor.getByRole('main')).toContainText('Last updated');
      await expect(visitor.getByText('Not published yet')).toHaveCount(0);
      await expectHealthy(visitor, 'published Terms');
    });

    await test.step('the sign-up form names the Terms and links to them', async () => {
      await visitor.goto('/register');
      const link = visitor.getByRole('main').getByRole('link', { name: 'Terms', exact: true });
      await expect(link).toHaveAttribute('href', '/terms');
      await expectHealthy(visitor, 'sign-up with published Terms');
    });
  } finally {
    await owner.api.put('/api/site', { terms: '' });
  }

  await test.step('unpublished again, the page says so and the sign-up line no longer names them', async () => {
    expect((await owner.api.call('GET', '/api/legal/terms')).status).toBe(404);
    await visitor.goto('/terms');
    await expect(visitor.getByRole('heading', { name: 'Not published yet' })).toBeVisible();
    await visitor.goto('/register');
    await expect(visitor.getByRole('button', { name: 'Create account' })).toBeVisible();
    await expect(visitor.getByRole('main').getByRole('link', { name: 'Terms', exact: true })).toHaveCount(0);
  });
});

test('a moderator deletes a reported post in the community, and the report closes by itself', async ({ app }) => {
  const owner = await app.owner();
  const author = await app.member({ name: 'Otto' });
  const reporter = await app.member({ name: 'Rhea' });
  const moderator = await app.member({ name: 'Maud' });
  await owner.api.patch(`/api/admin/members/${moderator.id}/role`, { role: 'moderator' });
  const tag = app.tag();
  const title = `Cheap followers here ${tag}`;
  const post = await author.api.post<{ id: string }>('/api/posts', { space: 'wins', title, body: `Ten thousand followers by Friday ${tag}.` });
  const comment = await author.api.post<{ id: string }>(`/api/posts/${post.id}/comments`, { body: `Link in my profile ${tag}.` });
  await reporter.api.post('/api/reports', { targetType: 'post', targetId: post.id, reason: `Selling followers ${tag}` });
  await reporter.api.post('/api/reports', { targetType: 'comment', targetId: comment.id, reason: `More of the same ${tag}` });
  // The author's post drew a reaction, so there is a notification that points at it.
  await reporter.api.put(`/api/posts/${post.id}/reactions/celebrate`);

  const page = await moderator.page();
  await test.step('both reports wait in the queue', async () => {
    await page.goto('/admin/moderation');
    await expect(page.getByRole('article').filter({ hasText: `Selling followers ${tag}` })).toBeVisible();
    await expect(page.getByRole('article').filter({ hasText: `More of the same ${tag}` })).toBeVisible();
  });

  await test.step('the moderator deletes the post where it stands, not from the queue', async () => {
    await page.goto(`/community/post/${post.id}`);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await page.getByRole('button', { name: 'Post actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Delete/ }).click();
    await expect(page).not.toHaveURL(new RegExp(`/community/post/${post.id}$`));
    expect((await reporter.api.call('GET', `/api/posts/${post.id}`)).status).toBe(404);
  });

  await test.step('the open queue no longer lists them; both are resolved as removed, by the moderator', async () => {
    await page.goto('/admin/moderation');
    await expect(page.getByRole('heading', { level: 1, name: 'Moderation' })).toBeVisible();
    await expect(page.getByRole('article').filter({ hasText: tag })).toHaveCount(0);
    await page.getByLabel('Status').selectOption({ label: 'Resolved' });
    for (const reason of [`Selling followers ${tag}`, `More of the same ${tag}`]) {
      const closed = page.getByRole('article').filter({ hasText: reason });
      await expect(closed).toContainText('The content was removed');
      await expect(closed).toContainText(moderator.name);
    }
    await expectHealthy(page, 'moderation queue, resolved');
  });

  await test.step('nothing in the author’s notifications still leads to the deleted post', async () => {
    const notifications = await author.api.get<{ items: { link: string | null }[] }>('/api/messaging/notifications');
    expect(notifications.items.filter((item) => item.link?.includes(post.id))).toEqual([]);
  });
});

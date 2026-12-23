/**
 * Plans on an installation without a payment provider: the upgrade page is honest that nothing can be bought,
 * and an upgrade code from the admin still changes the plan and opens the library.
 */
import { LIBRARY, PASSWORD, expect, expectHealthy, test } from '../support/app.ts';

test('without a payment provider, the plans are shown but cannot be bought', async ({ app }) => {
  const member = await app.member({ name: 'Uma' });
  const page = await member.page();

  await page.goto('/upgrade');
  await expect(page.getByRole('heading', { level: 1, name: 'Choose your plan' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Plans cannot be bought here yet' })).toBeVisible();
  // The server variables are an admin's concern, not a member's.
  await expect(page.getByText('STRIPE_SECRET_KEY')).toHaveCount(0);

  const pro = page.getByRole('article', { name: 'Pro' });
  await expect(pro.getByRole('button', { name: 'Not available to buy yet' })).toBeDisabled();
  await expect(pro).toContainText('$49');
  await expect(page.getByRole('article', { name: 'Explorer' })).toContainText(/Current plan|Your current plan/);
  await page.getByRole('radio', { name: 'Yearly' }).click();
  await expect(pro).toContainText('$468');
  await expectHealthy(page, 'upgrade');

  await page.getByRole('status').getByRole('link', { name: 'Redeem a code' }).click();
  await expect(page).toHaveURL(/\/settings\/billing/);
  await expect(page.getByRole('status').filter({ hasText: 'Card payments are not switched on here' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your plan' })).toBeVisible();
  await expect(page.getByText('Explorer', { exact: true }).first()).toBeVisible();
  await expectHealthy(page, 'billing settings');

  const checkout = await member.api.call('POST', '/api/billing/checkout', { tier: 'pro', interval: 'month' });
  expect(checkout.status).toBe(503);
  expect(checkout.error?.code).toBe('billing_not_configured');
  expect((await member.api.get<{ features: { billing: boolean } }>('/api/config')).features.billing).toBe(false);
});

test('the admin creates an upgrade code; redeeming it upgrades the member and unlocks a lesson', async ({ app }) => {
  const owner = await app.owner();
  const member = await app.member({ name: 'Quinn' });
  const code = `E2E-${app.tag().toUpperCase()}`;

  await test.step('the admin creates a Pro code that works once', async () => {
    const adminPage = await owner.page();
    await adminPage.goto('/admin/invites');
    await adminPage.getByRole('button', { name: 'New code' }).first().click();
    const dialog = adminPage.getByRole('dialog', { name: 'New code' });
    await dialog.getByRole('textbox', { name: /^Code/ }).fill(code);
    await dialog.getByLabel('What it gives').selectOption({ label: 'The Pro plan' });
    await dialog.getByRole('spinbutton', { name: /^Number of uses/ }).fill('1');
    await dialog.getByRole('textbox', { name: /^Note/ }).fill('For the e2e suite');
    await dialog.getByRole('button', { name: 'Create code' }).click();
    await expect(dialog).toBeHidden();
    await adminPage.getByRole('searchbox', { name: 'Search codes' }).fill(code);
    await expect(adminPage.getByRole('main').getByText(code).first()).toBeVisible();
    await expectHealthy(adminPage, 'admin invites');
  });

  const page = await member.page();
  await test.step('before: the lesson is locked', async () => {
    await page.goto(LIBRARY.pro.path);
    await expect(page.getByRole('heading', { name: /part of Pro/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'The Core Idea' })).toHaveCount(0);
  });

  await test.step('a wrong code is refused next to the field', async () => {
    await page.goto('/settings/billing');
    await page.getByRole('button', { name: 'Redeem code' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Enter your code' })).toBeVisible();
    await page.getByLabel('Code').fill('GUILD-NOPE-NOPE');
    await page.getByRole('button', { name: 'Redeem code' }).click();
    await expect(page.getByRole('alert').filter({ hasText: /not valid|not recogni|does not exist|no such/i })).toBeVisible();
    expect((await member.me()).tier).toBe('free');
  });

  await test.step('the real code, typed in lower case, upgrades the plan', async () => {
    await page.getByLabel('Code').fill(code.toLowerCase());
    await page.getByRole('button', { name: 'Redeem code' }).click();
    await expect(page.getByRole('region', { name: 'Notifications' }).getByRole('status').first()).toBeVisible();
    await expect(page.getByText('Pro', { exact: true }).first()).toBeVisible();
    await expect.poll(async () => (await member.me()).tier).toBe('pro');
    // The plan's AI credits come with it, and the member's ledger says why.
    expect((await member.me()).aiCredits).toBe(600);
    await expectHealthy(page, 'billing settings after redeeming');
  });

  await test.step('after: the same lesson opens, and its quiz can be taken', async () => {
    await page.goto(LIBRARY.pro.path);
    await expect(page.getByRole('heading', { level: 2, name: 'The Core Idea' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /part of Pro/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Check your understanding' })).toBeVisible();
    await page.goto('/notifications');
    await expect(page.getByRole('main').getByText(/Welcome to Pro/).first()).toBeVisible();
  });

  await test.step('the code is used up: it works neither twice nor for someone else', async () => {
    const again = await member.api.call('POST', '/api/billing/redeem', { code });
    expect(again.status).toBeGreaterThanOrEqual(400);
    const someoneElse = await app.member({ name: 'Zed' });
    const late = await someoneElse.api.call('POST', '/api/billing/redeem', { code });
    expect(late.status).toBeGreaterThanOrEqual(400);
    expect((await someoneElse.me()).tier).toBe('free');
  });
});

test('an invite link that carries a plan: the visitor sees the code, signs up and is on that plan from the start', async ({ app }) => {
  const owner = await app.owner();
  const code = `GIFT-${app.tag().toUpperCase()}`;
  await owner.api.post('/api/billing/codes', { code, tier: 'pro', maxUses: 1, note: 'A guest of the e2e suite' });
  const email = `gwen.${app.tag()}@example.com`;

  const page = await app.visitor();
  await page.goto(`/register?invite=${code}`);
  // Anyone may join here, so the code is optional: but the visitor can see what they are joining with.
  await expect(page.getByRole('textbox', { name: /^Invite code/ })).toHaveValue(code);
  await page.getByLabel('Name').fill('Gwen Guest');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByRole('button', { name: 'Skip to my dashboard' }).click();
  await expect(page).toHaveURL(/\/home$/);

  const { api } = await app.signIn(email);
  expect(await api.get('/api/auth/me')).toMatchObject({ tier: 'pro', aiCredits: 600 });
  await page.goto(LIBRARY.pro.path);
  await expect(page.getByRole('heading', { level: 2, name: 'The Core Idea' })).toBeVisible();
  await page.goto('/settings/billing');
  await expect(page.getByText('Pro', { exact: true }).first()).toBeVisible();
});

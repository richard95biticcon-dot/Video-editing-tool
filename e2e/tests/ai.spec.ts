/**
 * The AI coach on an installation where nobody has connected an API key: every entry point says what to do
 * next, nothing can be sent, and the key form checks what is typed before it goes anywhere.
 *
 * No test here reaches the Anthropic API: a key that passes the format check is never submitted.
 */
import { LIBRARY, expect, expectHealthy, test } from '../support/app.ts';

test('with no AI connection, the coach, the tools and the lesson coach each explain what to do', async ({ app }) => {
  const member = await app.member({ name: 'Cleo', tier: 'pro' });
  const page = await member.page();

  await test.step('the coach page', async () => {
    await page.goto('/coach');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Cleo');
    const notice = page.getByRole('status').filter({ hasText: 'AI is not set up yet' });
    await expect(notice).toContainText('connect your own Anthropic API key');
    await expect(notice.getByRole('link', { name: 'Connect your key' })).toHaveAttribute('href', '/settings/ai');
    await expect(page.getByRole('textbox', { name: 'Message the coach' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Send message' })).toBeDisabled();
    await expect(page.getByRole('button', { name: /^Find the weak spot in my offer/ })).toBeDisabled();
    await expectHealthy(page, 'coach');
  });

  await test.step('the tools', async () => {
    await page.goto('/tools');
    await expect(page.getByRole('heading', { level: 1, name: 'AI tools' })).toBeVisible();
    for (const tool of ['Offer Grader', 'Hook Lab', 'Copy Critique', 'Lesson Action Plan']) {
      await expect(page.getByRole('heading', { name: tool, exact: true })).toBeVisible();
    }
    await expectHealthy(page, 'tools');
    await page.getByRole('link', { name: /^Offer Grader/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Offer Grader' })).toBeVisible();
    await page.getByLabel('Your offer').fill('A six-week return-to-running programme with weekly sessions, for runners over 40.');
    await expect(page.getByRole('button', { name: 'Grade my offer' })).toBeDisabled();
    await expect(page.getByRole('region', { name: 'Offer Grader input' }).getByRole('status')).toContainText('AI is not set up yet');
    await expectHealthy(page, 'offer grader');
  });

  await test.step('the coach next to a lesson', async () => {
    await page.goto(LIBRARY.free.path);
    const coach = page.getByRole('region', { name: 'Ask the coach about this lesson' });
    await expect(coach.getByRole('status')).toContainText('AI is not set up yet');
    await expect(coach.getByRole('textbox')).toBeDisabled();
    await expect(coach.getByRole('button', { name: 'Explain it simply' })).toBeDisabled();
  });

  await test.step('the server refuses too, with a reason and without spending credits', async () => {
    const status = await member.api.get<{ available?: boolean; connection?: unknown }>('/api/ai/status');
    expect(JSON.stringify(status)).not.toContain('sk-ant');
    const before = (await member.me()).aiCredits;
    const chat = await member.api.call('POST', '/api/ai/chat', { message: 'Help me with my headline' });
    expect(chat.status).toBe(503);
    expect(chat.error?.code).toBe('ai_not_configured');
    const tool = await member.api.call('POST', '/api/ai/tools/offer-grader/run', { input: { offer: 'A six-week return-to-running programme with weekly sessions.' } });
    expect([400, 503]).toContain(tool.status);
    expect((await member.me()).aiCredits).toBe(before);
    expect((await member.api.get<{ features: { ai: boolean } }>('/api/config')).features.ai).toBe(false);
  });
});

test('the AI tools are part of Pro: a free member is shown both ways in, the plan and their own key', async ({ app }) => {
  const member = await app.member({ name: 'Fred' });
  const page = await member.page();

  await page.goto('/tools');
  await expect(page.getByText('AI tools are part of Pro')).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'See plans' })).toHaveAttribute('href', /\/upgrade/);
  await expect(page.getByRole('main').getByRole('link', { name: 'Connect your key' })).toHaveAttribute('href', '/settings/ai');

  await page.getByRole('link', { name: /^Hook Lab/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Hook Lab' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Upgrade to Pro' })).toContainText('Hook Lab is part of Pro');
  await expect(page.getByRole('button', { name: /hooks|Generate|Find/i })).toHaveCount(0);
  await expectHealthy(page, 'tool page, free member');

  const refused = await member.api.call('POST', '/api/ai/tools/hook-lab/run', { input: { topic: 'Welcome emails', audience: 'Tea drinkers', platform: 'email' } });
  expect(refused.status).toBe(402);
  expect(refused.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });
});

test('the connect-your-own-key form checks the key before sending it anywhere', async ({ app }) => {
  const member = await app.member({ name: 'Kai' });
  const page = await member.page();
  const saves: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/ai/key') && request.method() !== 'GET') saves.push(`${request.method()} ${request.url()}`);
  });

  await page.goto('/settings/ai');
  await expect(page.getByRole('heading', { name: 'AI credits' })).toBeVisible();
  await expect(page.getByText(/^25\s*credits$/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your own API key' })).toBeVisible();
  // The community connection is the admin's business.
  await expect(page.getByRole('heading', { name: 'Community connection' })).toHaveCount(0);

  const field = page.getByLabel('Anthropic API key');
  const connect = page.getByRole('button', { name: 'Connect key' });
  await connect.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Paste your API key' })).toBeVisible();

  await field.fill('my-secret-password');
  await connect.click();
  await expect(page.getByRole('alert').filter({ hasText: 'That does not look like an Anthropic API key' })).toBeVisible();

  await field.fill('sk-ant-short');
  await connect.click();
  await expect(page.getByRole('alert').filter({ hasText: 'That does not look like an Anthropic API key' })).toBeVisible();

  // The field hides what is typed until asked.
  await expect(field).toHaveAttribute('type', 'password');
  expect(saves, 'a malformed key never leaves the browser').toEqual([]);
  await expectHealthy(page, 'AI settings');

  // The server applies the same rule to anyone who skips the form.
  const refused = await member.api.call('PUT', '/api/ai/key', { apiKey: 'my-secret-password' });
  expect(refused.status).toBe(400);
  expect(JSON.stringify(refused.error)).not.toContain('my-secret-password');
});

test('the admin sees the community connection, its model and the credit grant form', async ({ app }) => {
  const owner = await app.owner();
  const page = await owner.page();

  await page.goto('/settings/ai');
  await expect(page.getByRole('heading', { name: 'Community connection' })).toBeVisible();
  await expect(page.getByText('No API key connected')).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Claude Opus 5\.6/ })).toBeChecked();

  // Granting credits to nobody in particular is refused next to the field.
  await page.getByRole('button', { name: 'Grant credits' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();

  // A real grant lands on the member's balance and in their credit history.
  const member = await app.member({ name: 'Gia' });
  await page.getByLabel('Member').fill(member.handle);
  await page.getByLabel('Credits', { exact: true }).fill('40');
  await page.getByRole('textbox', { name: /^Note/ }).fill('Thanks for the teardown');
  await page.getByRole('button', { name: 'Grant credits' }).click();
  await expect.poll(async () => (await member.me()).aiCredits).toBe(65);
  const memberPage = await member.page();
  await memberPage.goto('/settings/ai');
  await expect(memberPage.getByText(/^65\s*credits$/)).toBeVisible();
  await expect(memberPage.getByText('Thanks for the teardown')).toBeVisible();
  await expectHealthy(page, 'AI settings (admin)');
});

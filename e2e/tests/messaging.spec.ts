/**
 * Two members at once: a direct message that arrives while the other person is looking at something else,
 * the reply that comes back, and a notification that lights the bell without a reload.
 */
import { expect, expectHealthy, test } from '../support/app.ts';

test('a Pro member messages another member, who is told at once and replies; both see it live', async ({ app }) => {
  const sender = await app.member({ name: 'Mona', tier: 'pro' });
  const receiver = await app.member({ name: 'Theo' });
  const hello = `Want to swap landing page teardowns ${app.tag()}?`;
  const answer = `Yes. Send yours over ${app.tag()}.`;

  const receiverPage = await receiver.page();
  await receiverPage.goto('/home');
  await expect(receiverPage.getByRole('heading', { level: 1 })).toContainText('Theo');

  const senderPage = await sender.page();
  await test.step('the sender starts from the other member’s profile', async () => {
    await senderPage.goto(`/u/${receiver.handle}`);
    await senderPage.getByRole('main').getByRole('link', { name: /^Message\b/ }).click();
    await expect(senderPage).toHaveURL(/\/messages/);
    const composer = senderPage.getByRole('dialog', { name: 'New message' });
    await expect(composer.getByRole('list', { name: 'Recipients' })).toContainText(receiver.name);
    // An empty message is refused next to the field, not sent.
    await composer.getByRole('button', { name: 'Send' }).click();
    await expect(composer.getByRole('alert')).toBeVisible();
    await expect(senderPage).toHaveURL(/\/messages(\?|$)/);
    await composer.getByRole('textbox', { name: 'Message' }).fill(hello);
    await composer.getByRole('button', { name: 'Send' }).click();
    await expect(senderPage).toHaveURL(/\/messages\/[a-z0-9]+$/);
    await expect(senderPage.getByRole('heading', { level: 1, name: receiver.name })).toBeVisible();
    await expect(senderPage.getByRole('log', { name: 'Messages' })).toContainText(hello);
    await expectHealthy(senderPage, 'conversation');
  });

  await test.step('the receiver is told on the page they happen to be on, without reloading', async () => {
    const toast = receiverPage.getByRole('region', { name: 'Notifications' }).getByRole('status').filter({ hasText: `New message from ${sender.name}` });
    await expect(toast).toContainText(hello);
    expect(await receiver.api.get('/api/messaging/unread')).toMatchObject({ conversations: 1 });
    if (!app.phone) {
      await expect(receiverPage.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /Messages.*1 unread/ })).toBeVisible();
    }
    await toast.getByRole('button', { name: 'Open' }).click();
    await expect(receiverPage).toHaveURL(/\/messages\/[a-z0-9]+$/);
    await expect(receiverPage.getByRole('log', { name: 'Messages' })).toContainText(hello);
  });

  await test.step('a free member can answer a conversation someone else started', async () => {
    await receiverPage.getByRole('textbox', { name: 'Message' }).fill(answer);
    await receiverPage.getByRole('button', { name: 'Send message' }).click();
    await expect(receiverPage.getByRole('log', { name: 'Messages' })).toContainText(answer);
    // Opening the conversation read it.
    await expect.poll(async () => (await receiver.api.get<{ conversations: number }>('/api/messaging/unread')).conversations).toBe(0);
  });

  await test.step('the reply appears in the sender’s open conversation by itself', async () => {
    await expect(senderPage.getByRole('log', { name: 'Messages' })).toContainText(answer);
  });

  await test.step('the conversation list shows the latest message to both', async () => {
    await receiverPage.goto('/messages');
    await expect(receiverPage.getByRole('navigation', { name: 'Conversations' }).getByRole('link', { name: new RegExp(sender.name) })).toContainText('You:');
    await expectHealthy(receiverPage, 'messages');
    await senderPage.goto('/messages');
    await expect(senderPage.getByRole('navigation', { name: 'Conversations' }).getByRole('link', { name: new RegExp(receiver.name) })).toContainText(answer.slice(0, 20));
  });
});

test('starting a conversation is part of Pro, and the composer says so before anything is typed', async ({ app }) => {
  const free = await app.member({ name: 'Faye' });
  const other = await app.member({ name: 'Otto' });
  const page = await free.page();

  await page.goto(`/messages?to=${other.handle}`);
  const composer = page.getByRole('dialog', { name: 'New message' });
  await expect(composer.getByText('Starting a conversation is part of Pro')).toBeVisible();
  await expect(composer.getByRole('button', { name: 'Send' })).toBeDisabled();
  await expect(composer.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', /\/upgrade/);
  const refused = await free.api.call('POST', '/api/messaging/conversations', { handles: [other.handle], body: 'Hello' });
  expect(refused.status).toBe(402);
  expect(refused.error?.code).toBe('upgrade_required');
});

test('a notification lights the bell while the member is on another page, and reading it clears the count', async ({ app }) => {
  const author = await app.member({ name: 'Nell' });
  const fan = await app.member({ name: 'Gus' });
  const title = `First campaign numbers ${app.tag()}`;
  const post = await author.api.post<{ id: string }>('/api/posts', { space: 'wins', title, body: 'Eleven replies from forty emails.' });

  const page = await author.page();
  await page.goto('/learn');
  await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
  const bell = page.getByRole('banner').getByRole(app.phone ? 'link' : 'button', { name: /^Notifications/ });
  const before = (await author.api.get<{ notifications: number }>('/api/messaging/unread')).notifications;

  // Somebody else comments. Nothing on the author's page is clicked or reloaded.
  await fan.api.post(`/api/posts/${post.id}/comments`, { body: 'Which subject line did you use?' });
  await expect(bell).toHaveAccessibleName(new RegExp(`Notifications, ${before + 1} unread`));

  await page.goto('/notifications');
  const item = page.getByRole('main').getByRole('link', { name: new RegExp(`${fan.name}.*commented`) }).or(page.getByRole('main').getByText(new RegExp(`${fan.name}.*commented`)));
  await expect(item.first()).toBeVisible();
  await page.getByRole('button', { name: 'Mark all read' }).click();
  await expect(page.getByRole('banner').getByRole(app.phone ? 'link' : 'button', { name: /^Notifications/ })).toHaveAccessibleName('Notifications');
  await expect.poll(async () => (await author.api.get<{ notifications: number }>('/api/messaging/unread')).notifications).toBe(0);

  await page.getByRole('radio', { name: 'Unread' }).click();
  await expect(page.getByRole('main').getByText(new RegExp(`${fan.name}.*commented`))).toHaveCount(0);
  await expectHealthy(page, 'notifications');
});

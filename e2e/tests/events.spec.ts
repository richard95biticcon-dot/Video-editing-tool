/**
 * Events: the admin schedules one through the form, a member finds it and says they are going, a Pro session
 * stays closed to a free member, and a cancellation reaches the people who had signed up.
 */
import { expect, expectHealthy, test } from '../support/app.ts';

/** A value for a datetime-local field, `days` from now at a fixed hour (the suite runs in UTC). */
function localDateTime(days: number, hour: number): string {
  const date = new Date(Date.now() + days * 86_400_000);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString().slice(0, 16);
}

test('the admin schedules an event and a member replies that they are going', async ({ app }) => {
  const owner = await app.owner();
  const member = await app.member({ name: 'Rosa' });
  const title = `Live offer teardown ${app.tag()}`;
  const adminPage = await owner.page();

  await test.step('the form refuses an event that ends before it starts', async () => {
    await adminPage.goto('/events');
    await adminPage.getByRole('link', { name: 'New event' }).click();
    await expect(adminPage.getByRole('heading', { level: 1, name: 'New event' })).toBeVisible();
    await adminPage.getByRole('button', { name: 'Publish event' }).click();
    await expect(adminPage.getByRole('alert').first()).toBeVisible();

    await adminPage.getByLabel('Title').fill(title);
    await adminPage.getByRole('textbox', { name: /^Description/ }).fill('Bring one offer. We take three apart **live** and rebuild them.');
    await adminPage.getByLabel('Starts').fill(localDateTime(3, 17));
    await adminPage.getByLabel('Ends').fill(localDateTime(3, 16));
    await adminPage.getByRole('button', { name: 'Publish event' }).click();
    await expect(adminPage.getByRole('alert').filter({ hasText: /after|before|end/i }).first()).toBeVisible();
    await expect(adminPage).toHaveURL(/\/events\/new$/);
    await expectHealthy(adminPage, 'new event form');
  });

  await test.step('with a valid time it is published', async () => {
    await adminPage.getByLabel('Ends').fill(localDateTime(3, 18));
    await adminPage.getByLabel('Join link').fill('https://meet.example.com/teardown');
    await adminPage.getByLabel('Seats').fill('2');
    await adminPage.getByRole('button', { name: 'Publish event' }).click();
    await expect(adminPage).toHaveURL(/\/events\/[a-z0-9]{20,}$/);
    await expect(adminPage.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expectHealthy(adminPage, 'event page (host)');
  });

  const page = await member.page();
  await test.step('a member sees it on the dashboard and in the list', async () => {
    await page.goto('/home');
    await expect(page.getByRole('link', { name: new RegExp(title) }).first()).toBeVisible();
    await page.goto('/events');
    await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible();
    // Only the team schedules events.
    await expect(page.getByRole('link', { name: 'New event' })).toHaveCount(0);
    await expectHealthy(page, 'events');
    await page.getByRole('tabpanel', { name: 'Upcoming' }).getByRole('link', { name: new RegExp(title) }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.locator('strong', { hasText: 'live' })).toBeVisible();
  });

  await test.step('replying "going" takes a seat, reveals the join link and offers a calendar file', async () => {
    await expect(page.getByText('2 in total, 2 spots left')).toBeVisible();
    await page.getByRole('button', { name: 'Save my spot' }).click();
    await expect(page.getByText('You are going').first()).toBeVisible();
    await expect(page.getByText('2 in total, 1 spot left')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Attendees' })).toContainText(member.name);
    await expect(page.getByRole('link', { name: 'Open the join link' })).toHaveAttribute('href', 'https://meet.example.com/teardown');

    const calendar = page.getByRole('link', { name: 'Add to calendar' });
    const href = await calendar.getAttribute('href');
    expect(href).toMatch(/calendar\.ics/);
    const file = await member.api.request.get(href as string);
    expect(file.status()).toBe(200);
    expect(file.headers()['content-type']).toContain('text/calendar');
    expect(await file.text()).toContain(`SUMMARY:${title}`);
    await expectHealthy(page, 'event page (member)');
  });

  await test.step('the host sees who is coming', async () => {
    await adminPage.reload();
    await expect(adminPage.getByText(member.name).first()).toBeVisible();
  });

  await test.step('cancelling tells the member who had signed up', async () => {
    const eventId = adminPage.url().split('/').pop() as string;
    await owner.api.post(`/api/messaging/events/${eventId}/cancel`);
    await page.goto('/notifications');
    await expect(page.getByRole('main').getByText(new RegExp(`${title}.*cancel|cancel.*${title}`, 'i')).first()).toBeVisible();
    await page.goto(`/events/${eventId}`);
    await expect(page.getByText(/cancelled/i).first()).toBeVisible();
  });
});

test('a session for Pro members shows a free member the upgrade, and members cannot schedule events', async ({ app }) => {
  const owner = await app.owner();
  const member = await app.member({ name: 'Felix' });
  const title = `Pro roundtable ${app.tag()}`;
  const event = await owner.api.post<{ id: string }>('/api/messaging/events', {
    title,
    description: 'Members only.',
    startsAt: new Date(Date.now() + 5 * 86_400_000).toISOString(),
    endsAt: new Date(Date.now() + 5 * 86_400_000 + 3_600_000).toISOString(),
    joinUrl: 'https://meet.example.com/roundtable',
    minTier: 'pro',
  });

  const page = await member.page();
  await page.goto(`/events/${event.id}`);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.getByRole('link', { name: /See plans|Upgrade|Compare plans/i }).first()).toBeVisible();
  await expect(page.getByText('meet.example.com')).toHaveCount(0);
  const refused = await member.api.call('POST', `/api/messaging/events/${event.id}/rsvp`, { status: 'going' });
  expect(refused.status).toBe(402);

  const forbidden = await member.api.call('POST', '/api/messaging/events', {
    title: 'My own event',
    startsAt: new Date(Date.now() + 86_400_000).toISOString(),
    endsAt: new Date(Date.now() + 90_000_000).toISOString(),
  });
  expect(forbidden.status).toBe(403);
  await page.goto('/events/new');
  await expect(page.getByRole('button', { name: 'Publish event' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

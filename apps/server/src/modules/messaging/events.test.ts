import type { DomainEvents, Page } from '@guild/shared';
import type { CommunityEvent, MessagingMember, Notification } from '@guild/shared/messaging';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type TestApp, type TestMember, createTestApp } from '../../testing.ts';
import { sendEventReminders } from './events.ts';
import messaging from './index.ts';
import { createNotifier } from './notifications.ts';

let t: TestApp;
let moderator: TestMember;
beforeEach(async () => {
  t = createTestApp({ modules: [messaging] });
  moderator = await t.signUp({ role: 'moderator', name: 'Maya Moderator', handle: 'maya' });
});
afterEach(async () => {
  await t.close();
});

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const inMs = (ms: number): string => new Date(Date.now() + ms).toISOString();

const createEvent = async (overrides: Record<string, unknown> = {}): Promise<CommunityEvent> => {
  const res = await moderator.post<CommunityEvent>('/api/messaging/events', {
    title: 'Live offer teardown',
    description: 'Bring an **offer** to work on.',
    startsAt: inMs(3 * DAY),
    endsAt: inMs(3 * DAY + HOUR),
    joinUrl: 'https://meet.example.com/teardown',
    ...overrides,
  });
  expect(res.status, JSON.stringify(res.error)).toBe(201);
  return res.data;
};

/** Moves an event in time directly, the way the clock would. */
const moveEvent = (id: string, startsInMs: number, durationMs = HOUR): void => {
  t.ctx.db.run('UPDATE messaging_events SET starts_at = ?, ends_at = ? WHERE id = ?', inMs(startsInMs), inMs(startsInMs + durationMs), id);
};

const notificationsOf = async (member: TestMember): Promise<Notification[]> =>
  (await member.get<Page<Notification>>('/api/messaging/notifications')).data.items;

describe('the event editor', () => {
  it('lets moderators and admins create, edit and cancel events', async () => {
    const admin = await t.signUp({ role: 'admin' });
    const host = await t.signUp({ name: 'Hana Host', handle: 'hana' });

    const event = await createEvent({ hostHandle: 'hana', minTier: 'pro', capacity: 20 });
    expect(event).toMatchObject({
      title: 'Live offer teardown',
      description: 'Bring an **offer** to work on.',
      status: 'scheduled',
      host: { id: host.id, name: 'Hana Host' },
      minTier: 'pro',
      capacity: 20,
      attendeeCount: 0,
      spotsLeft: 20,
      attending: false,
      canManage: true,
      joinUrl: 'https://meet.example.com/teardown',
    });

    // Without a host the creator hosts; without a link there is none to show.
    const plain = await createEvent({ joinUrl: undefined, title: 'Office hours' });
    expect(plain).toMatchObject({ host: { id: moderator.id }, minTier: 'free', capacity: null, spotsLeft: null, hasJoinUrl: false, joinUrl: null });

    const edited = await admin.patch<CommunityEvent>(`/api/messaging/events/${event.id}`, { title: 'Offer teardown, live', capacity: null, joinUrl: '' });
    expect(edited.data).toMatchObject({ title: 'Offer teardown, live', capacity: null, hasJoinUrl: false, minTier: 'pro', host: { id: host.id } });
    // Fields that were not sent keep their value.
    expect(edited.data.description).toBe('Bring an **offer** to work on.');
    expect(edited.data.startsAt).toBe(event.startsAt);

    const cancelled = await admin.post<CommunityEvent>(`/api/messaging/events/${event.id}/cancel`);
    expect(cancelled.data).toMatchObject({ status: 'cancelled', joinUrl: null, calendarPath: null });
    expect((await admin.patch(`/api/messaging/events/${event.id}`, { title: 'Back on?' })).status).toBe(409);
    // Cancelling twice is harmless.
    expect((await admin.post(`/api/messaging/events/${event.id}/cancel`)).status).toBe(200);
  });

  it('is closed to members and visitors', async () => {
    const member = await t.signUp({ tier: 'elite' });
    const event = await createEvent();
    const input = { title: 'My own event', startsAt: inMs(DAY), endsAt: inMs(DAY + HOUR) };

    expect((await member.post('/api/messaging/events', input)).status).toBe(403);
    expect((await member.patch(`/api/messaging/events/${event.id}`, { title: 'Hijacked' })).status).toBe(403);
    expect((await member.post(`/api/messaging/events/${event.id}/cancel`)).status).toBe(403);
    expect((await t.anon.post('/api/messaging/events', input)).status).toBe(401);
    expect((await t.anon.patch(`/api/messaging/events/${event.id}`, { title: 'Hijacked' })).status).toBe(401);
    expect((await t.anon.post(`/api/messaging/events/${event.id}/cancel`)).status).toBe(401);

    expect((await member.get<CommunityEvent>(`/api/messaging/events/${event.id}`)).data).toMatchObject({ title: 'Live offer teardown', canManage: false });
  });

  it('validates what moderators enter', async () => {
    const base = { title: 'Live offer teardown', startsAt: inMs(DAY), endsAt: inMs(DAY + HOUR) };
    const post = (overrides: Record<string, unknown>) => moderator.post('/api/messaging/events', { ...base, ...overrides });
    const pathsOf = (details: unknown): string[] => (details as { path: string[] }[]).map((issue) => issue.path.join('.'));

    const backwards = await post({ endsAt: inMs(DAY - HOUR) });
    expect(backwards.status).toBe(400);
    expect(backwards.error?.details).toEqual([expect.objectContaining({ path: ['endsAt'], message: 'The end must be after the start' })]);

    const several = await post({ title: 'x', joinUrl: 'javascript:alert(1)', capacity: 0, minTier: 'platinum', startsAt: 'tomorrow' });
    expect(several.status).toBe(400);
    expect(pathsOf(several.error?.details).sort()).toEqual(['capacity', 'joinUrl', 'minTier', 'startsAt', 'title']);

    expect(pathsOf((await post({ startsAt: inMs(-2 * DAY), endsAt: inMs(-DAY) })).error?.details)).toEqual(['endsAt']);
    expect(pathsOf((await post({ endsAt: inMs(30 * DAY) })).error?.details)).toEqual(['endsAt']);
    expect(pathsOf((await post({ hostHandle: 'nobody_here' })).error?.details)).toEqual(['hostHandle']);

    const event = await createEvent();
    expect((await moderator.patch(`/api/messaging/events/${event.id}`, { endsAt: inMs(DAY) })).status).toBe(400);
    expect((await moderator.patch('/api/messaging/events/nope', { title: 'Nothing here' })).status).toBe(404);
  });
});

describe('listing events', () => {
  it('separates upcoming and past events and pages through them', async () => {
    const member = await t.signUp();
    const soon = await createEvent({ title: 'Soon' });
    const later = await createEvent({ title: 'Later', startsAt: inMs(10 * DAY), endsAt: inMs(10 * DAY + HOUR) });
    const live = await createEvent({ title: 'Live now' });
    const lastWeek = await createEvent({ title: 'Last week' });
    const lastMonth = await createEvent({ title: 'Last month' });
    moveEvent(live.id, -HOUR / 2);
    moveEvent(lastWeek.id, -7 * DAY);
    moveEvent(lastMonth.id, -30 * DAY);

    const upcoming = await member.get<Page<CommunityEvent>>('/api/messaging/events');
    expect(upcoming.data.items.map((e) => e.title)).toEqual(['Live now', 'Soon', 'Later']);
    const past = await member.get<Page<CommunityEvent>>('/api/messaging/events', { query: { when: 'past' } });
    expect(past.data.items.map((e) => e.title)).toEqual(['Last week', 'Last month']);

    const first = await member.get<Page<CommunityEvent>>('/api/messaging/events', { query: { limit: 2 } });
    expect(first.data.items.map((e) => e.id)).toEqual([live.id, soon.id]);
    const second = await member.get<Page<CommunityEvent>>('/api/messaging/events', { query: { limit: 2, cursor: first.data.nextCursor ?? undefined } });
    expect(second.data.items.map((e) => e.id)).toEqual([later.id]);
    expect(second.data.nextCursor).toBeNull();

    expect((await t.anon.get('/api/messaging/events')).status).toBe(401);
    expect((await member.get('/api/messaging/events/nope')).status).toBe(404);
    expect(t.ctx.stats.collect().messaging).toMatchObject({ upcomingEvents: 3, rsvps: 0 });
  });
});

describe('RSVP', () => {
  it('saves and releases a spot, emits event.rsvp and lists the attendees', async () => {
    const ada = await t.signUp({ name: 'Ada' });
    const grace = await t.signUp({ name: 'Grace' });
    const event = await createEvent();
    const emitted: DomainEvents['event.rsvp'][] = [];
    t.ctx.bus.on('event.rsvp', (payload) => void emitted.push(payload));

    const going = await ada.post<CommunityEvent>(`/api/messaging/events/${event.id}/rsvp`);
    expect(going.status).toBe(201);
    expect(going.data).toMatchObject({ attending: true, attendeeCount: 1 });
    // Saying yes twice changes nothing and announces nothing.
    expect((await ada.post(`/api/messaging/events/${event.id}/rsvp`)).status).toBe(200);
    await grace.post(`/api/messaging/events/${event.id}/rsvp`);
    expect(emitted).toEqual([
      { userId: ada.id, eventId: event.id },
      { userId: grace.id, eventId: event.id },
    ]);

    const attendees = await ada.get<Page<MessagingMember>>(`/api/messaging/events/${event.id}/attendees`, { query: { limit: 1 } });
    expect(attendees.data.items).toHaveLength(1);
    const rest = await ada.get<Page<MessagingMember>>(`/api/messaging/events/${event.id}/attendees`, {
      query: { limit: 1, cursor: attendees.data.nextCursor ?? undefined },
    });
    expect([...attendees.data.items, ...rest.data.items].map((m) => m.name).sort()).toEqual(['Ada', 'Grace']);
    expect(rest.data.nextCursor).toBeNull();
    expect((await grace.get<CommunityEvent>(`/api/messaging/events/${event.id}`)).data.attendeesPreview.map((m) => m.name).sort()).toEqual(['Ada', 'Grace']);

    const left = await ada.delete<CommunityEvent>(`/api/messaging/events/${event.id}/rsvp`);
    expect(left.data).toMatchObject({ attending: false, attendeeCount: 1 });
    expect((await t.anon.post(`/api/messaging/events/${event.id}/rsvp`)).status).toBe(401);
    expect((await t.anon.get(`/api/messaging/events/${event.id}/attendees`)).status).toBe(401);
  });

  it('keeps events for paying members behind their tier, link included', async () => {
    const free = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });
    const event = await createEvent({ minTier: 'pro' });

    const locked = await free.get<CommunityEvent>(`/api/messaging/events/${event.id}`);
    expect(locked.data).toMatchObject({ canAttend: false, hasJoinUrl: true, joinUrl: null, calendarPath: null });
    const refused = await free.post(`/api/messaging/events/${event.id}/rsvp`);
    expect(refused.status).toBe(402);
    expect(refused.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });
    expect((await free.raw('GET', `/api/messaging/events/${event.id}/calendar.ics`)).status).toBe(402);
    // The list does not leak the link either.
    const listed = await free.get<Page<CommunityEvent>>('/api/messaging/events');
    expect(JSON.stringify(listed.body)).not.toContain('meet.example.com');

    expect((await pro.get<CommunityEvent>(`/api/messaging/events/${event.id}`)).data).toMatchObject({
      canAttend: true,
      joinUrl: 'https://meet.example.com/teardown',
    });
    expect((await pro.post(`/api/messaging/events/${event.id}/rsvp`)).status).toBe(201);
  });

  it('enforces capacity and shows the link of a limited event only to members with a spot', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const event = await createEvent({ capacity: 1 });

    expect((await ada.get<CommunityEvent>(`/api/messaging/events/${event.id}`)).data).toMatchObject({ joinUrl: null, spotsLeft: 1 });
    const going = await ada.post<CommunityEvent>(`/api/messaging/events/${event.id}/rsvp`);
    expect(going.data).toMatchObject({ joinUrl: 'https://meet.example.com/teardown', spotsLeft: 0 });

    const full = await grace.post(`/api/messaging/events/${event.id}/rsvp`);
    expect(full.status).toBe(409);
    expect(full.error?.message).toBe('This event is full.');
    expect((await grace.get<CommunityEvent>(`/api/messaging/events/${event.id}`)).data.joinUrl).toBeNull();

    // Capacity cannot drop below the spots already taken.
    await moderator.patch(`/api/messaging/events/${event.id}`, { capacity: 3 });
    await grace.post(`/api/messaging/events/${event.id}/rsvp`);
    const shrink = await moderator.patch(`/api/messaging/events/${event.id}`, { capacity: 1 });
    expect(shrink.status).toBe(409);
    expect(shrink.error).toMatchObject({ code: 'conflict', details: { field: 'capacity' } });
  });

  it('gives back the seat of a member who closes their account, and keeps the record of events that are over', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const upcoming = await createEvent({ capacity: 1 });
    const over = await createEvent();
    await ada.post(`/api/messaging/events/${upcoming.id}/rsvp`);
    await ada.post(`/api/messaging/events/${over.id}/rsvp`);
    moveEvent(over.id, -2 * DAY);
    expect((await grace.post(`/api/messaging/events/${upcoming.id}/rsvp`)).status).toBe(409);

    t.ctx.users.close(ada.id);
    await t.settled();

    expect((await grace.get<CommunityEvent>(`/api/messaging/events/${upcoming.id}`)).data).toMatchObject({ attendeeCount: 0, spotsLeft: 1 });
    expect((await grace.post(`/api/messaging/events/${upcoming.id}/rsvp`)).status).toBe(201);
    expect((await grace.get<Page<MessagingMember>>(`/api/messaging/events/${upcoming.id}/attendees`)).data.items.map((member) => member.id)).toEqual([grace.id]);
    expect((await grace.get<CommunityEvent>(`/api/messaging/events/${over.id}`)).data.attendeeCount).toBe(1);
  });

  it('refuses events that ended or were cancelled', async () => {
    const ada = await t.signUp();
    const over = await createEvent();
    moveEvent(over.id, -2 * DAY);
    expect((await ada.post(`/api/messaging/events/${over.id}/rsvp`)).status).toBe(409);
    expect((await moderator.post(`/api/messaging/events/${over.id}/cancel`)).status).toBe(409);

    const cancelled = await createEvent();
    await moderator.post(`/api/messaging/events/${cancelled.id}/cancel`);
    const refused = await ada.post(`/api/messaging/events/${cancelled.id}/rsvp`);
    expect(refused.status).toBe(409);
    expect(refused.error?.message).toBe('This event was cancelled.');
  });
});

describe('the calendar file', () => {
  it('downloads a valid .ics with the session or with the signed link', async () => {
    const ada = await t.signUp();
    const event = await createEvent({ title: 'Pricing, positioning; and "proof"', description: 'Line one\nLine two' });

    const res = await ada.raw('GET', `/api/messaging/events/${event.id}/calendar.ics`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/calendar; charset=utf-8');
    expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="pricing-positioning-and-proof.ics"');
    const ics = await res.text();
    const unfolded = ics.replace(/\r\n /g, '');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true);
    expect(ics.split('\r\n').every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
    expect(unfolded).toContain(`UID:event-${event.id}@localhost`);
    expect(unfolded).toContain('SUMMARY:Pricing\\, positioning\\; and "proof"');
    expect(unfolded).toContain(`DTSTART:${event.startsAt.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}`);
    expect(unfolded).toContain('DESCRIPTION:Line one\\nLine two\\n\\nJoin: https://meet.example.com/teardown');
    expect(unfolded).toContain('LOCATION:https://meet.example.com/teardown');
    expect(unfolded).toContain(`URL:http://localhost/events/${event.id}`);
    expect(unfolded).toContain('STATUS:CONFIRMED');

    // The signed link works without a session: a native shell hands it to the system calendar.
    const detail = await ada.get<CommunityEvent>(`/api/messaging/events/${event.id}`);
    const path = detail.data.calendarPath;
    expect(path).toMatch(new RegExp(`^/messaging/events/${event.id}/calendar\\.ics\\?member=${ada.id}&sig=`));
    const signed = await t.anon.raw('GET', `/api${path}`);
    expect(signed.status).toBe(200);
    expect(await signed.text()).toContain('BEGIN:VEVENT');

    // A signature belongs to one member and one event.
    const other = await createEvent({ title: 'Another event' });
    expect((await t.anon.raw('GET', `/api${path?.replace(event.id, other.id)}`)).status).toBe(403);
    expect((await t.anon.raw('GET', `/api${path?.replace(ada.id, moderator.id)}`)).status).toBe(403);
    expect((await t.anon.raw('GET', `/api/messaging/events/${event.id}/calendar.ics`)).status).toBe(401);

    ada.update({ status: 'suspended' });
    expect((await t.anon.raw('GET', `/api${path}`)).status).toBe(401);
  });

  it('leaves the join link out for members without a spot at a limited event', async () => {
    const ada = await t.signUp();
    const event = await createEvent({ capacity: 5 });
    const before = await (await ada.raw('GET', `/api/messaging/events/${event.id}/calendar.ics`)).text();
    expect(before).not.toContain('meet.example.com');
    await ada.post(`/api/messaging/events/${event.id}/rsvp`);
    const after = await (await ada.raw('GET', `/api/messaging/events/${event.id}/calendar.ics`)).text();
    expect(after.replace(/\r\n /g, '')).toContain('LOCATION:https://meet.example.com/teardown');
  });
});

describe('event notifications', () => {
  it('reminds attendees a day and an hour before, once', async () => {
    const ada = await t.signUp();
    const bystander = await t.signUp();
    const event = await createEvent({ title: 'Teardown' });
    await ada.post(`/api/messaging/events/${event.id}/rsvp`);
    const notifier = createNotifier(t.ctx);

    // Three days out: nothing is due.
    expect(sendEventReminders(t.ctx, notifier)).toBe(0);

    moveEvent(event.id, 20 * HOUR);
    expect(sendEventReminders(t.ctx, notifier)).toBe(1);
    expect(sendEventReminders(t.ctx, notifier)).toBe(0);
    expect((await notificationsOf(ada)).map((n) => [n.type, n.title, n.link])).toEqual([['event', 'Coming up: Teardown', `/events/${event.id}`]]);

    moveEvent(event.id, HOUR / 2);
    expect(sendEventReminders(t.ctx, notifier)).toBe(1);
    expect(sendEventReminders(t.ctx, notifier)).toBe(0);
    expect((await notificationsOf(ada)).map((n) => n.title)).toEqual(['Starting soon: Teardown', 'Coming up: Teardown']);
    expect(await notificationsOf(bystander)).toEqual([]);
  });

  it('sends only the "starting soon" reminder for an event created at the last minute, and none once cancelled', async () => {
    const ada = await t.signUp();
    const lastMinute = await createEvent({ title: 'Pop-up session', startsAt: inMs(HOUR / 2), endsAt: inMs(2 * HOUR) });
    const cancelled = await createEvent({ title: 'Never mind', startsAt: inMs(HOUR / 2), endsAt: inMs(2 * HOUR) });
    await ada.post(`/api/messaging/events/${lastMinute.id}/rsvp`);
    await ada.post(`/api/messaging/events/${cancelled.id}/rsvp`);
    await moderator.post(`/api/messaging/events/${cancelled.id}/cancel`);

    const notifier = createNotifier(t.ctx);
    expect(sendEventReminders(t.ctx, notifier)).toBe(1);
    expect(sendEventReminders(t.ctx, notifier)).toBe(0);
    expect((await notificationsOf(ada)).map((n) => n.title)).toEqual(['Starting soon: Pop-up session', 'Never mind was cancelled']);
  });

  it('tells attendees when an event moves or is cancelled, and reminds them again for the new time', async () => {
    const ada = await t.signUp();
    const event = await createEvent({ title: 'Teardown', startsAt: inMs(20 * HOUR), endsAt: inMs(21 * HOUR) });
    await ada.post(`/api/messaging/events/${event.id}/rsvp`);
    await moderator.post(`/api/messaging/events/${event.id}/rsvp`);
    const notifier = createNotifier(t.ctx);
    expect(sendEventReminders(t.ctx, notifier)).toBe(2);

    // A change of title alone is not worth a notification.
    await moderator.patch(`/api/messaging/events/${event.id}`, { title: 'Offer teardown' });
    expect((await notificationsOf(ada)).map((n) => n.title)).toEqual(['Coming up: Offer teardown']);

    await moderator.patch(`/api/messaging/events/${event.id}`, { startsAt: inMs(22 * HOUR), endsAt: inMs(23 * HOUR) });
    expect((await notificationsOf(ada))[0]).toMatchObject({ type: 'event', title: 'Offer teardown has a new time', link: `/events/${event.id}` });
    // The moderator moved it themself: no notification about their own action.
    expect((await notificationsOf(moderator)).map((n) => n.title)).toEqual(['Coming up: Offer teardown']);
    // The new time gets its own reminder.
    expect(sendEventReminders(t.ctx, notifier)).toBe(2);
    expect(sendEventReminders(t.ctx, notifier)).toBe(0);

    const cancelled = await moderator.post<CommunityEvent>(`/api/messaging/events/${event.id}/cancel`);
    expect(cancelled.data).toMatchObject({ status: 'cancelled', attendeeCount: 0, attending: false });
    expect((await notificationsOf(ada))[0]).toMatchObject({ title: 'Offer teardown was cancelled' });
    expect(sendEventReminders(t.ctx, notifier)).toBe(0);
  });
});

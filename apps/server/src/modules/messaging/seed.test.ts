import type { Page } from '@guild/shared';
import type { CommunityEvent, Conversation, Message, Notification, UnreadCounts } from '@guild/shared/messaging';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { type TestApp, type TestMember, createTestApp } from '../../testing.ts';
import { sendEventReminders } from './events.ts';
import messaging from './index.ts';
import { createNotifier } from './notifications.ts';

let t: TestApp;
beforeEach(() => {
  t = createTestApp({ modules: [messaging] });
});
afterEach(async () => {
  await t.close();
});

/** The demo members `npm run seed` creates before it calls the modules (apps/server/src/seed.ts). */
const DEMO_HANDLES = ['demo_admin', 'maya_okafor', 'leo_brandt', 'priya_raman', 'sam_whitfield', 'jo_castellano'];

async function demoMembers(): Promise<Map<string, TestMember>> {
  const members = new Map<string, TestMember>();
  for (const handle of DEMO_HANDLES) {
    members.set(handle, await t.signUp({ handle, name: handle.replace('_', ' '), tier: handle === 'leo_brandt' ? 'pro' : 'free' }));
  }
  return members;
}

const counts = (): Record<string, number> =>
  Object.fromEntries(
    ['messaging_conversations', 'messaging_messages', 'messaging_participants', 'messaging_notifications', 'messaging_events', 'messaging_event_rsvps'].map(
      (table) => [table, t.ctx.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)?.n ?? 0],
    ),
  );

it('fills a fresh install with demo conversations, notifications and events, and is safe to run twice', async () => {
  const members = await demoMembers();
  await messaging.seed?.(t.ctx);
  const first = counts();
  expect(first).toMatchObject({ messaging_conversations: 3, messaging_events: 5 });
  expect(first.messaging_messages).toBeGreaterThan(8);
  expect(first.messaging_notifications).toBeGreaterThan(6);

  await messaging.seed?.(t.ctx);
  expect(counts()).toEqual(first);

  const leo = members.get('leo_brandt') as TestMember;
  const inbox = await leo.get<Page<Conversation>>('/api/messaging/conversations');
  expect(inbox.data.items.map((c) => c.kind).sort()).toEqual(['direct', 'group']);
  // The latest message of each seeded conversation is waiting to be read.
  expect((await leo.get<UnreadCounts>('/api/messaging/unread')).data).toMatchObject({ conversations: 2 });
  const direct = inbox.data.items.find((c) => c.kind === 'direct');
  const thread = await leo.get<Page<Message>>(`/api/messaging/conversations/${direct?.id}/messages`);
  const times = thread.data.items.map((m) => m.createdAt);
  expect(times).toEqual([...times].sort().reverse());

  const upcoming = await leo.get<Page<CommunityEvent>>('/api/messaging/events');
  const past = await leo.get<Page<CommunityEvent>>('/api/messaging/events', { query: { when: 'past' } });
  expect(upcoming.data.items).toHaveLength(3);
  expect(past.data.items).toHaveLength(2);
  // Demo content says that it is demo content.
  for (const event of [...upcoming.data.items, ...past.data.items]) {
    expect(event.title.startsWith('Demo event:')).toBe(true);
    expect(event.description).toContain('demo event created by the seed command');
  }
  expect(upcoming.data.items[0]).toMatchObject({ attending: true, host: { handle: 'maya_okafor' } });

  const notifications = await leo.get<Page<Notification>>('/api/messaging/notifications');
  expect(notifications.data.items.map((n) => n.type).sort()).toEqual(['announcement', 'comment', 'follow']);

  // The first demo event is inside the reminder window: the running server sends real reminders for it.
  expect(sendEventReminders(t.ctx, createNotifier(t.ctx))).toBe(3);
});

it('does nothing harmful when the demo members are missing', async () => {
  await t.signUp();
  await messaging.seed?.(t.ctx);
  expect(counts()).toMatchObject({ messaging_conversations: 0, messaging_events: 0, messaging_notifications: 0 });
});

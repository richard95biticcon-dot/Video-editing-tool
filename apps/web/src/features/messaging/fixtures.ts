import type { Page } from '@guild/shared';
import type { CommunityEvent, Conversation, Message, MessagingMember, Notification } from '@guild/shared/messaging';

/** Builders for this feature's tests. Every one returns a complete object; override what the test is about. */

export function makeMember(overrides: Partial<MessagingMember> = {}): MessagingMember {
  return { id: 'u_grace', handle: 'grace', name: 'Grace Hopper', headline: 'Compiler person', avatarUrl: null, role: 'member', tier: 'free', ...overrides };
}

export function makeMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: 'm1',
    conversationId: 'c1',
    sender: makeMember(),
    body: 'Hello there',
    deleted: false,
    createdAt: '2026-03-04T10:00:00.000Z',
    ...overrides,
  };
}

export function makeConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: 'c1',
    kind: 'direct',
    title: 'Grace Hopper',
    customTitle: '',
    participants: [{ ...makeMember(), lastReadMessageId: null }],
    lastMessage: makeMessage(),
    unreadCount: 0,
    lastReadMessageId: 'm1',
    muted: false,
    canReply: true,
    replyBlockedReason: null,
    blockedByMe: false,
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-04T10:00:00.000Z',
    ...overrides,
  };
}

export function makeNotification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: 'n1',
    type: 'comment',
    title: 'Grace Hopper commented on your post',
    body: '',
    link: '/community/post/p1',
    actor: makeMember(),
    actorCount: 1,
    read: false,
    createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    ...overrides,
  };
}

const HOUR = 60 * 60_000;

export function makeEvent(overrides: Partial<CommunityEvent> = {}): CommunityEvent {
  const start = Date.now() + 72 * HOUR;
  return {
    id: 'e1',
    title: 'Live offer teardown',
    description: 'Bring an **offer** to work on.',
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + HOUR).toISOString(),
    status: 'scheduled',
    host: makeMember({ id: 'u_maya', handle: 'maya', name: 'Maya Okafor', role: 'moderator' }),
    minTier: 'free',
    capacity: null,
    attendeeCount: 2,
    spotsLeft: null,
    attending: false,
    canAttend: true,
    canManage: false,
    hasJoinUrl: true,
    joinUrl: 'https://meet.example.com/teardown',
    calendarPath: '/messaging/events/e1/calendar.ics?member=u_test&sig=abc',
    attendeesPreview: [makeMember(), makeMember({ id: 'u_joan', handle: 'joan', name: 'Joan Clarke' })],
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
    ...overrides,
  };
}

export function pageOf<T>(items: T[], nextCursor: string | null = null): Page<T> {
  return { items, nextCursor };
}

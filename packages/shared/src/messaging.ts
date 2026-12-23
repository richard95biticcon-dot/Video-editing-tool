// Contracts of the messaging slice: direct messages, notifications and community events.
// Imported as '@guild/shared/messaging' by the server module and the web feature.
//
//   Direct messages   /api/messaging/conversations, /api/messaging/members, /api/messaging/blocks
//   Notifications     /api/messaging/notifications
//   Events            /api/messaging/events
//   Badges            GET /api/messaging/unread -> UnreadCounts
import { z } from 'zod';
import { HandleSchema, TIERS, type Role, type Tier } from './core.ts';

// ---------------------------------------------------------------------------
// Members, as they appear next to a message, a notification or an event
// ---------------------------------------------------------------------------

/** The few public fields the messaging screens need about a member. */
export interface MessagingMember {
  id: string;
  handle: string;
  name: string;
  headline: string;
  avatarUrl: string | null;
  role: Role;
  tier: Tier;
}

/** Shared by every cursor-paginated list of this slice: `?limit=20&cursor=...`. */
const pageFields = {
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(500).optional(),
};

// ---------------------------------------------------------------------------
// Direct messages
// ---------------------------------------------------------------------------

export const MESSAGE_MAX_LENGTH = 4000;
/** A group conversation holds at most this many members, the person who started it included. */
export const GROUP_MAX_MEMBERS = 8;
export const GROUP_TITLE_MAX_LENGTH = 80;
/** Starting a new conversation needs this tier (the team is exempt). Replying is open to everyone. */
export const START_CONVERSATION_TIER: Tier = 'pro';

export const MessageBodySchema = z
  .string()
  .trim()
  .min(1, 'Write a message first')
  .max(MESSAGE_MAX_LENGTH, `Keep a message under ${MESSAGE_MAX_LENGTH.toLocaleString('en-US')} characters`);

const GroupTitleSchema = z.string().trim().max(GROUP_TITLE_MAX_LENGTH, `Use ${GROUP_TITLE_MAX_LENGTH} characters or fewer`);

/** POST /api/messaging/conversations — one handle starts (or continues) a direct conversation, several start a group. */
export const StartConversationSchema = z.object({
  handles: z
    .array(HandleSchema)
    .min(1, 'Choose who to message')
    .max(GROUP_MAX_MEMBERS - 1, `A group can have up to ${GROUP_MAX_MEMBERS} members`),
  /** only used for groups */
  title: GroupTitleSchema.optional(),
  body: MessageBodySchema,
});
export type StartConversationInput = z.infer<typeof StartConversationSchema>;

/** POST /api/messaging/conversations/:id/messages */
export const SendMessageSchema = z.object({ body: MessageBodySchema });
export type SendMessageInput = z.infer<typeof SendMessageSchema>;

/** PATCH /api/messaging/conversations/:id — `title` renames a group, `muted` silences it for the caller only. */
export const UpdateConversationSchema = z.object({
  title: GroupTitleSchema.optional(),
  muted: z.boolean().optional(),
});
export type UpdateConversationInput = z.infer<typeof UpdateConversationSchema>;

/** GET /api/messaging/conversations and GET /api/messaging/conversations/:id/messages */
export const MessagingPageQuerySchema = z.object(pageFields);
export type MessagingPageQuery = z.infer<typeof MessagingPageQuerySchema>;

export type ConversationKind = 'direct' | 'group';

export interface Message {
  id: string;
  conversationId: string;
  sender: MessagingMember;
  /** empty when the message was deleted */
  body: string;
  deleted: boolean;
  createdAt: string;
}

/** Another member of a conversation, with how far they have read. */
export interface ConversationParticipant extends MessagingMember {
  lastReadMessageId: string | null;
}

/** Why the viewer cannot write in a conversation. */
export type ReplyBlockedReason = 'blocked' | 'unavailable';

/** A conversation as one of its members sees it. */
export interface Conversation {
  id: string;
  kind: ConversationKind;
  /** what to call it for this viewer: the group title, or the names of the other members */
  title: string;
  /** the title the group was given, or '' */
  customTitle: string;
  /** every current member except the viewer */
  participants: ConversationParticipant[];
  lastMessage: Message | null;
  /** messages from others the viewer has not read */
  unreadCount: number;
  /** the viewer's own read position */
  lastReadMessageId: string | null;
  muted: boolean;
  canReply: boolean;
  replyBlockedReason: ReplyBlockedReason | null;
  /** direct conversations: the viewer has blocked the other member */
  blockedByMe: boolean;
  createdAt: string;
  /** time of the latest message */
  updatedAt: string;
}

export interface StartConversationResult {
  conversation: Conversation;
  message: Message;
  /** false when the message went into a direct conversation that already existed */
  created: boolean;
}

/** GET /api/messaging/members?q= — the recipient picker. */
export const MemberSearchQuerySchema = z.object({
  q: z.string().trim().max(60).default(''),
  limit: z.coerce.number().int().min(1).max(20).default(8),
});
export type MemberSearchQuery = z.infer<typeof MemberSearchQuerySchema>;

export interface MemberSearchResult {
  member: MessagingMember;
  /** the direct conversation the viewer already has with this member, if any */
  conversationId: string | null;
  blockedByMe: boolean;
}

/** POST /api/messaging/blocks */
export const BlockMemberSchema = z.object({ handle: HandleSchema });
export type BlockMemberInput = z.infer<typeof BlockMemberSchema>;

export interface BlockedMember {
  member: MessagingMember;
  blockedAt: string;
}

/** GET /api/messaging/unread — what the badges show. */
export interface UnreadCounts {
  /** conversations with unread messages (muted ones are not counted) */
  conversations: number;
  notifications: number;
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export const NOTIFICATION_TYPES = [
  'comment',
  'reply',
  'mention',
  'reaction',
  'follow',
  'badge',
  'level',
  'track',
  'event',
  'tier',
  'announcement',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationTypeInfo {
  label: string;
  description: string;
  /** false for notices every member must receive */
  mutable: boolean;
}

/** Names and explanations of every notification type, for the preferences screen. */
export const NOTIFICATION_TYPE_INFO: Record<NotificationType, NotificationTypeInfo> = {
  comment: { label: 'Comments', description: 'Someone comments on one of your posts.', mutable: true },
  reply: { label: 'Replies', description: 'Someone replies to one of your comments.', mutable: true },
  mention: { label: 'Mentions', description: 'Someone mentions you in a post or a comment.', mutable: true },
  reaction: { label: 'Reactions', description: 'Someone reacts to something you wrote.', mutable: true },
  follow: { label: 'New followers', description: 'Someone starts following you.', mutable: true },
  badge: { label: 'Badges', description: 'You earn a badge.', mutable: true },
  level: { label: 'Level ups', description: 'You reach a new level.', mutable: true },
  track: { label: 'Completed tracks', description: 'You finish every lesson of a track.', mutable: true },
  event: { label: 'Event reminders', description: 'Reminders and changes for events you are going to.', mutable: true },
  tier: { label: 'Membership', description: 'Your plan changes. Always on.', mutable: false },
  announcement: { label: 'Announcements', description: 'News from the team. Always on.', mutable: false },
};

/**
 * How long a notification is kept, in days. Read ones are cleared first; an unread one waits longer for its
 * member and is then cleared too, so the list of a member who never returns does not grow without limit.
 */
export const NOTIFICATION_RETENTION_DAYS = { read: 90, unread: 180 } as const;

export interface Notification {
  id: string;
  type: NotificationType;
  /** one sentence, ready to show: "Maya Okafor and 2 others commented on your post" */
  title: string;
  /** optional second line */
  body: string;
  /** where it leads: an in-app path ("/community/post/…") or, for announcements, possibly a full URL */
  link: string | null;
  /** the member who caused it (the latest one when several were collapsed) */
  actor: MessagingMember | null;
  /** how many different members are behind it; 0 for system notices */
  actorCount: number;
  read: boolean;
  createdAt: string;
}

/** GET /api/messaging/notifications */
export const NotificationListQuerySchema = z.object({
  ...pageFields,
  filter: z.enum(['all', 'unread']).default('all'),
});
export type NotificationListQuery = z.infer<typeof NotificationListQuerySchema>;

/** GET / PUT /api/messaging/notifications/preferences */
export interface NotificationPreferences {
  /** types the member does not want to receive */
  muted: NotificationType[];
}

export const UpdateNotificationPreferencesSchema = z.object({
  muted: z
    .array(z.enum(NOTIFICATION_TYPES))
    .max(NOTIFICATION_TYPES.length)
    .refine((types) => types.every((type) => NOTIFICATION_TYPE_INFO[type].mutable), 'That kind of notification cannot be turned off'),
});
export type UpdateNotificationPreferencesInput = z.infer<typeof UpdateNotificationPreferencesSchema>;

// ---------------------------------------------------------------------------
// Realtime messages pushed by this slice (GET /api/stream)
// ---------------------------------------------------------------------------

export const MESSAGING_REALTIME = {
  /** a message arrived in one of the member's conversations (also sent to the sender's other tabs) */
  messageNew: 'message.new',
  /** someone in a conversation read up to a message */
  messageRead: 'message.read',
  messageDeleted: 'message.deleted',
  /** a conversation was renamed, or someone left it */
  conversationUpdated: 'message.conversation',
  notificationNew: 'notification.new',
  /** the member's unread notification count changed (read on another device) */
  notificationRead: 'notification.read',
} as const;

export interface MessageNewPayload {
  conversationId: string;
  message: Message;
}
export interface MessageReadPayload {
  conversationId: string;
  userId: string;
  lastReadMessageId: string | null;
}
export interface MessageDeletedPayload {
  conversationId: string;
  messageId: string;
}
export interface ConversationUpdatedPayload {
  conversationId: string;
}
export interface NotificationNewPayload {
  notification: Notification;
  unreadCount: number;
}
export interface NotificationReadPayload {
  unreadCount: number;
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export const EVENT_TITLE_MAX_LENGTH = 120;
export const EVENT_DESCRIPTION_MAX_LENGTH = 10_000;
export const EVENT_MAX_CAPACITY = 100_000;
/** An event cannot run longer than this. */
export const EVENT_MAX_DURATION_MS = 14 * 24 * 60 * 60 * 1000;

/** An http(s) address with a real host and no whitespace. (This package is compiled without DOM or Node typings, so there is no URL class.) */
const HTTP_URL_RE = /^https?:\/\/(?:localhost|[^\s/?#:@]+\.[^\s/?#:@]+)(?::\d{1,5})?(?:[/?#]\S*)?$/i;
const isHttpUrl = (value: string): boolean => HTTP_URL_RE.test(value);

const EventTitleSchema = z
  .string()
  .trim()
  .min(3, 'Give the event a title of at least 3 characters')
  .max(EVENT_TITLE_MAX_LENGTH, `Use ${EVENT_TITLE_MAX_LENGTH} characters or fewer`);
const EventDescriptionSchema = z.string().trim().max(EVENT_DESCRIPTION_MAX_LENGTH, 'That description is too long');
const EventTimeSchema = z.iso.datetime({ offset: true, error: 'Choose a date and time' });
/** '' means "no link yet" */
const EventJoinUrlSchema = z
  .string()
  .trim()
  .max(500, 'That link is too long')
  .refine((value) => value === '' || isHttpUrl(value), 'Use a link that starts with https://');
const EventCapacitySchema = z
  .number({ error: 'Enter a whole number' })
  .int('Enter a whole number')
  .min(1, 'Capacity must be at least 1')
  .max(EVENT_MAX_CAPACITY, 'That capacity is too large')
  .nullable();

/** Only judges two valid times: a missing or malformed one is reported by its own field. */
const endsAfterStart = (value: { startsAt?: string; endsAt?: string }): boolean => {
  if (value.startsAt === undefined || value.endsAt === undefined) return true;
  const start = Date.parse(value.startsAt);
  const end = Date.parse(value.endsAt);
  return Number.isNaN(start) || Number.isNaN(end) || end > start;
};
const END_AFTER_START = { path: ['endsAt'], message: 'The end must be after the start' };

/** POST /api/messaging/events (moderators and admins) */
export const CreateEventSchema = z
  .object({
    title: EventTitleSchema,
    /** Markdown */
    description: EventDescriptionSchema.default(''),
    startsAt: EventTimeSchema,
    endsAt: EventTimeSchema,
    joinUrl: EventJoinUrlSchema.default(''),
    /** the member who hosts it; defaults to whoever creates the event */
    hostHandle: HandleSchema.optional(),
    minTier: z.enum(TIERS).default('free'),
    /** null for no limit */
    capacity: EventCapacitySchema.default(null),
  })
  .refine(endsAfterStart, END_AFTER_START);
export type CreateEventInput = z.infer<typeof CreateEventSchema>;

/** PATCH /api/messaging/events/:id — only the fields that are sent change. */
export const UpdateEventSchema = z
  .object({
    title: EventTitleSchema.optional(),
    description: EventDescriptionSchema.optional(),
    startsAt: EventTimeSchema.optional(),
    endsAt: EventTimeSchema.optional(),
    joinUrl: EventJoinUrlSchema.optional(),
    hostHandle: HandleSchema.optional(),
    minTier: z.enum(TIERS).optional(),
    capacity: EventCapacitySchema.optional(),
  })
  .refine(endsAfterStart, END_AFTER_START);
export type UpdateEventInput = z.infer<typeof UpdateEventSchema>;

/** GET /api/messaging/events — upcoming (soonest first, live ones included) or past (latest first). */
export const EventListQuerySchema = z.object({
  ...pageFields,
  when: z.enum(['upcoming', 'past']).default('upcoming'),
});
export type EventListQuery = z.infer<typeof EventListQuerySchema>;

export type EventStatus = 'scheduled' | 'cancelled';

/** A community event as the viewer sees it. */
export interface CommunityEvent {
  id: string;
  title: string;
  /** Markdown */
  description: string;
  startsAt: string;
  endsAt: string;
  status: EventStatus;
  host: MessagingMember | null;
  minTier: Tier;
  capacity: number | null;
  attendeeCount: number;
  /** null when the event has no limit */
  spotsLeft: number | null;
  /** the viewer has a spot */
  attending: boolean;
  /** the viewer's plan includes this event */
  canAttend: boolean;
  /** the viewer may edit and cancel it */
  canManage: boolean;
  /** whether a join link has been set, even if the viewer may not see it */
  hasJoinUrl: boolean;
  /** only for members who may attend (and, when seats are limited, who have a spot) */
  joinUrl: string | null;
  /** a signed link to the .ics file for this member, relative to the API ("/messaging/events/…"); null when they may not attend */
  calendarPath: string | null;
  /** the first few attendees, newest first */
  attendeesPreview: MessagingMember[];
  createdAt: string;
  updatedAt: string;
}

export type EventTiming = 'upcoming' | 'live' | 'past';

/** Where an event is on the clock right now. */
export function eventTiming(event: { startsAt: string; endsAt: string }, now: number = Date.now()): EventTiming {
  if (now < Date.parse(event.startsAt)) return 'upcoming';
  return now < Date.parse(event.endsAt) ? 'live' : 'past';
}

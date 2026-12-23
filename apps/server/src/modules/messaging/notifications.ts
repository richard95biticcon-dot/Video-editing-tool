import { type Page, type Tier, TIERS, planFor, tierAtLeast, tierRank } from '@guild/shared';
import {
  type Notification,
  type NotificationNewPayload,
  type NotificationPreferences,
  type NotificationReadPayload,
  type NotificationType,
  MESSAGING_REALTIME,
  NOTIFICATION_RETENTION_DAYS,
  NOTIFICATION_TYPES,
  NOTIFICATION_TYPE_INFO,
  NotificationListQuerySchema,
  UpdateNotificationPreferencesSchema,
} from '@guild/shared/messaging';
import { z } from 'zod';
import {
  type App,
  type Ctx,
  type User,
  AppError,
  authUser,
  decodeCursor,
  isoFromNow,
  newId,
  nowIso,
  ok,
  parseBody,
  parseQuery,
  requireAuth,
  sha256Hex,
  toPage,
} from '../../core/index.ts';
import { countOf, hasBlocked, toMember } from './members.ts';

/** What exactly happened. The member-facing type (what preferences mute) is derived from it. */
export type NotificationKind =
  | 'post_comment'
  | 'comment_reply'
  | 'post_mention'
  | 'comment_mention'
  | 'post_reaction'
  | 'comment_reaction'
  | 'follow'
  | 'badge'
  | 'level'
  | 'track'
  | 'tier'
  | 'announcement'
  | 'event_reminder_day'
  | 'event_reminder_hour'
  | 'event_updated'
  | 'event_cancelled';

const TYPE_OF_KIND: Record<NotificationKind, NotificationType> = {
  post_comment: 'comment',
  comment_reply: 'reply',
  post_mention: 'mention',
  comment_mention: 'mention',
  post_reaction: 'reaction',
  comment_reaction: 'reaction',
  follow: 'follow',
  badge: 'badge',
  level: 'level',
  track: 'track',
  tier: 'tier',
  announcement: 'announcement',
  event_reminder_day: 'event',
  event_reminder_hour: 'event',
  event_updated: 'event',
  event_cancelled: 'event',
};

type NotificationData = Record<string, string | number | null>;

/**
 * How notifications that share a `dedupeKey` (for one member) are collapsed:
 * - `once`: skip when one already exists (within `withinMs`, or ever when it is null);
 * - `merge`: fold into the unread one, which moves to the top and counts every member behind it.
 *   `repeatActor: 'skip'` also drops a repeat by the same member within a day (like, unlike, like again).
 */
export type Collapse = { mode: 'once'; withinMs: number | null } | { mode: 'merge'; repeatActor: 'bump' | 'skip' };

export interface NotifyInput {
  /** who receives it */
  userId: string;
  kind: NotificationKind;
  /** the member who caused it; people are never notified about their own actions */
  actorId?: string | null;
  /** the comment it is about; remembered across collapsing so the notification can be withdrawn when the comment is deleted */
  subjectId?: string;
  data?: NotificationData;
  link?: string | null;
  dedupeKey?: string;
  collapse?: Collapse;
}

export interface Notifier {
  /** Creates a notification unless it is muted, self-inflicted, blocked or a duplicate. Returns what was delivered. */
  notify(input: NotifyInput): Notification | null;
  /** One notice for every active member at or above a tier. Returns how many members received it. */
  announce(input: { title: string; body: string; link: string | null; minTier: Tier }): number;
  unreadCount(userId: string): number;
  /** Stored rows as the API returns them (the wording is built here, from current names). */
  render(rows: NotificationRow[]): Notification[];
  /** Deletes notifications that are older than their retention period (NOTIFICATION_RETENTION_DAYS). Returns how many. */
  prune(): number;
  /** Tells a member's open tabs their unread count after it changed without a new notification. */
  publishUnread(userId: string): void;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  type: NotificationType;
  kind: NotificationKind;
  actor_id: string | null;
  actor_ids: string;
  data: string;
  link: string | null;
  dedupe_key: string | null;
  read_at: string | null;
  created_at: string;
  /** JSON: the [commentId, authorId] pairs behind a comment or reply notification, latest first */
  subjects: string;
}

const COLUMNS = 'id, user_id, type, kind, actor_id, actor_ids, data, link, dedupe_key, read_at, created_at, subjects';

const DAY_MS = 24 * 60 * 60 * 1000;
/** An identical announcement inside this window is a double submit, not news. */
const ANNOUNCEMENT_WINDOW_MS = 10 * 60_000;
const MAX_COLLAPSED_ACTORS = 50;
const MAX_COLLAPSED_SUBJECTS = 50;
const MAX_MENTIONS = 50;

/** The notifications that point at a post or at something under it; an announcement that links to a post is not one of them. */
const POST_KINDS: readonly NotificationKind[] = ['post_comment', 'comment_reply', 'post_mention', 'comment_mention', 'post_reaction', 'comment_reaction'];
const postLink = (postId: string): string => `/community/post/${postId}`;

function parseIds(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

/** [commentId, authorId] pairs, as stored in `subjects`. */
function parseSubjects(value: string): Array<[string, string]> {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((pair): pair is [string, string] => Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string' && typeof pair[1] === 'string');
  } catch {
    return [];
  }
}

function parseData(value: string): NotificationData {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as NotificationData) : {};
  } catch {
    return {};
  }
}

const text = (value: string | number | null | undefined, fallback: string): string => (typeof value === 'string' && value !== '' ? value : fallback);

export function createNotifier(ctx: Ctx): Notifier {
  const { db, realtime, users, content } = ctx;
  const recentAnnouncements = new Map<string, number>();

  const isMuted = (userId: string, type: NotificationType): boolean =>
    NOTIFICATION_TYPE_INFO[type].mutable &&
    db.get('SELECT 1 AS hit FROM messaging_notification_mutes WHERE user_id = ? AND type = ?', userId, type) !== undefined;

  const unreadCount = (userId: string): number =>
    countOf(db, 'SELECT COUNT(*) AS n FROM messaging_notifications WHERE user_id = ? AND read_at IS NULL', userId);

  /** "Maya Okafor", "Maya Okafor and 1 other", "Maya Okafor and 3 others" */
  const who = (actor: User | null, count: number): string => {
    const name = actor?.name ?? 'Someone';
    if (count <= 1) return name;
    return `${name} and ${count - 1} ${count === 2 ? 'other' : 'others'}`;
  };

  /** The sentence is built when the notification is read, so a renamed member or track reads correctly. */
  const describe = (row: NotificationRow, actor: User | null, count: number): { title: string; body: string; link: string | null } => {
    const data = parseData(row.data);
    const people = who(actor, count);
    const eventTitle = (): string => {
      const current = typeof data.eventId === 'string' ? db.get<{ title: string }>('SELECT title FROM messaging_events WHERE id = ?', data.eventId) : undefined;
      return current?.title ?? text(data.eventTitle, 'An event');
    };
    switch (row.kind) {
      case 'post_comment':
        return { title: `${people} commented on your post`, body: '', link: row.link };
      case 'comment_reply':
        return { title: `${people} replied to your comment`, body: '', link: row.link };
      case 'post_mention':
        return { title: `${people} mentioned you in a post`, body: '', link: row.link };
      case 'comment_mention':
        return { title: `${people} mentioned you in a comment`, body: '', link: row.link };
      case 'post_reaction':
        return { title: `${people} reacted to your post`, body: '', link: row.link };
      case 'comment_reaction':
        return { title: `${people} reacted to your comment`, body: '', link: row.link };
      case 'follow':
        return { title: `${people} started following you`, body: '', link: actor ? `/u/${actor.handle}` : row.link };
      case 'badge':
        return { title: `You earned the ${text(data.badgeName, 'new')} badge`, body: 'It is on your profile for everyone to see.', link: row.link };
      case 'level':
        return { title: `You reached level ${data.level ?? ''}`.trim(), body: 'Every lesson, quiz and contribution counts toward the next one.', link: row.link };
      case 'track': {
        const trackId = typeof data.trackId === 'string' ? data.trackId : '';
        const title = content.getTrack(trackId)?.title ?? text(data.trackTitle, 'a track');
        return { title: `You completed ${title}`, body: 'Every lesson in the track is done.', link: row.link };
      }
      case 'tier': {
        const from = TIERS.find((tier) => tier === data.from) ?? 'free';
        const to = TIERS.find((tier) => tier === data.to) ?? 'free';
        const plan = planFor(to);
        return tierRank(to) > tierRank(from)
          ? { title: `Welcome to ${plan.name}`, body: plan.tagline, link: row.link }
          : { title: `Your membership is now ${plan.name}`, body: 'Your plan changed. You can review it in your billing settings.', link: row.link };
      }
      case 'announcement':
        return { title: text(data.title, 'Announcement'), body: text(data.body, ''), link: row.link };
      case 'event_reminder_day':
        return { title: `Coming up: ${eventTitle()}`, body: 'It starts within a day. Your spot is saved.', link: row.link };
      case 'event_reminder_hour':
        return { title: `Starting soon: ${eventTitle()}`, body: 'It starts within the hour.', link: row.link };
      case 'event_updated':
        return { title: `${eventTitle()} has a new time`, body: 'Check the details and update your calendar.', link: row.link };
      case 'event_cancelled':
        return { title: `${eventTitle()} was cancelled`, body: 'Your spot has been released.', link: row.link };
    }
  };

  const toNotification = (row: NotificationRow, actors: Map<string, User>): Notification => {
    const actor = row.actor_id ? (actors.get(row.actor_id) ?? null) : null;
    const actorCount = parseIds(row.actor_ids).length;
    const described = describe(row, actor, actorCount);
    return {
      id: row.id,
      type: row.type,
      title: described.title,
      body: described.body,
      link: described.link,
      actor: actor ? toMember(actor) : null,
      actorCount,
      read: row.read_at !== null,
      createdAt: row.created_at,
    };
  };

  const insert = (row: NotificationRow): void => {
    db.run(
      `INSERT INTO messaging_notifications (id, user_id, type, kind, actor_id, actor_ids, data, link, dedupe_key, read_at, created_at, subjects)
       VALUES (:id, :user_id, :type, :kind, :actor_id, :actor_ids, :data, :link, :dedupe_key, :read_at, :created_at, :subjects)`,
      { ...row },
    );
  };

  const push = (row: NotificationRow, actors: Map<string, User>): Notification => {
    const notification = toNotification(row, actors);
    const payload: NotificationNewPayload = { notification, unreadCount: unreadCount(row.user_id) };
    realtime.publish(row.user_id, { type: MESSAGING_REALTIME.notificationNew, data: payload });
    return notification;
  };

  const publishUnread = (userId: string): void => {
    const payload: NotificationReadPayload = { unreadCount: unreadCount(userId) };
    realtime.publish(userId, { type: MESSAGING_REALTIME.notificationRead, data: payload });
  };

  const notifier: Notifier = {
    unreadCount,
    publishUnread,

    render(rows) {
      const actors = users.getMany(rows.flatMap((row) => (row.actor_id ? [row.actor_id] : [])));
      return rows.map((row) => toNotification(row, actors));
    },

    notify(input) {
      const actorId = input.actorId ?? null;
      if (actorId !== null && actorId === input.userId) return null;

      const type = TYPE_OF_KIND[input.kind];
      const recipient = users.getById(input.userId);
      if (!recipient || recipient.status !== 'active') return null;
      if (isMuted(recipient.id, type)) return null;
      // A member who blocked someone hears nothing more about them.
      if (actorId !== null && hasBlocked(db, recipient.id, actorId)) return null;

      const actor = actorId ? users.getById(actorId) : null;
      let actorIds = actor ? [actor.id] : [];
      let subjects: Array<[string, string]> = actor && input.subjectId !== undefined ? [[input.subjectId, actor.id]] : [];
      let replacedId: string | null = null;

      const key = input.dedupeKey ?? null;
      if (key !== null && input.collapse) {
        if (input.collapse.mode === 'once') {
          const since = input.collapse.withinMs === null ? null : isoFromNow(-input.collapse.withinMs);
          const existing = db.get(
            'SELECT 1 AS hit FROM messaging_notifications WHERE user_id = ? AND dedupe_key = ? AND (? IS NULL OR created_at >= ?) LIMIT 1',
            recipient.id,
            key,
            since,
            since,
          );
          if (existing) return null;
        } else {
          if (actor && input.collapse.repeatActor === 'skip') {
            // Ids are lowercase letters and digits, so the quoted id is safe inside a LIKE pattern.
            const repeat = db.get(
              'SELECT 1 AS hit FROM messaging_notifications WHERE user_id = ? AND dedupe_key = ? AND created_at >= ? AND actor_ids LIKE ? LIMIT 1',
              recipient.id,
              key,
              isoFromNow(-DAY_MS),
              `%"${actor.id}"%`,
            );
            if (repeat) return null;
          }
          const unread = db.get<{ id: string; actor_ids: string; subjects: string }>(
            'SELECT id, actor_ids, subjects FROM messaging_notifications WHERE user_id = ? AND dedupe_key = ? AND read_at IS NULL ORDER BY id DESC LIMIT 1',
            recipient.id,
            key,
          );
          if (unread) {
            replacedId = unread.id;
            actorIds = [...new Set([...actorIds, ...parseIds(unread.actor_ids)])].slice(0, MAX_COLLAPSED_ACTORS);
            subjects = [...subjects, ...parseSubjects(unread.subjects)].slice(0, MAX_COLLAPSED_SUBJECTS);
          }
        }
      }

      const row: NotificationRow = {
        id: newId(),
        user_id: recipient.id,
        type,
        kind: input.kind,
        actor_id: actor?.id ?? null,
        actor_ids: JSON.stringify(actorIds),
        data: JSON.stringify(input.data ?? {}),
        link: input.link ?? null,
        dedupe_key: key,
        read_at: null,
        created_at: nowIso(),
        subjects: JSON.stringify(subjects),
      };
      db.transaction(() => {
        // Collapsing replaces the unread row, so the merged notification gets a fresh id and sorts first.
        if (replacedId !== null) db.run('DELETE FROM messaging_notifications WHERE id = ?', replacedId);
        insert(row);
      });
      return push(row, actor ? new Map([[actor.id, actor]]) : new Map());
    },

    announce(input) {
      const title = input.title.trim().slice(0, 200);
      const body = input.body.trim().slice(0, 2000);
      if (title === '') return 0;

      const now = Date.now();
      for (const [hash, at] of recentAnnouncements) if (now - at > ANNOUNCEMENT_WINDOW_MS) recentAnnouncements.delete(hash);
      const fingerprint = sha256Hex(JSON.stringify([title, body, input.link, input.minTier]));
      if (recentAnnouncements.has(fingerprint)) return 0;
      recentAnnouncements.set(fingerprint, now);

      const tiers = TIERS.filter((tier) => tierAtLeast(tier, input.minTier));
      const recipients = db.all<{ id: string }>(
        `SELECT id FROM users WHERE status = 'active' AND tier IN (${tiers.map(() => '?').join(', ')}) ORDER BY id`,
        ...tiers,
      );
      const createdAt = nowIso();
      const data = JSON.stringify({ title, body });
      const rows = new Map<string, NotificationRow>();
      db.transaction(() => {
        for (const { id: userId } of recipients) {
          const row: NotificationRow = {
            id: newId(),
            user_id: userId,
            type: 'announcement',
            kind: 'announcement',
            actor_id: null,
            actor_ids: '[]',
            data,
            link: input.link,
            dedupe_key: `announcement:${fingerprint.slice(0, 16)}`,
            read_at: null,
            created_at: createdAt,
            subjects: '[]',
          };
          insert(row);
          rows.set(userId, row);
        }
      });
      // Only members with an open stream need the push; everyone else finds it the next time they look.
      for (const userId of realtime.onlineUserIds()) {
        const row = rows.get(userId);
        if (row) push(row, new Map());
      }
      return rows.size;
    },

    prune() {
      // An id starts with its creation time, so "older than" is a range on the primary key: the statement visits
      // only the rows at the old end of the table instead of reading every notification there is.
      const now = Date.now();
      const read = db.run(
        'DELETE FROM messaging_notifications WHERE id < ? AND read_at IS NOT NULL',
        newId(now - NOTIFICATION_RETENTION_DAYS.read * DAY_MS),
      ).changes;
      const unread = db.all<{ user_id: string }>(
        'DELETE FROM messaging_notifications WHERE id < ? RETURNING user_id',
        newId(now - NOTIFICATION_RETENTION_DAYS.unread * DAY_MS),
      );
      for (const userId of new Set(unread.map((row) => row.user_id))) {
        if (realtime.isOnline(userId)) publishUnread(userId);
      }
      return read + unread.length;
    },
  };
  return notifier;
}

/** The notification endpoints, and the subscriptions that turn domain events into notifications. */
export function registerNotifications(app: App, ctx: Ctx, notifier: Notifier): void {
  const { db, bus } = ctx;
  const log = ctx.log.child('messaging');
  const publishRead = notifier.publishUnread;

  // --- endpoints -----------------------------------------------------------------------------------------------

  app.get('/api/messaging/notifications', requireAuth, (c) => {
    const me = authUser(c);
    const query = parseQuery(c, NotificationListQuerySchema);
    const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
    const rows = db.all<NotificationRow>(
      `SELECT ${COLUMNS} FROM messaging_notifications
        WHERE user_id = :me AND (:before IS NULL OR id < :before) AND (:unread = 0 OR read_at IS NULL)
        ORDER BY id DESC LIMIT :limit`,
      { me: me.id, before, unread: query.filter === 'unread' ? 1 : 0, limit: query.limit + 1 },
    );
    const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
    const body: Page<Notification> = { items: notifier.render(page.items), nextCursor: page.nextCursor };
    return ok(c, body);
  });

  const preferencesOf = (userId: string): NotificationPreferences => {
    const stored = new Set(db.all<{ type: string }>('SELECT type FROM messaging_notification_mutes WHERE user_id = ?', userId).map((row) => row.type));
    return { muted: NOTIFICATION_TYPES.filter((type) => stored.has(type) && NOTIFICATION_TYPE_INFO[type].mutable) };
  };

  app.get('/api/messaging/notifications/preferences', requireAuth, (c) => ok(c, preferencesOf(authUser(c).id)));

  app.put('/api/messaging/notifications/preferences', requireAuth, async (c) => {
    const me = authUser(c);
    const input = await parseBody(c, UpdateNotificationPreferencesSchema);
    db.transaction(() => {
      db.run('DELETE FROM messaging_notification_mutes WHERE user_id = ?', me.id);
      for (const type of new Set(input.muted)) db.run('INSERT INTO messaging_notification_mutes (user_id, type) VALUES (?, ?)', me.id, type);
    });
    return ok(c, preferencesOf(me.id));
  });

  app.post('/api/messaging/notifications/read-all', requireAuth, (c) => {
    const me = authUser(c);
    const updated = db.run('UPDATE messaging_notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', nowIso(), me.id);
    if (updated.changes > 0) publishRead(me.id);
    return ok(c, { updated: updated.changes, unreadCount: 0 });
  });

  app.post('/api/messaging/notifications/:id/read', requireAuth, (c) => {
    const me = authUser(c);
    // Scoped to the owner: someone else's notification is "not found".
    const row = db.get<NotificationRow>(`SELECT ${COLUMNS} FROM messaging_notifications WHERE id = ? AND user_id = ?`, c.req.param('id'), me.id);
    if (!row) throw AppError.notFound('Notification not found');
    if (row.read_at === null) {
      row.read_at = nowIso();
      db.run('UPDATE messaging_notifications SET read_at = ? WHERE id = ?', row.read_at, row.id);
      publishRead(me.id);
    }
    return ok(c, notifier.render([row])[0]);
  });

  // --- domain events from the other modules ----------------------------------------------------------------------

  bus.on('comment.created', (event) => {
    const link = `/community/post/${event.postId}`;
    const delivered = new Set<string>([event.userId]);
    // One notification per person and comment, the most specific first. A muted kind falls through to the next.
    const attempt = (userId: string | null, input: Omit<NotifyInput, 'userId' | 'actorId' | 'link'>): void => {
      if (userId === null || delivered.has(userId)) return;
      if (notifier.notify({ ...input, userId, actorId: event.userId, link })) delivered.add(userId);
    };

    attempt(event.parentCommentAuthorId, {
      kind: 'comment_reply',
      subjectId: event.commentId,
      dedupeKey: `reply:${event.postId}`,
      collapse: { mode: 'merge', repeatActor: 'bump' },
    });
    attempt(event.postAuthorId, {
      kind: 'post_comment',
      subjectId: event.commentId,
      dedupeKey: `comment:${event.postId}`,
      collapse: { mode: 'merge', repeatActor: 'bump' },
    });
    for (const userId of new Set(event.mentionedUserIds.slice(0, MAX_MENTIONS))) {
      attempt(userId, { kind: 'comment_mention', dedupeKey: `mention:comment:${event.commentId}`, collapse: { mode: 'once', withinMs: null } });
    }
  });

  // --- deleted content: a notification must never lead to something that is no longer there ----------------------

  const kindList = POST_KINDS.map((kind) => `'${kind}'`).join(', ');

  /** Tells the members who lost an unread notification their new count. */
  const afterWithdrawal = (removed: Array<{ user_id: string; read_at: string | null }>): void => {
    for (const userId of new Set(removed.filter((row) => row.read_at === null).map((row) => row.user_id))) publishRead(userId);
  };

  bus.on('post.deleted', (event) => {
    const removed = db.all<{ user_id: string; read_at: string | null }>(
      `DELETE FROM messaging_notifications WHERE link = ? AND kind IN (${kindList}) RETURNING user_id, read_at`,
      postLink(event.postId),
    );
    afterWithdrawal(removed);
  });

  bus.on('comment.deleted', (event) => {
    const link = postLink(event.postId);
    const removed = db.transaction(() => {
      // The mentions inside the comment and the reactions to it are about the comment alone.
      const gone = db.all<{ user_id: string; read_at: string | null }>(
        'DELETE FROM messaging_notifications WHERE link = ? AND dedupe_key IN (?, ?) RETURNING user_id, read_at',
        link,
        `mention:comment:${event.commentId}`,
        `reaction:comment:${event.commentId}`,
      );
      // "Commented on your post" and "replied to your comment" may stand for several comments: take this one out,
      // and withdraw the notification when nothing is left behind it.
      const collapsed = db.all<Pick<NotificationRow, 'id' | 'user_id' | 'actor_id' | 'actor_ids' | 'subjects' | 'read_at'>>(
        `SELECT id, user_id, actor_id, actor_ids, subjects, read_at FROM messaging_notifications
          WHERE link = ? AND kind IN ('post_comment', 'comment_reply')`,
        link,
      );
      for (const row of collapsed) {
        const before = parseSubjects(row.subjects);
        const subjects = before.filter(([commentId]) => commentId !== event.commentId);
        if (subjects.length === before.length) continue;
        const authorRemains = subjects.some(([, authorId]) => authorId === event.authorId);
        const actorIds = parseIds(row.actor_ids).filter((id) => authorRemains || id !== event.authorId);
        if (actorIds.length === 0) {
          db.run('DELETE FROM messaging_notifications WHERE id = ?', row.id);
          gone.push({ user_id: row.user_id, read_at: row.read_at });
        } else {
          db.run(
            'UPDATE messaging_notifications SET subjects = ?, actor_ids = ?, actor_id = ? WHERE id = ?',
            JSON.stringify(subjects),
            JSON.stringify(actorIds),
            row.actor_id !== null && actorIds.includes(row.actor_id) ? row.actor_id : (actorIds[0] ?? null),
            row.id,
          );
        }
      }
      return gone;
    });
    afterWithdrawal(removed);
  });

  // A member closed their account. What other members were told about them alone ("started following you",
  // "commented on your post") now points at a profile that is gone and at writing nobody can see, so it is
  // withdrawn; a notification that stands for several members keeps the others. The closed account's own
  // notifications go too: nobody can read them again, and they name other members.
  bus.on('user.deleted', ({ userId }) => {
    const removed = db.transaction(() => {
      db.run('DELETE FROM messaging_notifications WHERE user_id = ?', userId);
      const gone: Array<{ user_id: string; read_at: string | null }> = [];
      // Ids are lowercase letters and digits, so the quoted id is safe inside a LIKE pattern.
      const about = db.all<Pick<NotificationRow, 'id' | 'user_id' | 'actor_id' | 'actor_ids' | 'subjects' | 'read_at'>>(
        'SELECT id, user_id, actor_id, actor_ids, subjects, read_at FROM messaging_notifications WHERE actor_id = ? OR actor_ids LIKE ?',
        userId,
        `%"${userId}"%`,
      );
      for (const row of about) {
        const actorIds = parseIds(row.actor_ids).filter((id) => id !== userId);
        if (actorIds.length === 0) {
          db.run('DELETE FROM messaging_notifications WHERE id = ?', row.id);
          gone.push({ user_id: row.user_id, read_at: row.read_at });
        } else {
          db.run(
            'UPDATE messaging_notifications SET subjects = ?, actor_ids = ?, actor_id = ? WHERE id = ?',
            JSON.stringify(parseSubjects(row.subjects).filter(([, authorId]) => authorId !== userId)),
            JSON.stringify(actorIds),
            row.actor_id !== null && row.actor_id !== userId ? row.actor_id : (actorIds[0] ?? null),
            row.id,
          );
        }
      }
      return gone;
    });
    afterWithdrawal(removed);
  });

  bus.on('post.created', (event) => {
    for (const userId of new Set(event.mentionedUserIds.slice(0, MAX_MENTIONS))) {
      notifier.notify({
        userId,
        actorId: event.userId,
        kind: 'post_mention',
        link: `/community/post/${event.postId}`,
        dedupeKey: `mention:post:${event.postId}`,
        collapse: { mode: 'once', withinMs: null },
      });
    }
  });

  bus.on('reaction.added', (event) => {
    notifier.notify({
      userId: event.targetAuthorId,
      actorId: event.userId,
      kind: event.targetType === 'post' ? 'post_reaction' : 'comment_reaction',
      link: `/community/post/${event.postId}`,
      dedupeKey: `reaction:${event.targetType}:${event.targetId}`,
      collapse: { mode: 'merge', repeatActor: 'skip' },
    });
  });

  bus.on('user.followed', (event) => {
    notifier.notify({
      userId: event.followeeId,
      actorId: event.followerId,
      kind: 'follow',
      dedupeKey: 'follow',
      collapse: { mode: 'merge', repeatActor: 'skip' },
    });
  });

  bus.on('badge.earned', (event) => {
    notifier.notify({
      userId: event.userId,
      kind: 'badge',
      data: { badgeId: event.badgeId, badgeName: event.badgeName },
      link: '/achievements',
      dedupeKey: `badge:${event.badgeId}`,
      collapse: { mode: 'once', withinMs: null },
    });
  });

  bus.on('xp.awarded', (event) => {
    if (!event.leveledUp) return;
    notifier.notify({
      userId: event.userId,
      kind: 'level',
      data: { level: event.newLevel, xp: event.newXp },
      link: '/achievements',
      dedupeKey: `level:${event.newLevel}`,
      collapse: { mode: 'once', withinMs: null },
    });
  });

  bus.on('tier.changed', (event) => {
    if (event.from === event.to) return;
    notifier.notify({
      userId: event.userId,
      kind: 'tier',
      data: { from: event.from, to: event.to },
      link: '/settings/billing',
      dedupeKey: `tier:${event.from}:${event.to}`,
      collapse: { mode: 'once', withinMs: 60_000 },
    });
  });

  bus.on('track.completed', (event) => {
    notifier.notify({
      userId: event.userId,
      kind: 'track',
      data: { trackId: event.trackId, trackTitle: ctx.content.getTrack(event.trackId)?.title ?? null },
      link: `/learn/${event.trackId}`,
      dedupeKey: `track:${event.trackId}`,
      collapse: { mode: 'once', withinMs: null },
    });
  });

  bus.on('announcement.created', (event) => {
    const reached = notifier.announce({ title: event.title, body: event.body, link: event.link, minTier: event.minTier });
    log.info('announcement delivered', { members: reached, minTier: event.minTier });
  });
}

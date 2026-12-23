import { type Page, type Tier, BRAND, roleAtLeast, tierAtLeast } from '@guild/shared';
import {
  type CommunityEvent,
  type EventStatus,
  type MessagingMember,
  CreateEventSchema,
  EVENT_MAX_DURATION_MS,
  EventListQuerySchema,
  MessagingPageQuerySchema,
  UpdateEventSchema,
} from '@guild/shared/messaging';
import { z } from 'zod';
import {
  type App,
  type AppContext,
  type Ctx,
  type User,
  AppError,
  authUser,
  decodeCursor,
  maybeUser,
  newId,
  nowIso,
  ok,
  parseBody,
  parseQuery,
  requireAuth,
  requireRole,
  toPage,
} from '../../core/index.ts';
import { buildIcs, fileSlug } from './ics.ts';
import { countOf, toMember } from './members.ts';
import type { Notifier } from './notifications.ts';

interface EventRow {
  id: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  join_url: string | null;
  host_id: string | null;
  min_tier: Tier;
  capacity: number | null;
  status: EventStatus;
  created_at: string;
  updated_at: string;
}

const EVENT_COLUMNS = 'id, title, description, starts_at, ends_at, join_url, host_id, min_tier, capacity, status, created_at, updated_at';

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
const PREVIEW_ATTENDEES = 5;

const fieldError = (field: string, message: string): AppError => AppError.badRequest(`${field}: ${message}`, [{ path: [field], message, code: 'custom' }]);

/** Every stored time has the same shape, so comparing the strings compares the moments. */
const normalizeTime = (value: string): string => new Date(value).toISOString();

const icsSignedValue = (eventId: string, memberId: string): string => `messaging.event-ics:${eventId}:${memberId}`;

const attendeeIds = (ctx: Ctx, eventId: string): string[] =>
  ctx.db.all<{ user_id: string }>('SELECT user_id FROM messaging_event_rsvps WHERE event_id = ?', eventId).map((row) => row.user_id);

/**
 * Sends the "within a day" and "within the hour" reminders that are due, once per event, to the members who
 * have a spot. Runs every minute on a timer; tests call it directly with their own clock.
 */
export function sendEventReminders(ctx: Ctx, notifier: Notifier, now: number = Date.now()): number {
  const { db } = ctx;
  const at = (ms: number): string => new Date(ms).toISOString();
  let sent = 0;

  type Due = Pick<EventRow, 'id' | 'title' | 'starts_at'>;
  const remind = (kind: 'event_reminder_hour' | 'event_reminder_day', rows: Due[]): void => {
    for (const event of rows) {
      for (const userId of attendeeIds(ctx, event.id)) {
        const delivered = notifier.notify({
          userId,
          kind,
          data: { eventId: event.id, eventTitle: event.title },
          link: `/events/${event.id}`,
          // The start time is part of the key: an event that moves is worth a second reminder.
          dedupeKey: `event:${event.id}:${kind}:${event.starts_at}`,
          collapse: { mode: 'once', withinMs: null },
        });
        if (delivered) sent += 1;
      }
    }
  };

  // Starting within the hour. Marking both flags stops a late "tomorrow" reminder for an event that is about to start.
  const soon = db.all<Due>(
    `SELECT id, title, starts_at FROM messaging_events
      WHERE status = 'scheduled' AND reminder_hour_at IS NULL AND starts_at > ? AND starts_at <= ?`,
    at(now),
    at(now + HOUR_MS),
  );
  for (const event of soon) {
    db.run('UPDATE messaging_events SET reminder_hour_at = ?, reminder_day_at = COALESCE(reminder_day_at, ?) WHERE id = ?', at(now), at(now), event.id);
  }
  remind('event_reminder_hour', soon);

  const tomorrow = db.all<Due>(
    `SELECT id, title, starts_at FROM messaging_events
      WHERE status = 'scheduled' AND reminder_day_at IS NULL AND starts_at > ? AND starts_at <= ?`,
    at(now + HOUR_MS),
    at(now + DAY_MS),
  );
  for (const event of tomorrow) db.run('UPDATE messaging_events SET reminder_day_at = ? WHERE id = ?', at(now), event.id);
  remind('event_reminder_day', tomorrow);

  return sent;
}

/** Community events: listing, details, RSVP, attendees, the calendar file and the moderators' editor. */
export function registerEvents(app: App, ctx: Ctx, notifier: Notifier): void {
  const { db, bus, users, secrets, config } = ctx;
  const log = ctx.log.child('messaging');

  const rsvpLimit = ctx.rateLimit({ name: 'messaging.rsvp', limit: 60, windowMs: 60_000 });
  const manageLimit = ctx.rateLimit({ name: 'messaging.events', limit: 60, windowMs: 60 * 60_000 });

  const isStaff = (user: User): boolean => roleAtLeast(user.role, 'moderator');
  const mayAttend = (row: EventRow, viewer: User): boolean => isStaff(viewer) || tierAtLeast(viewer.tier, row.min_tier);

  const isAttending = (eventId: string, userId: string): boolean =>
    db.get('SELECT 1 AS hit FROM messaging_event_rsvps WHERE event_id = ? AND user_id = ?', eventId, userId) !== undefined;

  const attendeeCount = (eventId: string): number => countOf(db, 'SELECT COUNT(*) AS n FROM messaging_event_rsvps WHERE event_id = ?', eventId);

  /** Only members who may attend see the link; when seats are limited, only those who hold one. */
  const visibleJoinUrl = (row: EventRow, viewer: User, attending: boolean): string | null => {
    if (row.status !== 'scheduled' || !row.join_url || !mayAttend(row, viewer)) return null;
    if (row.capacity !== null && !attending && !isStaff(viewer) && row.host_id !== viewer.id) return null;
    return row.join_url;
  };

  const toEvent = (row: EventRow, viewer: User): CommunityEvent => {
    const count = attendeeCount(row.id);
    const attending = isAttending(row.id, viewer.id);
    const canAttend = mayAttend(row, viewer);
    const previewIds = db
      .all<{ user_id: string }>(
        'SELECT user_id FROM messaging_event_rsvps WHERE event_id = ? ORDER BY created_at DESC, user_id LIMIT ?',
        row.id,
        PREVIEW_ATTENDEES,
      )
      .map((attendee) => attendee.user_id);
    const people = users.getMany([...previewIds, ...(row.host_id ? [row.host_id] : [])]);
    const host = row.host_id ? people.get(row.host_id) : undefined;
    const attendeesPreview: MessagingMember[] = previewIds.flatMap((id) => {
      const user = people.get(id);
      return user ? [toMember(user)] : [];
    });

    return {
      id: row.id,
      title: row.title,
      description: row.description,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      status: row.status,
      host: host ? toMember(host) : null,
      minTier: row.min_tier,
      capacity: row.capacity,
      attendeeCount: count,
      spotsLeft: row.capacity === null ? null : Math.max(0, row.capacity - count),
      attending,
      canAttend,
      canManage: isStaff(viewer),
      hasJoinUrl: row.join_url !== null,
      joinUrl: visibleJoinUrl(row, viewer, attending),
      calendarPath:
        row.status === 'scheduled' && canAttend
          ? `/messaging/events/${row.id}/calendar.ics?member=${viewer.id}&sig=${secrets.sign(icsSignedValue(row.id, viewer.id))}`
          : null,
      attendeesPreview,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  };

  const findEvent = (id: string): EventRow | undefined => db.get<EventRow>(`SELECT ${EVENT_COLUMNS} FROM messaging_events WHERE id = ?`, id);

  const requireEvent = (c: AppContext): EventRow => {
    const row = findEvent(c.req.param('id') ?? '');
    if (!row) throw AppError.notFound('Event not found');
    return row;
  };

  const resolveHost = (handle: string): User => {
    const host = users.getByHandle(handle);
    if (!host || host.status !== 'active') throw fieldError('hostHandle', `@${handle} is not a member`);
    return host;
  };

  const assertTimes = (startsAt: string, endsAt: string): void => {
    const start = Date.parse(startsAt);
    const end = Date.parse(endsAt);
    if (end <= start) throw fieldError('endsAt', 'The end must be after the start');
    if (end - start > EVENT_MAX_DURATION_MS) throw fieldError('endsAt', 'An event can run for two weeks at most');
  };

  // --- reading ---------------------------------------------------------------------------------------------

  app.get('/api/messaging/events', requireAuth, (c) => {
    const me = authUser(c);
    const query = parseQuery(c, EventListQuerySchema);
    const after = decodeCursor(query.cursor, z.object({ at: z.string(), id: z.string() }));
    const params = { now: nowIso(), at: after?.at ?? null, id: after?.id ?? null, limit: query.limit + 1 };
    // Upcoming: everything that has not ended, soonest first. Past: latest first.
    const rows =
      query.when === 'upcoming'
        ? db.all<EventRow>(
            `SELECT ${EVENT_COLUMNS} FROM messaging_events
              WHERE ends_at > :now AND (:at IS NULL OR starts_at > :at OR (starts_at = :at AND id > :id))
              ORDER BY starts_at, id LIMIT :limit`,
            params,
          )
        : db.all<EventRow>(
            `SELECT ${EVENT_COLUMNS} FROM messaging_events
              WHERE ends_at <= :now AND (:at IS NULL OR starts_at < :at OR (starts_at = :at AND id < :id))
              ORDER BY starts_at DESC, id DESC LIMIT :limit`,
            params,
          );
    const page = toPage(rows, query.limit, (last) => ({ at: last.starts_at, id: last.id }));
    const body: Page<CommunityEvent> = { items: page.items.map((row) => toEvent(row, me)), nextCursor: page.nextCursor };
    return ok(c, body);
  });

  app.get('/api/messaging/events/:id', requireAuth, (c) => ok(c, toEvent(requireEvent(c), authUser(c))));

  app.get('/api/messaging/events/:id/attendees', requireAuth, (c) => {
    const event = requireEvent(c);
    const query = parseQuery(c, MessagingPageQuerySchema);
    const after = decodeCursor(query.cursor, z.object({ at: z.string(), id: z.string() }));
    const rows = db.all<{ user_id: string; created_at: string }>(
      `SELECT user_id, created_at FROM messaging_event_rsvps
        WHERE event_id = :event AND (:at IS NULL OR created_at < :at OR (created_at = :at AND user_id > :id))
        ORDER BY created_at DESC, user_id LIMIT :limit`,
      { event: event.id, at: after?.at ?? null, id: after?.id ?? null, limit: query.limit + 1 },
    );
    const page = toPage(rows, query.limit, (last) => ({ at: last.created_at, id: last.user_id }));
    const people = users.getMany(page.items.map((row) => row.user_id));
    const items: MessagingMember[] = page.items.flatMap((row) => {
      const user = people.get(row.user_id);
      return user ? [toMember(user)] : [];
    });
    const body: Page<MessagingMember> = { items, nextCursor: page.nextCursor };
    return ok(c, body);
  });

  /**
   * The calendar file. A browser session works, and so does the signed link from `calendarPath`, which a native
   * shell can hand to the system calendar without a cookie. The signature binds one member to one event.
   */
  app.get('/api/messaging/events/:id/calendar.ics', (c) => {
    const event = requireEvent(c);
    let viewer = maybeUser(c);
    const memberId = c.req.query('member');
    const signature = c.req.query('sig');
    if (memberId !== undefined && signature !== undefined) {
      if (!secrets.verify(icsSignedValue(event.id, memberId), signature)) throw AppError.forbidden('That calendar link is not valid.');
      const member = users.getById(memberId);
      viewer = member && member.status === 'active' ? member : null;
    }
    if (!viewer) throw AppError.unauthorized();
    if (!mayAttend(event, viewer)) throw AppError.upgradeRequired(event.min_tier);

    const pageUrl = `${config.publicUrl}/events/${event.id}`;
    const joinUrl = visibleJoinUrl(event, viewer, isAttending(event.id, viewer.id));
    const description = [event.description, joinUrl ? `Join: ${joinUrl}` : '', `Details: ${pageUrl}`].filter((part) => part !== '').join('\n\n');
    const ics = buildIcs(
      {
        uid: `event-${event.id}@${new URL(config.publicUrl).hostname}`,
        title: event.title,
        description,
        startsAt: event.starts_at,
        endsAt: event.ends_at,
        updatedAt: event.updated_at,
        location: joinUrl,
        url: pageUrl,
        cancelled: event.status === 'cancelled',
      },
      BRAND.name,
    );
    return c.body(ics, 200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileSlug(event.title)}.ics"`,
    });
  });

  // --- RSVP --------------------------------------------------------------------------------------------------

  app.post('/api/messaging/events/:id/rsvp', requireAuth, rsvpLimit, (c) => {
    const me = authUser(c);
    const event = requireEvent(c);
    if (event.status === 'cancelled') throw AppError.conflict('This event was cancelled.');
    if (event.ends_at <= nowIso()) throw AppError.conflict('This event has already ended.');
    if (!mayAttend(event, me)) throw AppError.upgradeRequired(event.min_tier);

    const added = db.transaction(() => {
      if (isAttending(event.id, me.id)) return false;
      if (event.capacity !== null && attendeeCount(event.id) >= event.capacity) throw AppError.conflict('This event is full.');
      db.run('INSERT INTO messaging_event_rsvps (event_id, user_id, created_at) VALUES (?, ?, ?)', event.id, me.id, nowIso());
      return true;
    });
    if (added) bus.emit('event.rsvp', { userId: me.id, eventId: event.id });
    return ok(c, toEvent(event, me), added ? 201 : 200);
  });

  app.delete('/api/messaging/events/:id/rsvp', requireAuth, rsvpLimit, (c) => {
    const me = authUser(c);
    const event = requireEvent(c);
    db.run('DELETE FROM messaging_event_rsvps WHERE event_id = ? AND user_id = ?', event.id, me.id);
    return ok(c, toEvent(event, me));
  });

  // A member who closed their account is not coming: their seat at every event that has not ended is given
  // back, so a full event has room again and the list of who is going names only people who can come. Events
  // that are over keep their record of who was there.
  bus.on('user.deleted', ({ userId }) => {
    db.run(
      `DELETE FROM messaging_event_rsvps
        WHERE user_id = ? AND event_id IN (SELECT id FROM messaging_events WHERE ends_at > ?)`,
      userId,
      nowIso(),
    );
  });

  // --- the editor (moderators and admins) ----------------------------------------------------------------------

  app.post('/api/messaging/events', requireRole('moderator'), manageLimit, async (c) => {
    const me = authUser(c);
    const input = await parseBody(c, CreateEventSchema);
    const startsAt = normalizeTime(input.startsAt);
    const endsAt = normalizeTime(input.endsAt);
    assertTimes(startsAt, endsAt);
    if (endsAt <= nowIso()) throw fieldError('endsAt', 'Choose a time in the future');
    const host = input.hostHandle === undefined ? me : resolveHost(input.hostHandle);

    const now = nowIso();
    const id = newId();
    db.run(
      `INSERT INTO messaging_events (id, title, description, starts_at, ends_at, join_url, host_id, min_tier, capacity, status, created_by, created_at, updated_at)
       VALUES (:id, :title, :description, :starts_at, :ends_at, :join_url, :host_id, :min_tier, :capacity, 'scheduled', :created_by, :now, :now)`,
      {
        id,
        title: input.title,
        description: input.description,
        starts_at: startsAt,
        ends_at: endsAt,
        join_url: input.joinUrl === '' ? null : input.joinUrl,
        host_id: host.id,
        min_tier: input.minTier,
        capacity: input.capacity,
        created_by: me.id,
        now,
      },
    );
    log.info('event created', { eventId: id, by: me.id });
    const created = findEvent(id);
    if (!created) throw new Error('The event was not stored');
    return ok(c, toEvent(created, me), 201);
  });

  app.patch('/api/messaging/events/:id', requireRole('moderator'), manageLimit, async (c) => {
    const me = authUser(c);
    const event = requireEvent(c);
    const input = await parseBody(c, UpdateEventSchema);
    if (event.status === 'cancelled') throw AppError.conflict('A cancelled event cannot be changed.');

    const startsAt = input.startsAt === undefined ? event.starts_at : normalizeTime(input.startsAt);
    const endsAt = input.endsAt === undefined ? event.ends_at : normalizeTime(input.endsAt);
    assertTimes(startsAt, endsAt);
    const rescheduled = startsAt !== event.starts_at || endsAt !== event.ends_at;

    const capacity = input.capacity === undefined ? event.capacity : input.capacity;
    const taken = attendeeCount(event.id);
    if (capacity !== null && capacity < taken) {
      throw AppError.fieldConflict('capacity', `${taken} ${taken === 1 ? 'member already has' : 'members already have'} a spot. Choose at least ${taken}.`);
    }
    const hostId = input.hostHandle === undefined ? event.host_id : resolveHost(input.hostHandle).id;
    const joinUrl = input.joinUrl === undefined ? event.join_url : input.joinUrl === '' ? null : input.joinUrl;

    db.run(
      `UPDATE messaging_events
          SET title = :title, description = :description, starts_at = :starts_at, ends_at = :ends_at, join_url = :join_url,
              host_id = :host_id, min_tier = :min_tier, capacity = :capacity, updated_at = :now,
              reminder_day_at = CASE WHEN :rescheduled = 1 THEN NULL ELSE reminder_day_at END,
              reminder_hour_at = CASE WHEN :rescheduled = 1 THEN NULL ELSE reminder_hour_at END
        WHERE id = :id`,
      {
        id: event.id,
        title: input.title ?? event.title,
        description: input.description ?? event.description,
        starts_at: startsAt,
        ends_at: endsAt,
        join_url: joinUrl,
        host_id: hostId,
        min_tier: input.minTier ?? event.min_tier,
        capacity,
        now: nowIso(),
        rescheduled,
      },
    );

    const updated = findEvent(event.id);
    if (!updated) throw AppError.notFound('Event not found');
    // Members who hold a spot hear about a new time, unless the event is already over.
    if (rescheduled && updated.ends_at > nowIso()) {
      for (const userId of attendeeIds(ctx, event.id)) {
        notifier.notify({
          userId,
          actorId: me.id,
          kind: 'event_updated',
          data: { eventId: event.id, eventTitle: updated.title },
          link: `/events/${event.id}`,
          dedupeKey: `event:${event.id}:updated`,
          collapse: { mode: 'merge', repeatActor: 'bump' },
        });
      }
    }
    return ok(c, toEvent(updated, me));
  });

  app.post('/api/messaging/events/:id/cancel', requireRole('moderator'), manageLimit, (c) => {
    const me = authUser(c);
    const event = requireEvent(c);
    if (event.status === 'cancelled') return ok(c, toEvent(event, me));
    if (event.ends_at <= nowIso()) throw AppError.conflict('This event has already ended.');

    const attendees = attendeeIds(ctx, event.id);
    const now = nowIso();
    db.transaction(() => {
      db.run("UPDATE messaging_events SET status = 'cancelled', cancelled_at = ?, updated_at = ? WHERE id = ?", now, now, event.id);
      // The spots are released: a cancelled event has no guest list.
      db.run('DELETE FROM messaging_event_rsvps WHERE event_id = ?', event.id);
    });
    for (const userId of attendees) {
      notifier.notify({
        userId,
        actorId: me.id,
        kind: 'event_cancelled',
        data: { eventId: event.id, eventTitle: event.title },
        link: `/events/${event.id}`,
        dedupeKey: `event:${event.id}:cancelled`,
        collapse: { mode: 'once', withinMs: null },
      });
    }
    log.info('event cancelled', { eventId: event.id, by: me.id, attendees: attendees.length });
    const cancelled = findEvent(event.id);
    if (!cancelled) throw AppError.notFound('Event not found');
    return ok(c, toEvent(cancelled, me));
  });
}

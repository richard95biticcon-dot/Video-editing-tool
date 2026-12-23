import type { Migration } from '../../core/index.ts';

/** Tables of the messaging module. Append new migrations; never edit one that has shipped. */
export const migrations: Migration[] = [
  {
    id: 'messaging-001-conversations',
    sql: `
      CREATE TABLE messaging_conversations (
        id              TEXT PRIMARY KEY,
        kind            TEXT NOT NULL CHECK (kind IN ('direct', 'group')),
        title           TEXT NOT NULL DEFAULT '',
        -- direct conversations: the two member ids, sorted and joined with ":" (one conversation per pair)
        direct_key      TEXT UNIQUE,
        created_by      TEXT REFERENCES users (id) ON DELETE SET NULL,
        created_at      TEXT NOT NULL,
        last_message_id TEXT,
        last_message_at TEXT NOT NULL,
        -- set only on demo conversations, so the seed can run twice
        seed_key        TEXT UNIQUE
      );
      CREATE INDEX messaging_conversations_recent ON messaging_conversations (last_message_at DESC, id DESC);

      CREATE TABLE messaging_participants (
        conversation_id      TEXT NOT NULL REFERENCES messaging_conversations (id) ON DELETE CASCADE,
        user_id              TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        joined_at            TEXT NOT NULL,
        left_at              TEXT,
        last_read_message_id TEXT,
        muted                INTEGER NOT NULL DEFAULT 0 CHECK (muted IN (0, 1)),
        PRIMARY KEY (conversation_id, user_id)
      );
      CREATE INDEX messaging_participants_by_user ON messaging_participants (user_id, conversation_id);

      CREATE TABLE messaging_messages (
        id              TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES messaging_conversations (id) ON DELETE CASCADE,
        sender_id       TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        body            TEXT NOT NULL,
        created_at      TEXT NOT NULL,
        deleted_at      TEXT
      );
      CREATE INDEX messaging_messages_by_conversation ON messaging_messages (conversation_id, id);

      CREATE TABLE messaging_blocks (
        blocker_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        blocked_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (blocker_id, blocked_id)
      );
      CREATE INDEX messaging_blocks_by_blocked ON messaging_blocks (blocked_id);
    `,
  },
  {
    id: 'messaging-002-notifications',
    sql: `
      CREATE TABLE messaging_notifications (
        id         TEXT PRIMARY KEY,
        user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        -- the member-facing category (what preferences mute) and the exact kind (what the text is built from)
        type       TEXT NOT NULL,
        kind       TEXT NOT NULL,
        -- the latest member behind it, and every member collapsed into it (a JSON array of ids, latest first)
        actor_id   TEXT REFERENCES users (id) ON DELETE SET NULL,
        actor_ids  TEXT NOT NULL DEFAULT '[]',
        data       TEXT NOT NULL DEFAULT '{}',
        link       TEXT,
        dedupe_key TEXT,
        read_at    TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX messaging_notifications_by_user ON messaging_notifications (user_id, id);
      CREATE INDEX messaging_notifications_unread ON messaging_notifications (user_id) WHERE read_at IS NULL;
      CREATE INDEX messaging_notifications_dedupe ON messaging_notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

      CREATE TABLE messaging_notification_mutes (
        user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        type    TEXT NOT NULL,
        PRIMARY KEY (user_id, type)
      );
    `,
  },
  {
    id: 'messaging-003-events',
    sql: `
      CREATE TABLE messaging_events (
        id               TEXT PRIMARY KEY,
        title            TEXT NOT NULL,
        description      TEXT NOT NULL DEFAULT '',
        starts_at        TEXT NOT NULL,
        ends_at          TEXT NOT NULL,
        join_url         TEXT,
        host_id          TEXT REFERENCES users (id) ON DELETE SET NULL,
        min_tier         TEXT NOT NULL DEFAULT 'free' CHECK (min_tier IN ('free', 'pro', 'elite')),
        capacity         INTEGER CHECK (capacity IS NULL OR capacity > 0),
        status           TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
        created_by       TEXT REFERENCES users (id) ON DELETE SET NULL,
        created_at       TEXT NOT NULL,
        updated_at       TEXT NOT NULL,
        cancelled_at     TEXT,
        -- when the "tomorrow" and "starting soon" reminders went out (cleared when the event is rescheduled)
        reminder_day_at  TEXT,
        reminder_hour_at TEXT,
        -- set only on demo events, so the seed can run twice
        seed_key         TEXT UNIQUE
      );
      CREATE INDEX messaging_events_by_start ON messaging_events (starts_at, id);
      CREATE INDEX messaging_events_by_end ON messaging_events (ends_at, id);

      CREATE TABLE messaging_event_rsvps (
        event_id   TEXT NOT NULL REFERENCES messaging_events (id) ON DELETE CASCADE,
        user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (event_id, user_id)
      );
      CREATE INDEX messaging_event_rsvps_by_user ON messaging_event_rsvps (user_id);
    `,
  },
  {
    id: 'messaging-004-notification-subjects',
    sql: `
      -- The comments behind a "commented on your post" or "replied to your comment" notification, as a JSON array
      -- of [commentId, authorId] pairs (latest first), so it can be withdrawn when those comments are deleted.
      ALTER TABLE messaging_notifications ADD COLUMN subjects TEXT NOT NULL DEFAULT '[]';
      -- Finds every notification that points at one post when the post, or a comment under it, is deleted.
      CREATE INDEX messaging_notifications_by_link ON messaging_notifications (link) WHERE link IS NOT NULL;
    `,
  },
];

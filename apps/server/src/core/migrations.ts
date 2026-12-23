import type { Migration } from './db.ts';

/** Tables owned by the server core. Append new migrations; never edit one that has shipped. */
export const coreMigrations: Migration[] = [
  {
    id: 'core-001-users',
    sql: `
      CREATE TABLE users (
        id            TEXT PRIMARY KEY,
        email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
        handle        TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        name          TEXT NOT NULL,
        headline      TEXT NOT NULL DEFAULT '',
        bio           TEXT NOT NULL DEFAULT '',
        avatar_url    TEXT,
        role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'moderator', 'admin')),
        tier          TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'pro', 'elite')),
        xp            INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
        level         INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
        streak        INTEGER NOT NULL DEFAULT 0 CHECK (streak >= 0),
        onboarded     INTEGER NOT NULL DEFAULT 0 CHECK (onboarded IN (0, 1)),
        onboarded_at  TEXT,
        business      TEXT NOT NULL DEFAULT '{}',
        settings      TEXT NOT NULL DEFAULT '{}',
        ai_credits    INTEGER NOT NULL DEFAULT 0 CHECK (ai_credits >= 0),
        status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
        created_at    TEXT NOT NULL,
        updated_at    TEXT NOT NULL,
        last_seen_at  TEXT
      );
      CREATE INDEX users_created_at ON users (created_at);
      CREATE INDEX users_xp ON users (xp DESC);
    `,
  },
  {
    id: 'core-002-sessions',
    sql: `
      CREATE TABLE sessions (
        id           TEXT PRIMARY KEY,
        token_hash   TEXT NOT NULL UNIQUE,
        user_id      TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        user_agent   TEXT NOT NULL DEFAULT '',
        ip           TEXT NOT NULL DEFAULT '',
        created_at   TEXT NOT NULL,
        refreshed_at TEXT NOT NULL,
        expires_at   TEXT NOT NULL
      );
      CREATE INDEX sessions_user_id ON sessions (user_id);
      CREATE INDEX sessions_expires_at ON sessions (expires_at);
    `,
  },
  {
    id: 'core-003-settings',
    sql: `
      CREATE TABLE settings (
        key        TEXT PRIMARY KEY,
        value      TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    // A closed account is a third status. SQLite cannot change a CHECK constraint in place, so the column is
    // replaced: rename, add the new definition, copy, drop. No row of any other table is touched.
    id: 'core-004-user-status-deleted',
    sql: `
      ALTER TABLE users RENAME COLUMN status TO status_before_004;
      ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'deleted'));
      UPDATE users SET status = status_before_004;
      ALTER TABLE users DROP COLUMN status_before_004;
    `,
  },
  {
    // One-time links an admin issues so a member can choose a new password. Only the hash of a token is kept.
    id: 'core-005-password-resets',
    sql: `
      CREATE TABLE password_resets (
        id         TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL UNIQUE,
        user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_by TEXT,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );
      CREATE INDEX password_resets_user_id ON password_resets (user_id);
    `,
  },
];

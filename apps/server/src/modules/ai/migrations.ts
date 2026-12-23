import type { Migration } from '../../core/index.ts';

export const migrations: Migration[] = [
  {
    id: 'ai-001-init',
    sql: `
      -- A member's own API key ("bring your own credits"). Only the encrypted key is stored.
      CREATE TABLE ai_user_keys (
        user_id      TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
        sealed_key   TEXT NOT NULL,
        masked_key   TEXT NOT NULL,
        status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invalid')),
        model        TEXT,
        created_at   TEXT NOT NULL,
        updated_at   TEXT NOT NULL,
        last_used_at TEXT
      );

      -- Every change to a member's AI credit balance made by this module.
      CREATE TABLE ai_credit_ledger (
        id            TEXT PRIMARY KEY,
        user_id       TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        kind          TEXT NOT NULL CHECK (kind IN ('usage', 'monthly_topup', 'plan_change', 'admin_grant')),
        delta         INTEGER NOT NULL,
        balance_after INTEGER NOT NULL,
        note          TEXT NOT NULL DEFAULT '',
        usage_id      TEXT,
        created_at    TEXT NOT NULL
      );
      CREATE INDEX ai_credit_ledger_by_user ON ai_credit_ledger (user_id, id);

      -- The calendar month (UTC, YYYY-MM) a member's balance was last topped up for.
      CREATE TABLE ai_credit_periods (
        user_id    TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
        period     TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- One row per model request.
      CREATE TABLE ai_usage (
        id                 TEXT PRIMARY KEY,
        user_id            TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        feature            TEXT NOT NULL,
        model              TEXT NOT NULL,
        connection         TEXT NOT NULL CHECK (connection IN ('platform', 'own')),
        input_tokens       INTEGER NOT NULL DEFAULT 0,
        output_tokens      INTEGER NOT NULL DEFAULT 0,
        cache_read_tokens  INTEGER NOT NULL DEFAULT 0,
        cache_write_tokens INTEGER NOT NULL DEFAULT 0,
        credits            INTEGER NOT NULL DEFAULT 0,
        duration_ms        INTEGER NOT NULL DEFAULT 0,
        stop_reason        TEXT NOT NULL DEFAULT '',
        created_at         TEXT NOT NULL
      );
      CREATE INDEX ai_usage_by_user ON ai_usage (user_id, created_at);
      CREATE INDEX ai_usage_by_time ON ai_usage (created_at);

      CREATE TABLE ai_conversations (
        id         TEXT PRIMARY KEY,
        user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        title      TEXT NOT NULL,
        lesson_id  TEXT,
        demo       INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX ai_conversations_by_user ON ai_conversations (user_id, updated_at);
      CREATE INDEX ai_conversations_by_lesson ON ai_conversations (user_id, lesson_id);

      CREATE TABLE ai_messages (
        id              TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES ai_conversations (id) ON DELETE CASCADE,
        role            TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content         TEXT NOT NULL,
        status          TEXT NOT NULL DEFAULT 'complete' CHECK (status IN ('complete', 'stopped', 'truncated', 'refused')),
        credits         INTEGER NOT NULL DEFAULT 0,
        created_at      TEXT NOT NULL
      );
      CREATE INDEX ai_messages_by_conversation ON ai_messages (conversation_id, id);

      CREATE TABLE ai_tool_runs (
        id         TEXT PRIMARY KEY,
        user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        tool_id    TEXT NOT NULL,
        input      TEXT NOT NULL,
        output     TEXT NOT NULL,
        subject    TEXT NOT NULL DEFAULT '',
        credits    INTEGER NOT NULL DEFAULT 0,
        demo       INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX ai_tool_runs_by_user ON ai_tool_runs (user_id, tool_id, id);
    `,
  },
  {
    id: 'ai-002-period-grants',
    sql: `
      -- The highest plan allowance the member was given in "period", so that a plan change adds only what the
      -- month has not given yet. NULL on rows written before this column: the plan held at the time is assumed.
      ALTER TABLE ai_credit_periods ADD COLUMN granted INTEGER;
    `,
  },
];

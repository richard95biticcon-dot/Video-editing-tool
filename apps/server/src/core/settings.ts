import type { z } from 'zod';
import type { Db } from './db.ts';
import { nowIso } from './ids.ts';
import type { Logger } from './logger.ts';

/** A typed handle on one stored setting, created with `ctx.settings.define(...)`. */
export interface Setting<T> {
  readonly key: string;
  /** The stored value, or the default when nothing valid is stored. */
  get(): T;
  set(value: T): void;
  reset(): void;
}

export interface SettingsStore {
  /** Raw read: the stored JSON value, or `fallback` when the key is not set. */
  get<T>(key: string, fallback: T): T;
  get<T>(key: string): T | undefined;
  /** Stores any JSON-serializable value. */
  set(key: string, value: unknown): void;
  delete(key: string): void;
  has(key: string): boolean;
  /**
   * Declares a setting with a schema and a default. Keys are namespaced by owner: "ai.connection", "billing.plans".
   * Reads are validated, so a stale or hand-edited value can never reach module code in the wrong shape.
   */
  define<S extends z.ZodType>(key: string, schema: S, fallback: z.output<S>): Setting<z.output<S>>;
}

export function createSettingsStore(db: Db, log: Logger): SettingsStore {
  // Settings are few and read on hot paths (e.g. /api/config), so they are cached; this process is the only writer.
  const cache = new Map<string, unknown>();
  for (const row of db.all<{ key: string; value: string }>('SELECT key, value FROM settings')) {
    try {
      cache.set(row.key, JSON.parse(row.value));
    } catch {
      log.warn(`Ignoring setting "${row.key}": the stored value is not valid JSON`);
    }
  }

  const store: SettingsStore = {
    get<T>(key: string, fallback?: T): T | undefined {
      return cache.has(key) ? (cache.get(key) as T) : fallback;
    },
    set(key, value) {
      const json = JSON.stringify(value);
      if (json === undefined) throw new Error(`Setting "${key}" must be JSON-serializable`);
      db.run(
        `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        key,
        json,
        nowIso(),
      );
      cache.set(key, JSON.parse(json));
    },
    delete(key) {
      db.run('DELETE FROM settings WHERE key = ?', key);
      cache.delete(key);
    },
    has: (key) => cache.has(key),
    define(key, schema, fallback) {
      return {
        key,
        get() {
          if (!cache.has(key)) return fallback;
          const parsed = schema.safeParse(cache.get(key));
          if (parsed.success) return parsed.data;
          log.warn(`Setting "${key}" does not match its schema; using the default`);
          return fallback;
        },
        set(value) {
          store.set(key, schema.parse(value));
        },
        reset() {
          store.delete(key);
        },
      };
    },
  };
  return store;
}

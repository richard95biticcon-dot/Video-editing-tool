import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { DatabaseSync, StatementSync } from 'node:sqlite';
import type { Logger } from './logger.ts';
import { nowIso } from './ids.ts';

/** Values that can be bound to a statement. Booleans are stored as 0/1 and undefined as NULL. */
export type SqlParam = string | number | bigint | boolean | null | undefined | Uint8Array;
/** Named parameters: `db.get('... WHERE id = :id', { id })`. */
export type SqlNamedParams = Record<string, SqlParam>;
type SqlBindable = string | number | bigint | null | Uint8Array;

export interface RunResult {
  /** rows inserted, updated or deleted */
  changes: number;
  lastInsertRowid: number;
}

/** One append-only schema change. Give it either `sql` (one or more statements) or `up` for anything procedural. */
export interface Migration {
  /** globally unique and namespaced by its owner: "core-001-users", "learning-003-notes" */
  id: string;
  sql?: string;
  up?: (db: Db) => void;
}

export interface MigrationSet {
  /** owner of the migrations: "core" or a module name; every id must start with `${owner}-` */
  owner: string;
  migrations: Migration[];
}

export interface Db {
  /** First row or undefined. */
  get<T = Record<string, unknown>>(sql: string, ...params: SqlParam[] | [SqlNamedParams]): T | undefined;
  /** Every row. */
  all<T = Record<string, unknown>>(sql: string, ...params: SqlParam[] | [SqlNamedParams]): T[];
  /** INSERT / UPDATE / DELETE. */
  run(sql: string, ...params: SqlParam[] | [SqlNamedParams]): RunResult;
  /** One or more statements without parameters (DDL). */
  exec(sql: string): void;
  /**
   * Runs `fn` atomically: commits when it returns, rolls back when it throws. Calls can be nested
   * (inner calls become savepoints). `fn` must be synchronous — never await inside a transaction.
   */
  transaction<T>(fn: () => T): T;
  /** The underlying node:sqlite handle, for the rare case the helpers are not enough. */
  readonly raw: DatabaseSync;
  close(): void;
}

/**
 * node:sqlite still prints an ExperimentalWarning on first load. Load it through getBuiltinModule (which also
 * keeps bundlers and test runners from trying to resolve it) and silence exactly that one warning.
 */
function loadSqlite(): typeof import('node:sqlite') {
  const original = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    const message = typeof warning === 'string' ? warning : warning.message;
    if (message.includes('SQLite is an experimental feature')) return;
    (original as (...args: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    const sqlite = process.getBuiltinModule('node:sqlite');
    if (!sqlite) throw new Error('This Node.js build has no node:sqlite module. Node 22.13 or newer is required.');
    return sqlite;
  } finally {
    process.emitWarning = original;
  }
}

const STATEMENT_CACHE_SIZE = 500;

function toBindable(value: SqlParam): SqlBindable {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

function isNamedParams(params: SqlParam[] | [SqlNamedParams]): params is [SqlNamedParams] {
  const first = params[0];
  return params.length === 1 && typeof first === 'object' && first !== null && !(first instanceof Uint8Array);
}

export function openDatabase(path: string): Db {
  const { DatabaseSync: Database } = loadSqlite();
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const raw = new Database(path);
  raw.exec('PRAGMA journal_mode = WAL');
  raw.exec('PRAGMA synchronous = NORMAL');
  raw.exec('PRAGMA foreign_keys = ON');
  raw.exec('PRAGMA busy_timeout = 5000');

  const statements = new Map<string, StatementSync>();
  const prepare = (sql: string): StatementSync => {
    let statement = statements.get(sql);
    if (statement) {
      // refresh recency so hot statements survive eviction
      statements.delete(sql);
    } else {
      statement = raw.prepare(sql);
      if (statements.size >= STATEMENT_CACHE_SIZE) {
        const oldest = statements.keys().next().value;
        if (oldest !== undefined) statements.delete(oldest);
      }
    }
    statements.set(sql, statement);
    return statement;
  };

  const bind = (params: SqlParam[] | [SqlNamedParams]): [Record<string, SqlBindable>] | SqlBindable[] => {
    if (isNamedParams(params)) {
      const named: Record<string, SqlBindable> = {};
      for (const [key, value] of Object.entries(params[0])) named[key] = toBindable(value);
      return [named];
    }
    return (params as SqlParam[]).map(toBindable);
  };

  let depth = 0;
  let savepointSeq = 0;

  const db: Db = {
    raw,
    get<T>(sql: string, ...params: SqlParam[] | [SqlNamedParams]): T | undefined {
      const bound = bind(params) as SqlBindable[];
      return prepare(sql).get(...bound) as T | undefined;
    },
    all<T>(sql: string, ...params: SqlParam[] | [SqlNamedParams]): T[] {
      const bound = bind(params) as SqlBindable[];
      return prepare(sql).all(...bound) as T[];
    },
    run(sql: string, ...params: SqlParam[] | [SqlNamedParams]): RunResult {
      const bound = bind(params) as SqlBindable[];
      const result = prepare(sql).run(...bound);
      return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid) };
    },
    exec(sql: string): void {
      raw.exec(sql);
    },
    transaction<T>(fn: () => T): T {
      if (depth === 0) {
        raw.exec('BEGIN IMMEDIATE');
        depth = 1;
        try {
          const result = fn();
          if (result instanceof Promise) {
            throw new Error('db.transaction() callbacks must be synchronous: do not return a promise');
          }
          raw.exec('COMMIT');
          return result;
        } catch (err) {
          raw.exec('ROLLBACK');
          throw err;
        } finally {
          depth = 0;
        }
      }
      const savepoint = `sp_${++savepointSeq}`;
      raw.exec(`SAVEPOINT ${savepoint}`);
      depth += 1;
      try {
        const result = fn();
        if (result instanceof Promise) {
          throw new Error('db.transaction() callbacks must be synchronous: do not return a promise');
        }
        raw.exec(`RELEASE ${savepoint}`);
        return result;
      } catch (err) {
        raw.exec(`ROLLBACK TO ${savepoint}`);
        raw.exec(`RELEASE ${savepoint}`);
        throw err;
      } finally {
        depth -= 1;
      }
    },
    close(): void {
      statements.clear();
      if (raw.isOpen) {
        try {
          raw.exec('PRAGMA optimize');
        } catch {
          // optimizing is best-effort
        }
        raw.close();
      }
    },
  };
  return db;
}

const MIGRATION_ID_RE = /^[a-z][a-z0-9]*-\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * A fingerprint of a migration, used only to warn when an applied one is edited. SQL is hashed as written. A
 * migration written as code is not: the text of a function differs between the source run by `tsx` and the
 * bundled server (and between two builds), so hashing it would report an edit that never happened every time
 * a database changes hands between them. Code migrations are therefore only checked for still being code.
 */
const CODE_MIGRATION_CHECKSUM = 'code';
const checksum = (migration: Migration): string =>
  migration.sql ? createHash('sha256').update(migration.sql).digest('hex').slice(0, 16) : CODE_MIGRATION_CHECKSUM;

export interface MigrationReport {
  applied: string[];
  /** migrations whose text changed after they were applied (the change was NOT applied) */
  edited: string[];
}

/**
 * Applies every migration that has not run yet, in the order given (core first, then modules in registry order).
 * Migrations are append-only: an applied migration is never run again, so changing one has no effect — add a new one.
 */
export function runMigrations(db: Db, sets: MigrationSet[], log?: Logger): MigrationReport {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    checksum TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )`);

  const seen = new Set<string>();
  for (const set of sets) {
    for (const migration of set.migrations) {
      if (!MIGRATION_ID_RE.test(migration.id)) {
        throw new Error(`Migration id "${migration.id}" is not valid: use "<owner>-<3 digits>-<kebab-name>", e.g. "${set.owner}-001-init"`);
      }
      if (!migration.id.startsWith(`${set.owner}-`)) {
        throw new Error(`Migration "${migration.id}" belongs to "${set.owner}" and must be named "${set.owner}-NNN-<name>"`);
      }
      if (seen.has(migration.id)) throw new Error(`Duplicate migration id "${migration.id}"`);
      if (!migration.sql === !migration.up) throw new Error(`Migration "${migration.id}" must define exactly one of "sql" or "up"`);
      seen.add(migration.id);
    }
  }

  const done = new Map(
    db.all<{ id: string; checksum: string }>('SELECT id, checksum FROM _migrations').map((row) => [row.id, row.checksum]),
  );
  const report: MigrationReport = { applied: [], edited: [] };

  for (const set of sets) {
    for (const migration of set.migrations) {
      const sum = checksum(migration);
      const previous = done.get(migration.id);
      if (previous !== undefined) {
        // Databases created before code migrations stopped being hashed hold a 16-character hash for them.
        const legacyCodeSum = sum === CODE_MIGRATION_CHECKSUM && /^[0-9a-f]{16}$/.test(previous);
        if (previous !== sum && !legacyCodeSum) {
          report.edited.push(migration.id);
          log?.warn(
            `Migration "${migration.id}" was edited after it was applied. The change has NOT been applied: ` +
              'add a new migration instead (or delete the development database to start over).',
          );
        }
        continue;
      }
      try {
        db.transaction(() => {
          if (migration.sql) db.exec(migration.sql);
          else migration.up?.(db);
          db.run('INSERT INTO _migrations (id, owner, checksum, applied_at) VALUES (?, ?, ?, ?)', migration.id, set.owner, sum, nowIso());
        });
      } catch (err) {
        throw new Error(`Migration "${migration.id}" failed: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
      }
      report.applied.push(migration.id);
    }
  }
  if (report.applied.length > 0) log?.info(`Applied ${report.applied.length} migration(s)`, { ids: report.applied });
  return report;
}

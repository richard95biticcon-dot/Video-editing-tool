import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { type Db, type MigrationSet, openDatabase, runMigrations } from '../src/core/db.ts';
import type { ServerModule } from '../src/core/index.ts';
import { createLogger } from '../src/core/logger.ts';
import { coreMigrations } from '../src/core/migrations.ts';
import { createTestApp } from '../src/testing.ts';

const dirs: string[] = [];
const open: Db[] = [];
const tempDb = (): Db => {
  const dir = mkdtempSync(join(tmpdir(), 'guild-db-'));
  dirs.push(dir);
  const db = openDatabase(join(dir, 'nested', 'test.sqlite'));
  open.push(db);
  return db;
};
afterEach(() => {
  for (const db of open.splice(0)) db.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const notes: MigrationSet = {
  owner: 'notes',
  migrations: [
    { id: 'notes-001-init', sql: 'CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT NOT NULL, pinned INTEGER NOT NULL DEFAULT 0, author TEXT)' },
    { id: 'notes-002-tags', up: (db) => db.exec('CREATE TABLE note_tags (note_id INTEGER NOT NULL REFERENCES notes (id) ON DELETE CASCADE, tag TEXT NOT NULL)') },
  ],
};

describe('database helpers', () => {
  it('opens in WAL mode with foreign keys and a busy timeout', () => {
    const db = tempDb();
    expect(db.get<{ journal_mode: string }>('PRAGMA journal_mode')?.journal_mode).toBe('wal');
    expect(db.get<{ foreign_keys: number }>('PRAGMA foreign_keys')?.foreign_keys).toBe(1);
    expect(db.get<{ timeout: number }>('PRAGMA busy_timeout')?.timeout).toBe(5000);
  });

  it('supports full-text search (FTS5)', () => {
    const db = tempDb();
    db.exec('CREATE VIRTUAL TABLE docs USING fts5(title, body)');
    db.run('INSERT INTO docs (title, body) VALUES (?, ?)', 'Offers', 'the value equation and guarantees');
    expect(db.all<{ title: string }>('SELECT title FROM docs WHERE docs MATCH ?', 'guarantees')).toEqual([{ title: 'Offers' }]);
  });

  it('get / all / run with positional and named parameters, booleans and undefined', () => {
    const db = tempDb();
    runMigrations(db, [notes]);
    const inserted = db.run('INSERT INTO notes (body, pinned, author) VALUES (?, ?, ?)', 'first', true, undefined);
    expect(inserted).toEqual({ changes: 1, lastInsertRowid: 1 });
    db.run('INSERT INTO notes (body, pinned, author) VALUES (:body, :pinned, :author)', { body: 'second', pinned: false, author: 'ada' });

    expect(db.get('SELECT body, pinned, author FROM notes WHERE id = ?', 1)).toEqual({ body: 'first', pinned: 1, author: null });
    expect(db.get<{ body: string }>('SELECT body FROM notes WHERE author = :author', { author: 'ada' })?.body).toBe('second');
    expect(db.get('SELECT body FROM notes WHERE id = ?', 99)).toBeUndefined();
    expect(db.all<{ id: number }>('SELECT id FROM notes ORDER BY id').map((row) => row.id)).toEqual([1, 2]);
    expect(db.run('UPDATE notes SET pinned = 0').changes).toBe(2);
  });

  it('commits a transaction that returns and rolls back one that throws', () => {
    const db = tempDb();
    runMigrations(db, [notes]);
    const id = db.transaction(() => db.run('INSERT INTO notes (body) VALUES (?)', 'kept').lastInsertRowid);
    expect(id).toBe(1);

    expect(() =>
      db.transaction(() => {
        db.run('INSERT INTO notes (body) VALUES (?)', 'lost');
        throw new Error('nope');
      }),
    ).toThrow('nope');
    expect(db.all('SELECT body FROM notes')).toEqual([{ body: 'kept' }]);
  });

  it('nests transactions as savepoints', () => {
    const db = tempDb();
    runMigrations(db, [notes]);
    db.transaction(() => {
      db.run('INSERT INTO notes (body) VALUES (?)', 'outer');
      try {
        db.transaction(() => {
          db.run('INSERT INTO notes (body) VALUES (?)', 'inner');
          throw new Error('inner failed');
        });
      } catch {
        // the outer transaction decides to carry on
      }
      db.transaction(() => db.run('INSERT INTO notes (body) VALUES (?)', 'inner ok'));
    });
    expect(db.all<{ body: string }>('SELECT body FROM notes ORDER BY id').map((row) => row.body)).toEqual(['outer', 'inner ok']);
  });

  it('refuses asynchronous transaction callbacks', () => {
    const db = tempDb();
    runMigrations(db, [notes]);
    expect(() => db.transaction(async () => db.run('INSERT INTO notes (body) VALUES (?)', 'async'))).toThrow(/synchronous/);
    expect(db.all('SELECT * FROM notes')).toEqual([]);
  });

  it('enforces foreign keys', () => {
    const db = tempDb();
    runMigrations(db, [notes]);
    expect(() => db.run('INSERT INTO note_tags (note_id, tag) VALUES (?, ?)', 42, 'x')).toThrow(/FOREIGN KEY/);
  });
});

describe('migration runner', () => {
  it('applies migrations in order, once, and records them', () => {
    const db = tempDb();
    const first = runMigrations(db, [notes]);
    expect(first.applied).toEqual(['notes-001-init', 'notes-002-tags']);
    expect(runMigrations(db, [notes]).applied).toEqual([]);
    expect(db.all<{ id: string; owner: string }>('SELECT id, owner FROM _migrations ORDER BY id')).toEqual([
      { id: 'notes-001-init', owner: 'notes' },
      { id: 'notes-002-tags', owner: 'notes' },
    ]);
  });

  it('applies only what is new when migrations are appended, across owners', () => {
    const db = tempDb();
    runMigrations(db, [notes]);
    const grown: MigrationSet = { ...notes, migrations: [...notes.migrations, { id: 'notes-003-archived', sql: 'ALTER TABLE notes ADD COLUMN archived INTEGER NOT NULL DEFAULT 0' }] };
    const other: MigrationSet = { owner: 'tasks', migrations: [{ id: 'tasks-001-init', sql: 'CREATE TABLE tasks (id INTEGER PRIMARY KEY)' }] };
    expect(runMigrations(db, [grown, other]).applied).toEqual(['notes-003-archived', 'tasks-001-init']);
    expect(db.get('SELECT archived FROM notes')).toBeUndefined();
  });

  it('rolls a failing migration back completely and names it', () => {
    const db = tempDb();
    const bad: MigrationSet = {
      owner: 'bad',
      migrations: [
        { id: 'bad-001-ok', sql: 'CREATE TABLE fine (id INTEGER PRIMARY KEY)' },
        { id: 'bad-002-broken', sql: 'CREATE TABLE half (id INTEGER PRIMARY KEY); CREATE TABLE oops (' },
      ],
    };
    expect(() => runMigrations(db, [bad])).toThrow(/Migration "bad-002-broken" failed/);
    const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((row) => row.name);
    expect(tables).toContain('fine');
    expect(tables).not.toContain('half');
    expect(db.all<{ id: string }>('SELECT id FROM _migrations').map((row) => row.id)).toEqual(['bad-001-ok']);
  });

  it('insists on namespaced, unique ids with exactly one of sql or up', () => {
    const db = tempDb();
    const run = (owner: string, ...migrations: MigrationSet['migrations']) => () => runMigrations(db, [{ owner, migrations }]);
    expect(run('notes', { id: 'tasks-001-init', sql: 'SELECT 1' })).toThrow(/belongs to "notes"/);
    expect(run('notes', { id: 'Notes_1', sql: 'SELECT 1' })).toThrow(/not valid/);
    expect(run('notes', { id: 'notes-001-a', sql: 'SELECT 1' }, { id: 'notes-001-a', sql: 'SELECT 2' })).toThrow(/Duplicate migration id/);
    expect(run('notes', { id: 'notes-001-a' })).toThrow(/exactly one/);
    expect(run('notes', { id: 'notes-001-a', sql: 'SELECT 1', up: () => {} })).toThrow(/exactly one/);
  });

  it('warns, and changes nothing, when an applied migration is edited', () => {
    const db = tempDb();
    runMigrations(db, [notes]);
    const warnings: string[] = [];
    const log = createLogger('warn', (_level, line) => warnings.push(line));
    const edited: MigrationSet = { owner: 'notes', migrations: [{ id: 'notes-001-init', sql: 'CREATE TABLE notes (id INTEGER PRIMARY KEY, changed TEXT)' }, notes.migrations[1]!] };
    const report = runMigrations(db, [edited], log);
    expect(report).toEqual({ applied: [], edited: ['notes-001-init'] });
    expect(warnings.join('\n')).toContain('was edited after it was applied');
    expect(db.get('SELECT body FROM notes')).toBeUndefined();
  });

  it('does not mistake a rebuilt code migration for an edited one', () => {
    // The same migration, as its function reads in the source and as a bundler might rewrite it.
    const db = tempDb();
    const source: MigrationSet = { owner: 'tags', migrations: [{ id: 'tags-001-init', up: (d) => d.exec('CREATE TABLE tags (id INTEGER PRIMARY KEY)') }] };
    const bundled: MigrationSet = { owner: 'tags', migrations: [{ id: 'tags-001-init', up: (db2) => void db2.exec('CREATE TABLE tags (id INTEGER PRIMARY KEY)') }] };
    expect(runMigrations(db, [source])).toEqual({ applied: ['tags-001-init'], edited: [] });
    const warnings: string[] = [];
    expect(runMigrations(db, [bundled], createLogger('warn', (_level, line) => warnings.push(line)))).toEqual({ applied: [], edited: [] });
    expect(warnings).toEqual([]);

    // Replacing the code with SQL is still an edit.
    const rewritten: MigrationSet = { owner: 'tags', migrations: [{ id: 'tags-001-init', sql: 'CREATE TABLE tags (id INTEGER PRIMARY KEY)' }] };
    expect(runMigrations(db, [rewritten]).edited).toEqual(['tags-001-init']);
  });

  it('runs core migrations first, then each module in registry order, when the app starts', async () => {
    const calls: string[] = [];
    const moduleA: ServerModule = {
      name: 'alpha',
      migrations: [{ id: 'alpha-001-init', up: (db) => void (calls.push('alpha-001'), db.exec('CREATE TABLE alpha_items (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users (id))')) }],
      register: () => void calls.push('alpha.register'),
    };
    const moduleB: ServerModule = {
      name: 'beta',
      migrations: [{ id: 'beta-001-init', up: () => void calls.push('beta-001') }],
      register: () => void calls.push('beta.register'),
    };
    const t = createTestApp({ modules: [moduleA, moduleB] });
    try {
      expect(calls).toEqual(['alpha-001', 'beta-001', 'alpha.register', 'beta.register']);
      const ids = t.ctx.db.all<{ id: string }>('SELECT id FROM _migrations ORDER BY rowid').map((row) => row.id);
      expect(ids).toEqual([...coreMigrations.map((migration) => migration.id), 'alpha-001-init', 'beta-001-init']);
      const tables = t.ctx.db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((row) => row.name);
      expect(tables).toEqual(expect.arrayContaining(['users', 'sessions', 'settings', 'alpha_items']));
    } finally {
      await t.close();
    }
  });

  it('rejects a module whose migration is not in its own namespace', () => {
    const rogue: ServerModule = { name: 'rogue', migrations: [{ id: 'core-004-hijack', sql: 'DROP TABLE users' }], register() {} };
    expect(() => createTestApp({ modules: [rogue] })).toThrow(/belongs to "rogue"/);
  });
});

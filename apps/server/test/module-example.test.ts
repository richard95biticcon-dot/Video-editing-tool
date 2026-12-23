/**
 * A complete feature module and its tests, written exactly the way the real modules in `src/modules/<name>/`
 * are. It is the source of the examples in CLAUDE.md ("Server conventions (as built)"): if this file passes,
 * the documentation is right. A real module imports from '../../core/index.ts' and '../../testing.ts'.
 */
import { type Page, canAccessLesson, requiredTierForLesson } from '@guild/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  type Ctx,
  type ServerModule,
  AppError,
  PageQuerySchema,
  authUser,
  decodeCursor,
  defineModule,
  newId,
  nowIso,
  ok,
  parseBody,
  parseQuery,
  requireAuth,
  requireRole,
  requireTier,
  toPage,
} from '../src/core/index.ts';
import { type TestApp, FIXTURE, createTestApp } from '../src/testing.ts';

// --- contract (a real module keeps this in packages/shared/src/<feature>.ts) ---------------------------------

const CreateBookmarkSchema = z.object({
  lessonId: z.string().min(3).max(200),
  note: z.string().trim().max(500).default(''),
});

interface Bookmark {
  id: string;
  lessonId: string;
  lessonTitle: string;
  note: string;
  createdAt: string;
}

// --- module -------------------------------------------------------------------------------------------------

interface BookmarkRow {
  id: string;
  user_id: string;
  lesson_id: string;
  note: string;
  created_at: string;
}

function toBookmark(ctx: Ctx, row: BookmarkRow): Bookmark {
  return {
    id: row.id,
    lessonId: row.lesson_id,
    // The library can change between requests (ctx.content.reload()), so look lessons up every time.
    lessonTitle: ctx.content.getLesson(row.lesson_id)?.title ?? 'Lesson no longer available',
    note: row.note,
    createdAt: row.created_at,
  };
}

const bookmarks: ServerModule = defineModule({
  name: 'bookmarks',
  migrations: [
    {
      id: 'bookmarks-001-init',
      sql: `
        CREATE TABLE bookmarks (
          id         TEXT PRIMARY KEY,
          user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
          lesson_id  TEXT NOT NULL,
          note       TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          UNIQUE (user_id, lesson_id)
        );
        CREATE INDEX bookmarks_by_user ON bookmarks (user_id, id);
      `,
    },
    // Shipped migrations are never edited. A later change is a new entry:
    {
      id: 'bookmarks-002-pinned',
      up(db) {
        db.exec('ALTER TABLE bookmarks ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0');
        db.run('UPDATE bookmarks SET pinned = 1 WHERE note <> ?', '');
      },
    },
  ],

  register(app, ctx) {
    const { db, bus, content, realtime, users } = ctx;
    const log = ctx.log.child('bookmarks');

    const limit = ctx.settings.define('bookmarks.limit', z.number().int().min(1).max(10_000), 500);

    app.post(
      '/api/bookmarks',
      requireAuth,
      ctx.rateLimit({ name: 'bookmarks.create', limit: 60, windowMs: 60_000 }),
      async (c) => {
        const me = authUser(c);
        const input = await parseBody(c, CreateBookmarkSchema);

        const lesson = content.getLesson(input.lessonId);
        if (!lesson) throw AppError.notFound('Lesson not found');
        if (!canAccessLesson(me.tier, lesson)) throw AppError.upgradeRequired(requiredTierForLesson(lesson));

        const count = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM bookmarks WHERE user_id = ?', me.id)?.n ?? 0;
        if (count >= limit.get()) throw AppError.conflict('You have reached the bookmark limit', { limit: limit.get() });

        const row: BookmarkRow = { id: newId(), user_id: me.id, lesson_id: lesson.id, note: input.note, created_at: nowIso() };
        const inserted = db.run(
          'INSERT OR IGNORE INTO bookmarks (id, user_id, lesson_id, note, created_at) VALUES (:id, :user_id, :lesson_id, :note, :created_at)',
          { ...row },
        );
        if (inserted.changes === 0) throw AppError.fieldConflict('lessonId', 'You already bookmarked this lesson');

        const bookmark = toBookmark(ctx, row);
        realtime.publish(me.id, { type: 'bookmark.created', data: bookmark });
        return ok(c, bookmark, 201);
      },
    );

    app.get('/api/bookmarks', requireAuth, (c) => {
      const me = authUser(c);
      const query = parseQuery(c, PageQuerySchema);
      const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
      // Ids sort by creation time, so "newest first" is ORDER BY id DESC. Fetch one extra row to learn if there is more.
      const rows = db.all<BookmarkRow>(
        `SELECT id, user_id, lesson_id, note, created_at FROM bookmarks
          WHERE user_id = ? AND (? IS NULL OR id < ?)
          ORDER BY id DESC LIMIT ?`,
        me.id,
        before,
        before,
        query.limit + 1,
      );
      const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
      const body: Page<Bookmark> = { items: page.items.map((row) => toBookmark(ctx, row)), nextCursor: page.nextCursor };
      return ok(c, body);
    });

    app.delete('/api/bookmarks/:id', requireAuth, (c) => {
      const me = authUser(c);
      // Scope every write to its owner: someone else's bookmark is "not found", never "forbidden".
      const removed = db.run('DELETE FROM bookmarks WHERE id = ? AND user_id = ?', c.req.param('id'), me.id);
      if (removed.changes === 0) throw AppError.notFound('Bookmark not found');
      return ok(c, {});
    });

    app.get('/api/bookmarks/export', requireTier('pro'), (c) => {
      const rows = db.all<BookmarkRow>('SELECT id, user_id, lesson_id, note, created_at FROM bookmarks WHERE user_id = ? ORDER BY id', authUser(c).id);
      return ok(c, { bookmarks: rows.map((row) => toBookmark(ctx, row)) });
    });

    app.get('/api/bookmarks/admin/top', requireRole('admin'), (c) => {
      const rows = db.all<{ lesson_id: string; n: number }>(
        'SELECT lesson_id, COUNT(*) AS n FROM bookmarks GROUP BY lesson_id ORDER BY n DESC, lesson_id LIMIT 10',
      );
      const savedBy = users.publicByIds(db.all<{ user_id: string }>('SELECT DISTINCT user_id FROM bookmarks').map((row) => row.user_id));
      return ok(c, { lessons: rows.map((row) => ({ lessonId: row.lesson_id, bookmarks: row.n })), members: [...savedBy.values()] });
    });

    // Other modules are reached through events only. Handlers may be async; a failure is logged, never propagated.
    bus.on('lesson.completed', ({ userId, lessonId }) => {
      const removed = db.run('DELETE FROM bookmarks WHERE user_id = ? AND lesson_id = ?', userId, lessonId);
      if (removed.changes > 0) {
        log.debug('bookmark cleared by completion', { userId, lessonId });
        realtime.publish(userId, { type: 'bookmark.removed', data: { lessonId } });
      }
    });

    ctx.stats.register('bookmarks', () => ({
      total: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM bookmarks')?.n ?? 0,
    }));
  },

  seed(ctx) {
    const first = ctx.content.lessons[0];
    if (!first) return;
    for (const user of ctx.db.all<{ id: string }>('SELECT id FROM users ORDER BY id LIMIT 3')) {
      ctx.db.run(
        'INSERT OR IGNORE INTO bookmarks (id, user_id, lesson_id, note, created_at) VALUES (?, ?, ?, ?, ?)',
        newId(),
        user.id,
        first.id,
        'Start here',
        nowIso(),
      );
    }
  },
});

// --- tests --------------------------------------------------------------------------------------------------

let t: TestApp;
beforeEach(() => {
  // In a module's own tests, plain `createTestApp()` loads every registered module, yours included.
  t = createTestApp({ modules: [bookmarks] });
});
afterEach(async () => {
  await t.close();
});

describe('example module: bookmarks', () => {
  it('creates, lists with cursor pagination and deletes', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    for (const lessonId of FIXTURE.lessons.slice(0, 3)) {
      const created = await ada.post<Bookmark>('/api/bookmarks', { lessonId, note: '  read again  ' });
      expect(created.status).toBe(201);
      expect(created.data).toMatchObject({ lessonId, note: 'read again' });
    }

    const first = await ada.get<Page<Bookmark>>('/api/bookmarks', { query: { limit: 2 } });
    expect(first.data.items.map((b) => b.lessonId)).toEqual([FIXTURE.lessons[2], FIXTURE.lessons[1]]);
    expect(first.data.nextCursor).not.toBeNull();
    const second = await ada.get<Page<Bookmark>>('/api/bookmarks', { query: { limit: 2, cursor: first.data.nextCursor ?? undefined } });
    expect(second.data.items.map((b) => b.lessonId)).toEqual([FIXTURE.lessons[0]]);
    expect(second.data.nextCursor).toBeNull();

    const target = second.data.items[0];
    expect((await ada.delete(`/api/bookmarks/${target?.id}`)).status).toBe(200);
    expect((await ada.delete(`/api/bookmarks/${target?.id}`)).error?.code).toBe('not_found');
  });

  it('rejects visitors, invalid input, unknown lessons, duplicates and other members', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();

    const visitor = await t.anon.post('/api/bookmarks', { lessonId: FIXTURE.freeLesson });
    expect(visitor.status).toBe(401);
    expect(visitor.error?.code).toBe('unauthorized');

    const invalid = await ada.post('/api/bookmarks', { lessonId: 'x', note: 'n'.repeat(501) });
    expect(invalid.status).toBe(400);
    expect(invalid.error?.code).toBe('bad_request');
    expect(invalid.error?.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: ['lessonId'] }), expect.objectContaining({ path: ['note'] })]),
    );

    expect((await ada.post('/api/bookmarks', { lessonId: 'offers/no-such-lesson' })).error?.code).toBe('not_found');

    const created = await ada.post<Bookmark>('/api/bookmarks', { lessonId: FIXTURE.freeLesson });
    const duplicate = await ada.post('/api/bookmarks', { lessonId: FIXTURE.freeLesson });
    expect(duplicate.status).toBe(409);
    expect(duplicate.error).toMatchObject({ code: 'conflict', details: { field: 'lessonId' } });

    expect((await grace.delete(`/api/bookmarks/${created.data.id}`)).status).toBe(404);
  });

  it('enforces plans and roles', async () => {
    const free = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });
    const admin = await t.signUp({ role: 'admin' });

    const locked = await free.post('/api/bookmarks', { lessonId: FIXTURE.proLesson });
    expect(locked.status).toBe(402);
    expect(locked.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });
    expect((await pro.post('/api/bookmarks', { lessonId: FIXTURE.proLesson })).status).toBe(201);

    expect((await free.get('/api/bookmarks/export')).error?.code).toBe('upgrade_required');
    expect((await pro.get<{ bookmarks: Bookmark[] }>('/api/bookmarks/export')).data.bookmarks).toHaveLength(1);

    expect((await pro.get('/api/bookmarks/admin/top')).status).toBe(403);
    const top = await admin.get<{ lessons: { lessonId: string; bookmarks: number }[]; members: { handle: string }[] }>('/api/bookmarks/admin/top');
    expect(top.data.lessons).toEqual([{ lessonId: FIXTURE.proLesson, bookmarks: 1 }]);
    expect(top.data.members.map((member) => member.handle)).toEqual([pro.handle]);
  });

  it('works for the browser client too: cookie plus the X-Guild-Client header', async () => {
    const ada = await t.signUp();
    expect((await ada.browser.post('/api/bookmarks', { lessonId: FIXTURE.freeLesson })).status).toBe(201);
    expect((await ada.browser.get<Page<Bookmark>>('/api/bookmarks')).data.items).toHaveLength(1);
  });

  it('reacts to domain events from other modules and reports stats', async () => {
    const ada = await t.signUp();
    await ada.post('/api/bookmarks', { lessonId: FIXTURE.freeLesson });
    expect(t.ctx.stats.collect().bookmarks).toEqual({ total: 1 });

    t.ctx.bus.emit('lesson.completed', { userId: ada.id, lessonId: FIXTURE.freeLesson, trackId: 'offers', firstTime: true });
    await t.settled();

    expect((await ada.get<Page<Bookmark>>('/api/bookmarks')).data.items).toEqual([]);
    expect(t.ctx.stats.collect().bookmarks).toEqual({ total: 0 });
  });

  it('pushes realtime messages to the member', async () => {
    const ada = await t.signUp();
    const inbox = await ada.listen();

    await ada.post('/api/bookmarks', { lessonId: FIXTURE.freeLesson, note: 'Reread this' });
    expect(await inbox.next<Bookmark>('bookmark.created')).toMatchObject({ data: { lessonId: FIXTURE.freeLesson, note: 'Reread this' } });

    t.ctx.bus.emit('lesson.completed', { userId: ada.id, lessonId: FIXTURE.freeLesson, trackId: 'offers', firstTime: true });
    expect(await inbox.next('bookmark.removed')).toEqual({ type: 'bookmark.removed', data: { lessonId: FIXTURE.freeLesson } });
  });

  it('reads typed settings, runs its migrations in order and seeds idempotently', async () => {
    const ada = await t.signUp();
    t.ctx.settings.set('bookmarks.limit', 1);
    await ada.post('/api/bookmarks', { lessonId: FIXTURE.lessons[0] });
    expect((await ada.post('/api/bookmarks', { lessonId: FIXTURE.lessons[1] })).error).toMatchObject({ code: 'conflict', details: { limit: 1 } });

    const applied = t.ctx.db.all<{ id: string }>("SELECT id FROM _migrations WHERE owner = 'bookmarks' ORDER BY rowid").map((row) => row.id);
    expect(applied).toEqual(['bookmarks-001-init', 'bookmarks-002-pinned']);

    const grace = await t.signUp();
    await bookmarks.seed?.(t.ctx);
    await bookmarks.seed?.(t.ctx);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM bookmarks WHERE user_id = ?', grace.id)?.n).toBe(1);
  });
});

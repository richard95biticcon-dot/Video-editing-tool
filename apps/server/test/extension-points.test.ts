/**
 * One small test per extension point a feature module builds on. If one of these fails, every team is blocked:
 * fix the core, not the test. Each uses the public surface only (`core/index.ts`, `testing.ts`, `@guild/shared`).
 */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RealtimeMessage } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { AppError, authUser, defineModule, ok, requireTier } from '../src/core/index.ts';
import { type TestApp, FIXTURE, createTestApp } from '../src/testing.ts';

let t: TestApp;
afterEach(async () => {
  await t.close();
});

/** Reads `data:` frames from an open /api/stream response until `count` messages arrived. */
async function readMessages(res: Response, count: number): Promise<RealtimeMessage[]> {
  const reader = res.body?.getReader();
  if (!reader) throw new Error('The response has no body');
  const decoder = new TextDecoder();
  const messages: RealtimeMessage[] = [];
  let buffer = '';
  while (messages.length < count) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';
    for (const frame of frames) {
      const data = frame.split('\n').find((line) => line.startsWith('data: '));
      if (data) messages.push(JSON.parse(data.slice(6)) as RealtimeMessage);
    }
  }
  await reader.cancel();
  return messages;
}

describe('extension points', () => {
  it('migrations: a module migration runs at start-up, after the core tables exist', async () => {
    const notes = defineModule({
      name: 'notes',
      migrations: [
        {
          id: 'notes-001-init',
          sql: 'CREATE TABLE notes (id INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE, body TEXT NOT NULL)',
        },
        { id: 'notes-002-pinned', up: (db) => db.exec('ALTER TABLE notes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0') },
      ],
      register() {},
    });
    t = createTestApp({ modules: [notes] });
    const ada = await t.signUp();

    t.ctx.db.run('INSERT INTO notes (user_id, body) VALUES (?, ?)', ada.id, 'hello');
    expect(t.ctx.db.get('SELECT body, pinned FROM notes WHERE user_id = ?', ada.id)).toEqual({ body: 'hello', pinned: 0 });
    expect(t.ctx.db.all<{ id: string }>("SELECT id FROM _migrations WHERE owner = 'notes' ORDER BY id").map((row) => row.id)).toEqual([
      'notes-001-init',
      'notes-002-pinned',
    ]);
  });

  it('bus: emit reaches a subscriber, and a throwing subscriber breaks neither the emitter nor the others', () => {
    t = createTestApp({ modules: [] });
    const seen: string[] = [];
    t.ctx.bus.on('lesson.completed', () => {
      throw new Error('a broken subscriber');
    });
    t.ctx.bus.on('lesson.completed', ({ lessonId }) => void seen.push(lessonId));

    expect(() =>
      t.ctx.bus.emit('lesson.completed', { userId: 'u1', lessonId: FIXTURE.freeLesson, trackId: 'offers', firstTime: true }),
    ).not.toThrow();
    expect(seen).toEqual([FIXTURE.freeLesson]);
  });

  it('realtime: publish reaches a connected /api/stream client', async () => {
    t = createTestApp({ modules: [] });
    const ada = await t.signUp();
    const stream = await ada.raw('GET', '/api/stream');
    expect(stream.status).toBe(200);

    t.ctx.realtime.publish(ada.id, { type: 'notes.created', data: { id: 'n1' } });

    expect(await readMessages(stream, 2)).toEqual([
      { type: 'stream.ready', data: {} },
      { type: 'notes.created', data: { id: 'n1' } },
    ]);
  });

  it('realtime: the core tells a member when their own account changed (me.updated)', async () => {
    t = createTestApp({ modules: [] });
    const ada = await t.signUp();
    const stream = await ada.raw('GET', '/api/stream');

    t.ctx.users.setTier(ada.id, 'pro', { source: 'test', aiCredits: 600 });
    t.ctx.users.adjustCredits(ada.id, -5);
    t.ctx.users.update(ada.id, { xp: 40 });

    const messages = await readMessages(stream, 4);
    expect(messages.map((message) => message.type)).toEqual(['stream.ready', 'me.updated', 'me.updated', 'me.updated']);
  });

  it('requireTier: answers 402 upgrade_required with the tier that is needed', async () => {
    const gated = defineModule({
      name: 'gated',
      migrations: [],
      register(app) {
        app.get('/api/gated/pro', requireTier('pro'), (c) => ok(c, { tier: authUser(c).tier }));
      },
    });
    t = createTestApp({ modules: [gated] });
    const free = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });

    const refused = await free.get('/api/gated/pro');
    expect(refused.status).toBe(402);
    expect(refused.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });
    expect((await pro.get<{ tier: string }>('/api/gated/pro')).data).toEqual({ tier: 'pro' });
    expect((await t.anon.get('/api/gated/pro')).status).toBe(401);
  });

  it('registrationGuards: a guard can reject a sign-up before the member is created', async () => {
    const invites = defineModule({
      name: 'invites',
      migrations: [],
      register(_app, ctx) {
        ctx.registrationGuards.push(({ input }) => {
          if (input.email.endsWith('@blocked.example')) throw new AppError('forbidden', 'Sign-ups from this address are not accepted');
        });
      },
    });
    t = createTestApp({ modules: [invites] });
    const body = { password: 'correct-horse-battery', name: 'Ada' };

    const refused = await t.anon.post('/api/auth/register', { ...body, email: 'ada@blocked.example' });
    expect(refused.status).toBe(403);
    expect(refused.error?.message).toBe('Sign-ups from this address are not accepted');
    expect(t.ctx.users.count()).toBe(0);
    expect((await t.anon.post('/api/auth/register', { ...body, email: 'ada@example.com' })).status).toBe(201);
  });

  it('stats: a registered group shows up in collect() next to the core groups', () => {
    const counted = defineModule({
      name: 'counted',
      migrations: [],
      register(_app, ctx) {
        ctx.stats.register('counted', () => ({ things: 3 }));
      },
    });
    t = createTestApp({ modules: [counted] });

    expect(t.ctx.stats.names()).toEqual(['members', 'library', 'counted']);
    expect(t.ctx.stats.collect().counted).toEqual({ things: 3 });
  });

  it('secrets: a stored key round-trips, and is unreadable under another APP_SECRET', async () => {
    t = createTestApp({ modules: [] });
    const key = 'sk-ant-api03-example-key-0123456789';
    const sealed = t.ctx.secrets.encrypt(key);

    expect(sealed).not.toContain(key);
    expect(t.ctx.secrets.decrypt(sealed)).toBe(key);
    expect(t.ctx.secrets.mask(key)).toBe('sk-ant-…6789');

    const other = createTestApp({ modules: [], appSecret: 'another-secret-another-secret-another-secret' });
    try {
      expect(other.ctx.secrets.tryDecrypt(sealed)).toBeNull();
    } finally {
      await other.close();
    }
  });

  it('content: reload() picks up a lesson written after the server started', () => {
    t = createTestApp({ modules: [], writableContent: true });
    const { content } = t.ctx;
    const lessons = join(t.ctx.config.contentDir, 'lessons', 'offers');
    expect(content.getLesson(FIXTURE.plannedOnlyLesson)).toBeUndefined();
    const planned = content.getTrack('offers')?.planned.find((lesson) => `offers/${lesson.slug}` === FIXTURE.plannedOnlyLesson);
    if (!planned) throw new Error('The fixture curriculum no longer plans this lesson');

    // A writer delivers the planned lesson: a valid file with that lesson's id, title and position.
    const target = join(lessons, `${planned.slug}.md`);
    copyFileSync(join(lessons, 'offer-statement-basics.md'), target);
    writeFileSync(
      target,
      readFileSync(target, 'utf8')
        .replace(`id: "${FIXTURE.freeLesson}"`, `id: "${FIXTURE.plannedOnlyLesson}"`)
        .replace(/^title: .*$/m, `title: ${JSON.stringify(planned.title)}`)
        .replace(/^order: .*$/m, `order: ${planned.order}`),
    );
    const revision = content.revision;

    expect(content.reload()).toMatchObject({ ok: true, lessons: FIXTURE.lessons.length + 1 });
    expect(content.revision).toBe(revision + 1);
    expect(content.getLesson(FIXTURE.plannedOnlyLesson)).toMatchObject({ track: 'offers', slug: planned.slug, title: planned.title });
    expect(content.problems).toHaveLength(1); // still only the fixture's deliberately broken draft
  });
});

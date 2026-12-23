import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  type AppEnv,
  type ServerModule,
  AppError,
  PageQuerySchema,
  authUser,
  decodeCursor,
  maybeUser,
  ok,
  optionalAuth,
  parseBody,
  parseParams,
  parseQuery,
  requireAuth,
  requireRole,
  requireTier,
  toPage,
} from '../src/core/index.ts';
import { type TestApp, createTestApp } from '../src/testing.ts';

let t: TestApp;
afterEach(async () => {
  await t?.close();
});

/** A module written exactly the way feature modules are, to exercise the guards and helpers end to end. */
const probe: ServerModule = {
  name: 'probe',
  migrations: [],
  register(app, ctx) {
    app.get('/api/probe/private', requireAuth, (c) => ok(c, { id: authUser(c).id }));
    app.get('/api/probe/open', optionalAuth, (c) => ok(c, { viewer: maybeUser(c)?.handle ?? null }));
    app.get('/api/probe/moderators', requireRole('moderator'), (c) => ok(c, { role: authUser(c).role }));
    app.get('/api/probe/admins', requireRole('admin'), (c) => ok(c, {}));
    app.get('/api/probe/pro', requireTier('pro'), (c) => ok(c, { tier: authUser(c).tier }));
    app.get('/api/probe/elite', requireTier('elite'), (c) => ok(c, {}));
    app.post('/api/probe/echo', requireAuth, async (c) => {
      const input = await parseBody(c, z.object({ title: z.string().min(3), tags: z.array(z.string()).max(2).default([]) }));
      return ok(c, input, 201);
    });
    app.get('/api/probe/items/:id', (c) => {
      const { id } = parseParams(c, z.object({ id: z.coerce.number().int().positive() }));
      const query = parseQuery(c, PageQuerySchema.extend({ tag: z.union([z.string(), z.array(z.string())]).optional() }));
      const after = decodeCursor(query.cursor, z.object({ n: z.number() }))?.n ?? 0;
      const rows = Array.from({ length: query.limit + 1 }, (_, i) => ({ n: after + i + 1 }));
      return ok(c, { id, tag: query.tag ?? null, page: toPage(rows, query.limit, (last) => ({ n: last.n })) });
    });
    app.get('/api/probe/boom', () => {
      throw new Error('database password is hunter2');
    });
    app.get('/api/probe/teapot', () => {
      throw new AppError('conflict', 'Already done', { reason: 'duplicate' });
    });
    // Modules may also build a sub-app and mount it; the core middleware and error handling still apply.
    const sub = new Hono<AppEnv>();
    sub.get('/whoami', requireAuth, (c) => ok(c, { handle: authUser(c).handle }));
    sub.get('/boom', () => {
      throw new AppError('ai_not_configured', 'No AI connection yet');
    });
    app.route('/api/probe/sub', sub);
    app.post('/api/probe/limited', ctx.rateLimit({ name: 'probe.limited', limit: 2, windowMs: 60_000 }), (c) => ok(c, {}));
    // A streamed answer (the AI coach): validate and authorize first, then stream server-sent events.
    app.post('/api/probe/stream', requireAuth, async (c) => {
      const { words } = await parseBody(c, z.object({ words: z.array(z.string()).min(1) }));
      return streamSSE(c, async (stream) => {
        for (const word of words) await stream.writeSSE({ event: 'delta', data: JSON.stringify({ text: word }) });
        await stream.writeSSE({ event: 'done', data: JSON.stringify({ words: words.length }) });
      });
    });
  },
};

describe('guards', () => {
  it('requireAuth: 401 for visitors, the member for a valid session', async () => {
    t = createTestApp({ modules: [probe] });
    const member = await t.signUp();
    const denied = await t.anon.get('/api/probe/private');
    expect(denied.status).toBe(401);
    expect(denied.error?.code).toBe('unauthorized');
    expect((await member.get<{ id: string }>('/api/probe/private')).data.id).toBe(member.id);
  });

  it('optionalAuth: serves visitors and members', async () => {
    t = createTestApp({ modules: [probe] });
    const member = await t.signUp({ handle: 'ada_l' });
    expect((await t.anon.get('/api/probe/open')).data).toEqual({ viewer: null });
    expect((await member.get('/api/probe/open')).data).toEqual({ viewer: 'ada_l' });
  });

  it('requireRole: 401 signed out, 403 below the role, 200 at or above it', async () => {
    t = createTestApp({ modules: [probe] });
    const member = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const admin = await t.signUp({ role: 'admin' });

    expect((await t.anon.get('/api/probe/moderators')).status).toBe(401);
    const forbidden = await member.get('/api/probe/moderators');
    expect(forbidden.status).toBe(403);
    expect(forbidden.error?.code).toBe('forbidden');
    expect((await moderator.get('/api/probe/moderators')).status).toBe(200);
    expect((await admin.get('/api/probe/moderators')).status).toBe(200);
    expect((await moderator.get('/api/probe/admins')).status).toBe(403);
    expect((await admin.get('/api/probe/admins')).status).toBe(200);
  });

  it('requireTier: upgrade_required with the tier that is needed', async () => {
    t = createTestApp({ modules: [probe] });
    const free = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });

    const res = await free.get('/api/probe/pro');
    expect(res.status).toBe(402);
    expect(res.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });
    expect((await pro.get('/api/probe/pro')).status).toBe(200);
    expect((await pro.get('/api/probe/elite')).error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'elite' } });
    expect((await t.anon.get('/api/probe/pro')).status).toBe(401);

    free.update({ tier: 'elite' });
    expect((await free.get('/api/probe/elite')).status).toBe(200);
  });
});

describe('validation and the response envelope', () => {
  it('wraps successes as { ok: true, data } with the given status', async () => {
    t = createTestApp({ modules: [probe] });
    const member = await t.signUp();
    const res = await member.post('/api/probe/echo', { title: 'Hello' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ok: true, data: { title: 'Hello', tags: [] } });
  });

  it('turns schema failures into bad_request with one issue per field', async () => {
    t = createTestApp({ modules: [probe] });
    const member = await t.signUp();
    const res = await member.post('/api/probe/echo', { title: 'Hi', tags: ['a', 'b', 'c'] });
    expect(res.status).toBe(400);
    expect(res.error?.code).toBe('bad_request');
    const issues = res.error?.details as { path: (string | number)[]; message: string; code: string }[];
    expect(issues.map((issue) => issue.path)).toEqual([['title'], ['tags']]);
    expect(res.error?.message.startsWith('title: ')).toBe(true);

    const empty = await member.request('POST', '/api/probe/echo');
    expect(empty.status).toBe(400);
  });

  it('validates path parameters, the query string and cursors', async () => {
    t = createTestApp({ modules: [probe] });
    type Result = { id: number; tag: string | string[] | null; page: { items: { n: number }[]; nextCursor: string | null } };

    const first = await t.anon.get<Result>('/api/probe/items/7', { query: { limit: 2 } });
    expect(first.data.id).toBe(7);
    expect(first.data.page.items).toEqual([{ n: 1 }, { n: 2 }]);
    const next = await t.anon.get<Result>('/api/probe/items/7', { query: { limit: 2, cursor: first.data.page.nextCursor ?? '' } });
    expect(next.data.page.items).toEqual([{ n: 3 }, { n: 4 }]);

    expect((await t.anon.get<Result>('/api/probe/items/7?tag=a&tag=b')).data.tag).toEqual(['a', 'b']);
    expect((await t.anon.get('/api/probe/items/abc')).status).toBe(400);
    expect((await t.anon.get('/api/probe/items/7', { query: { limit: 1000 } })).status).toBe(400);
    expect((await t.anon.get('/api/probe/items/7', { query: { cursor: 'garbage' } })).error).toMatchObject({ code: 'bad_request', message: 'The cursor is not valid' });
  });

  it('answers unknown /api paths with a not_found envelope, never the web app', async () => {
    t = createTestApp({ modules: [probe] });
    for (const method of ['GET', 'POST', 'DELETE']) {
      const res = await t.anon.request(method, '/api/nope/nothing');
      expect(res.status).toBe(404);
      expect(res.error?.code).toBe('not_found');
      expect(res.headers.get('content-type')).toContain('application/json');
    }
  });

  it('hides the details of unexpected errors from clients and logs them', async () => {
    const lines: string[] = [];
    t = createTestApp({ modules: [probe], logLevel: 'error', logSink: (_level, line) => lines.push(line) });
    const res = await t.anon.get('/api/probe/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ ok: false, error: { code: 'internal', message: 'Something went wrong on our side. Please try again.' } });
    expect(res.text).not.toContain('hunter2');
    expect(res.text).not.toContain('at ');
    expect(lines.join('\n')).toContain('hunter2');
  });

  it('passes AppError codes, messages and details through', async () => {
    t = createTestApp({ modules: [probe] });
    const res = await t.anon.get('/api/probe/teapot');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ ok: false, error: { code: 'conflict', message: 'Already done', details: { reason: 'duplicate' } } });
  });

  it('applies auth, the envelope and error handling to routes of a mounted sub-app', async () => {
    t = createTestApp({ modules: [probe] });
    const member = await t.signUp({ handle: 'ada_l' });
    expect((await t.anon.get('/api/probe/sub/whoami')).error?.code).toBe('unauthorized');
    expect((await member.get('/api/probe/sub/whoami')).data).toEqual({ handle: 'ada_l' });
    const failed = await member.get('/api/probe/sub/boom');
    expect(failed.status).toBe(503);
    expect(failed.error).toEqual({ code: 'ai_not_configured', message: 'No AI connection yet' });
  });

  it('refuses request bodies over the size limit', async () => {
    t = createTestApp({ modules: [probe], bodyLimitBytes: 2048 });
    const member = await t.signUp();
    const res = await member.post('/api/probe/echo', { title: 'x'.repeat(5000) });
    expect(res.status).toBe(413);
    expect(res.error?.code).toBe('bad_request');
  });

  it('ctx.rateLimit: allows the limit, then answers rate_limited with Retry-After', async () => {
    t = createTestApp({ modules: [probe], rateLimits: true });
    const ada = await t.signUp();
    const grace = await t.signUp();
    expect((await ada.post('/api/probe/limited')).status).toBe(200);
    expect((await ada.post('/api/probe/limited')).status).toBe(200);
    const blocked = await ada.post('/api/probe/limited');
    expect(blocked.status).toBe(429);
    expect(blocked.error?.code).toBe('rate_limited');
    expect(blocked.headers.get('retry-after')).toBe('60');
    // limits are per member
    expect((await grace.post('/api/probe/limited')).status).toBe(200);
  });

  it('sets security headers on API responses', async () => {
    t = createTestApp({ modules: [probe] });
    const res = await t.anon.get('/api/health');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");

    // error responses carry them too, together with the CORS headers a native shell needs to read the error
    const denied = await t.anon.get('/api/auth/me', { headers: { Origin: 'capacitor://localhost' } });
    expect(denied.status).toBe(401);
    expect(denied.headers.get('x-content-type-options')).toBe('nosniff');
    expect(denied.headers.get('access-control-allow-origin')).toBe('capacitor://localhost');
    expect(denied.headers.get('access-control-allow-credentials')).toBe('true');
  });
});

describe('streamed responses', () => {
  it('streams server-sent events uncompressed, after the usual auth and validation', async () => {
    t = createTestApp({ modules: [probe] });
    const member = await t.signUp();

    expect((await t.anon.post('/api/probe/stream', { words: ['a'] })).error?.code).toBe('unauthorized');
    const invalid = await member.post('/api/probe/stream', { words: [] });
    expect(invalid.status).toBe(400);
    expect(invalid.error?.code).toBe('bad_request');

    const res = await member.raw('POST', '/api/probe/stream', { body: { words: ['Hello', 'there'] }, headers: { 'Accept-Encoding': 'gzip' } });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('content-encoding')).toBeNull();
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    const events = (await res.text())
      .split('\n\n')
      .filter(Boolean)
      .map((frame) => {
        const lines = frame.split('\n');
        return {
          event: lines.find((line) => line.startsWith('event: '))?.slice(7),
          data: JSON.parse(lines.find((line) => line.startsWith('data: '))?.slice(6) ?? 'null') as unknown,
        };
      });
    expect(events).toEqual([
      { event: 'delta', data: { text: 'Hello' } },
      { event: 'delta', data: { text: 'there' } },
      { event: 'done', data: { words: 2 } },
    ]);
  });
});

describe('module registry', () => {
  it('rejects duplicate or invalid module names and reports which module failed to start', () => {
    expect(() => createTestApp({ modules: [probe, probe] })).toThrow(/listed twice/);
    expect(() => createTestApp({ modules: [{ ...probe, name: 'Bad Name' }] })).toThrow(/not a valid module name/);
    const broken: ServerModule = {
      name: 'broken',
      migrations: [],
      register() {
        throw new Error('no such table');
      },
    };
    expect(() => createTestApp({ modules: [broken] })).toThrow(/Module "broken" failed to start: no such table/);
  });

  it('starts with every registered module', async () => {
    t = createTestApp();
    const { modules } = await import('../src/modules/index.ts');
    expect(modules.map((module) => module.name)).toEqual(['learning', 'community', 'messaging', 'gamification', 'ai', 'billing', 'admin']);
    expect((await t.anon.get('/api/health')).status).toBe(200);
  });
});

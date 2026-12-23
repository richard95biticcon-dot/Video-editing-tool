import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { countWords, parseLesson, validateFormerSlugs, validateLesson } from '@guild/content';
import { loadContent } from '@guild/content/node';
import type { AuthResult, RealtimeMessage } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createLogger } from '../src/core/logger.ts';
import { MAX_STREAMS_PER_USER, createRealtimeHub } from '../src/core/realtime.ts';
import { type TestApp, FIXTURE, FIXTURE_CONTENT_DIR, TEST_PASSWORD, createTestApp } from '../src/testing.ts';

let t: TestApp;
afterEach(async () => {
  await t?.close();
});

/** Everything a stream delivers until the server ends it. */
async function drain(res: Response): Promise<RealtimeMessage[]> {
  const reader = res.body?.getReader();
  if (!reader) throw new Error('The response has no body');
  const decoder = new TextDecoder();
  let raw = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    raw += decoder.decode(value, { stream: true });
  }
  return raw
    .split('\n\n')
    .map((frame) => frame.split('\n').find((line) => line.startsWith('data: ')))
    .filter((line): line is string => line !== undefined)
    .map((line) => JSON.parse(line.slice(6)) as RealtimeMessage);
}

describe('a realtime stream ends with the session that opened it', () => {
  it('closes the stream of a session that signs out, and no other', async () => {
    t = createTestApp();
    const ada = await t.signUp();
    const second = t.client({ Authorization: `Bearer ${t.ctx.auth.createSession(ada.id).token}` });
    const first = await ada.raw('GET', '/api/stream');
    const other = await second.raw('GET', '/api/stream');
    expect(t.ctx.realtime.connectionCount()).toBe(2);

    expect((await ada.post('/api/auth/logout')).status).toBe(200);

    expect(await drain(first)).toEqual([{ type: 'stream.ready', data: {} }]);
    expect(t.ctx.realtime.connectionCount()).toBe(1);
    t.ctx.realtime.publish(ada.id, { type: 'message.new', data: { id: 'm1' } });
    t.ctx.realtime.disconnect(ada.id);
    expect((await drain(other)).map((message) => message.type)).toEqual(['stream.ready', 'message.new']);
  });

  it('cuts every other stream when the password changes, so a stolen session stops receiving messages', async () => {
    t = createTestApp();
    const ada = await t.signUp();
    const thief = t.client({ Authorization: `Bearer ${t.ctx.auth.createSession(ada.id).token}` });
    const mine = await ada.raw('GET', '/api/stream');
    const stolen = await thief.raw('GET', '/api/stream');

    expect((await ada.post('/api/me/password', { currentPassword: TEST_PASSWORD, newPassword: 'a-brand-new-password' })).status).toBe(200);
    t.ctx.realtime.publish(ada.id, { type: 'message.new', data: { body: 'for my eyes only' } });

    expect(await drain(stolen)).toEqual([{ type: 'stream.ready', data: {} }]);
    expect(t.ctx.realtime.connectionCount()).toBe(1);
    t.ctx.realtime.disconnect(ada.id);
    expect((await drain(mine)).map((message) => message.type)).toEqual(['stream.ready', 'message.new']);
  });

  it('cuts the streams when sessions are revoked or expire', async () => {
    t = createTestApp();
    const ada = await t.signUp();
    const grace = await t.signUp();
    const adaStream = await ada.raw('GET', '/api/stream');
    const graceStream = await grace.raw('GET', '/api/stream');

    t.ctx.auth.revokeSessions(ada.id);
    expect(await drain(adaStream)).toHaveLength(1);
    expect(t.ctx.realtime.isOnline(grace.id)).toBe(true);

    // An expired session is noticed the next time its token is used: the stream goes with it.
    t.ctx.db.run('UPDATE sessions SET expires_at = ? WHERE user_id = ?', new Date(Date.now() - 1000).toISOString(), grace.id);
    expect((await grace.get('/api/auth/me')).status).toBe(401);
    expect(await drain(graceStream)).toHaveLength(1);
    expect(t.ctx.realtime.connectionCount()).toBe(0);
  });
});

describe('the cap on realtime streams per member', () => {
  it('stays below the six connections a browser allows, and tells an evicted stream that it was replaced', async () => {
    expect(MAX_STREAMS_PER_USER).toBeLessThanOrEqual(4);
    const hub = createRealtimeHub(createLogger('silent'));
    const streams = Array.from({ length: MAX_STREAMS_PER_USER }, () => hub.open('ada'));
    expect(hub.connectionCount()).toBe(MAX_STREAMS_PER_USER);

    const newest = hub.open('ada');
    expect(hub.connectionCount()).toBe(MAX_STREAMS_PER_USER);
    // The oldest was closed, and the last thing it heard is why: it must not reconnect straight away.
    expect(await drain(streams[0] as Response)).toEqual([
      { type: 'stream.ready', data: {} },
      { type: 'stream.replaced', data: {} },
    ]);

    hub.disconnectAll();
    for (const stream of [...streams.slice(1), newest]) expect((await drain(stream)).map((message) => message.type)).toEqual(['stream.ready']);
  });
});

describe('sign-in rate limits', () => {
  const from = (ip: string) => ({ headers: { 'X-Forwarded-For': ip } });
  const attempt = (ip: string, password: string, email = 'ada@example.com') => t.anon.post<AuthResult>('/api/auth/login', { email, password }, from(ip));

  it('does not let a stranger who knows a member’s email lock that member out', async () => {
    t = createTestApp({ rateLimits: true, trustProxy: 1 });
    await t.signUp({ email: 'ada@example.com' });

    for (let i = 0; i < 10; i++) expect((await attempt('203.0.113.66', 'a-wrong-guess')).status).toBe(401);
    // The guesser is stopped...
    expect((await attempt('203.0.113.66', 'a-wrong-guess')).status).toBe(429);
    expect((await attempt('203.0.113.66', TEST_PASSWORD)).status).toBe(429);
    // ...and the member, on their own connection, signs in as usual.
    expect((await attempt('198.51.100.7', TEST_PASSWORD)).status).toBe(200);
  });

  it('counts failures only: any number of members can sign in from one address', async () => {
    t = createTestApp({ rateLimits: true, trustProxy: 1 });
    await t.signUp({ email: 'ada@example.com' });
    // 30 attempts per 15 minutes is the limit for one address; successful sign-ins do not use it up.
    for (let i = 0; i < 35; i++) expect((await attempt('203.0.113.9', TEST_PASSWORD)).status).toBe(200);
    for (let i = 0; i < 30; i++) expect((await attempt('203.0.113.9', 'a-wrong-guess', `nobody${i}@example.com`)).status).toBe(401);
    expect((await attempt('203.0.113.9', TEST_PASSWORD)).status).toBe(429);
  });

  it('warns once when requests arrive through a proxy that the server was not told about', async () => {
    const lines: string[] = [];
    t = createTestApp({ logLevel: 'warn', logSink: (_level, line) => void lines.push(line) });
    await t.anon.get('/api/health');
    expect(lines).toEqual([]);
    await t.anon.get('/api/health', from('203.0.113.9'));
    await t.anon.get('/api/health', from('203.0.113.10'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/TRUST_PROXY/);

    const told = createTestApp({ trustProxy: 1, logLevel: 'warn', logSink: (_level, line) => void lines.push(line) });
    await told.anon.get('/api/health', from('203.0.113.9'));
    await told.close();
    expect(lines).toHaveLength(1);
  });
});

describe('registration', () => {
  it('answers with the member as a follow-up left them, not as they were first created', async () => {
    t = createTestApp({ modules: [] });
    await t.signUp();
    t.ctx.registrationGuards.push(({ input }) =>
      input.inviteCode === 'PRO-CODE' ? { inviteAccepted: true, onRegistered: (user) => void t.ctx.users.setTier(user.id, 'pro', { source: 'test', aiCredits: 600 }) } : undefined,
    );
    const res = await t.anon.post<AuthResult>('/api/auth/register', { email: 'grace@example.com', password: TEST_PASSWORD, name: 'Grace', inviteCode: 'PRO-CODE' });
    expect(res.status).toBe(201);
    expect(res.data.user).toMatchObject({ tier: 'pro', aiCredits: 600 });
  });
});

describe('counting words', () => {
  it('counts what a reader would call a word', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('One two  three\nfour')).toBe(4);
    expect(countWords("Don't split contractions, the buyer’s name or 3:1 ratios.")).toBe(9);
    expect(countWords('Prices like $1,200 and 15% and a/b tests and 2×2 grids')).toBe(11);
    expect(countWords('**Bold** _emphasis_ `code` ~~gone~~ > quote | cell')).toBe(6);
    expect(countWords('# Heading\n\n- item one\n- item two')).toBe(5);
    expect(countWords('Café crème für naïve Übung — 北京 ½')).toBe(7);
    expect(countWords('See [the worked example](https://example.com/a-long-path) and ![a chart](chart.png) here')).toBe(6);
    expect(countWords('$ % . , - + = / :')).toBe(0);
    expect(countWords('snake_case becomes two, kebab-case stays one')).toBe(7);
  });

  it('gives every lesson the count it always had: the body is the sum of its headings and sections', () => {
    const library = loadContent(FIXTURE_CONTENT_DIR);
    expect(library.lessons.map((lesson) => lesson.wordCount)).toEqual(library.lessons.map((lesson) => countWords(lesson.markdown)));
    expect(library.lessons.every((lesson) => lesson.wordCount >= 650)).toBe(true);

    const [first] = library.lessons;
    if (!first) throw new Error('the fixture library has no lessons');
    // A link whose brackets span a heading is counted over the whole body, exactly as it reads.
    const linked = parseLesson(`---\nid: "x/y"\n---\n## One\n\nalpha [beta\n\n## Two\n\ngamma](https://example.com/delta) epsilon`);
    expect(linked.wordCount).toBe(countWords(linked.markdown));
    expect(validateLesson(parseLesson(`---\n---\n${first.markdown}`)).some((error) => error.includes('too thin'))).toBe(false);
  });
});

describe('reloading the library without stopping the server', () => {
  it('reads the library track by track and lets other work run in between', async () => {
    t = createTestApp({ writableContent: true });
    const { content } = t.ctx;
    let turns = 0;
    let reloading = true;
    const tick = (): void => {
      if (!reloading) return;
      turns += 1;
      setImmediate(tick);
    };
    setImmediate(tick);
    let notified = 0;
    content.onReload(() => void notified++);

    const result = await content.reloadAsync();
    reloading = false;

    expect(result).toEqual({ ok: true, tracks: FIXTURE.tracks.length, lessons: FIXTURE.lessons.length, problems: 1, error: null });
    // The event loop got a turn after every track: requests and heartbeats are served during a reload.
    expect(turns).toBeGreaterThanOrEqual(FIXTURE.tracks.length);
    expect(content.revision).toBe(2);
    expect(notified).toBe(1);
    expect(content.lessons.map((lesson) => lesson.id)).toEqual([...FIXTURE.lessons]);
  });

  it('runs one reload at a time: requests that arrive meanwhile share the next one', async () => {
    t = createTestApp({ writableContent: true });
    const { content } = t.ctx;
    const [first, second, third] = [content.reloadAsync(), content.reloadAsync(), content.reloadAsync()];
    expect(second).toBe(third);
    expect(second).not.toBe(first);
    await Promise.all([first, second, third]);
    expect(content.revision).toBe(3);
    expect((await content.reloadAsync()).ok).toBe(true);
    expect(content.revision).toBe(4);
  });

  it('keeps the library it has when the files cannot be read', async () => {
    t = createTestApp({ writableContent: true });
    const { content } = t.ctx;
    writeFileSync(join(t.ctx.config.contentDir, 'tracks.json'), '{ not json');
    const result = await content.reloadAsync();
    expect(result).toMatchObject({ ok: false, lessons: FIXTURE.lessons.length });
    expect(result.error).toBeTruthy();
    expect(content.revision).toBe(1);
    expect(content.lessons).toHaveLength(FIXTURE.lessons.length);
  });
});

describe('the author-time check of renamed lessons', () => {
  const curriculum = (first: unknown, second?: unknown) => ({
    modules: [{ lessons: [{ slug: 'write-your-offer-statement', formerSlugs: first }, { slug: 'find-the-weakest-lever', ...(second === undefined ? {} : { formerSlugs: second }) }] }],
  });

  it('accepts a former slug that no lesson uses, and a curriculum without renames', () => {
    expect(validateFormerSlugs(curriculum(['offer-statement-basics']))).toEqual([]);
    expect(validateFormerSlugs({ modules: [{ lessons: [{ slug: 'a-lesson' }] }] })).toEqual([]);
    expect(validateFormerSlugs(null)).toEqual([]);
  });

  it('names a former slug that is not a slug, is still in use, or is claimed twice', () => {
    expect(validateFormerSlugs(curriculum('offer-statement-basics'))).toEqual(['module 1 lesson 1: "formerSlugs" must be a list of the slugs this lesson used to have']);
    expect(validateFormerSlugs(curriculum(['Not A Slug', 'find-the-weakest-lever', 'shared-old'], ['shared-old']))).toEqual([
      'module 1 lesson 1: former slug "Not A Slug" must be lowercase kebab-case',
      'module 1 lesson 1: former slug "find-the-weakest-lever" is the slug of a lesson in this track',
      'module 1 lesson 2: former slug "shared-old" is already listed by lesson "write-your-offer-statement"',
    ]);
  });
});

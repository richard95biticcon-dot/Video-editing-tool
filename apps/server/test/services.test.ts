import type { DomainEvents, Me, PublicUser, RealtimeMessage } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createSecrets } from '../src/core/secrets.ts';
import { newId } from '../src/core/index.ts';
import { type TestApp, createTestApp } from '../src/testing.ts';

let t: TestApp;
afterEach(async () => {
  await t?.close();
});

describe('PATCH /api/me and profiles', () => {
  it('updates profile fields and merges business and settings instead of replacing them', async () => {
    t = createTestApp();
    const member = await t.signUp({ onboarded: false });

    const first = await member.patch<Me>('/api/me', {
      name: '  Ada L.  ',
      headline: 'Offer nerd',
      bio: 'I like funnels.',
      avatarUrl: 'https://example.com/ada.png',
      business: { businessName: 'Analytical Engines', stage: 'growing' },
      settings: { theme: 'dark', interests: ['offers'] },
    });
    expect(first.data).toMatchObject({ name: 'Ada L.', headline: 'Offer nerd', avatarUrl: 'https://example.com/ada.png' });

    const second = await member.patch<Me>('/api/me', { business: { industry: 'Software' }, settings: { weeklyGoal: 7 } });
    expect(second.data.business).toEqual({ businessName: 'Analytical Engines', industry: 'Software', audience: '', offer: '', stage: 'growing', goals: '' });
    expect(second.data.settings).toEqual({ theme: 'dark', emailNotifications: true, weeklyGoal: 7, interests: ['offers'], experience: '' });
    expect((await member.patch<Me>('/api/me', { avatarUrl: null })).data.avatarUrl).toBeNull();
  });

  it('validates input: bad values, unsafe avatar links and taken handles', async () => {
    t = createTestApp();
    const ada = await t.signUp({ handle: 'ada_l' });
    const grace = await t.signUp({ handle: 'grace_h' });

    expect((await ada.patch('/api/me', { settings: { weeklyGoal: 999 } })).status).toBe(400);
    expect((await ada.patch('/api/me', { handle: 'No Spaces!' })).status).toBe(400);
    const script = await ada.patch('/api/me', { avatarUrl: 'javascript:alert(1)' });
    expect(script.status).toBe(400);
    expect((script.error?.details as { path: string[] }[])[0]?.path).toEqual(['avatarUrl']);
    const taken = await ada.patch('/api/me', { handle: 'grace_h' });
    expect(taken.error).toMatchObject({ code: 'conflict', details: { field: 'handle' } });
    expect((await ada.patch<Me>('/api/me', { handle: 'ada_l' })).status).toBe(200);
    expect((await grace.patch<Me>('/api/me', { handle: 'grace_hopper' })).data.handle).toBe('grace_hopper');
    expect((await t.anon.patch('/api/me', { name: 'x' })).status).toBe(401);
  });

  it('emits user.onboarded exactly once, the first time onboarded becomes true', async () => {
    t = createTestApp();
    const events: DomainEvents['user.onboarded'][] = [];
    t.ctx.bus.on('user.onboarded', (event) => void events.push(event));
    const member = await t.signUp({ onboarded: false });

    await member.patch('/api/me', { name: 'Still setting up' });
    expect(events).toEqual([]);
    expect((await member.patch<Me>('/api/me', { onboarded: true })).data.onboarded).toBe(true);
    await member.patch('/api/me', { onboarded: false });
    await member.patch('/api/me', { onboarded: true });
    expect(events).toEqual([{ userId: member.id }]);
  });

  it('serves public profiles to members only, without private fields', async () => {
    // Core only: with the gamification module loaded, an onboarded member starts with the onboarding XP award.
    t = createTestApp({ modules: [] });
    const ada = await t.signUp({ handle: 'ada_l', name: 'Ada', email: 'ada@example.com' });
    const grace = await t.signUp();

    const res = await grace.get<PublicUser>('/api/users/ada_l');
    expect(res.data).toEqual({
      id: ada.id,
      handle: 'ada_l',
      name: 'Ada',
      headline: '',
      bio: '',
      avatarUrl: null,
      role: 'member',
      tier: 'free',
      xp: 0,
      level: 1,
      streak: 0,
      joinedAt: ada.me.joinedAt,
    });
    expect(res.text).not.toContain('ada@example.com');
    expect((await grace.get<PublicUser>('/api/users/ADA_L')).data.id).toBe(ada.id);
    expect((await grace.get('/api/users/nobody_here')).status).toBe(404);
    expect((await t.anon.get('/api/users/ada_l')).status).toBe(401);
  });
});

describe('ctx.users', () => {
  it('adjusts AI credits atomically and refuses to overspend', async () => {
    t = createTestApp();
    const member = await t.signUp({ aiCredits: 10 });
    const { users } = t.ctx;
    expect(users.adjustCredits(member.id, -4)).toBe(6);
    expect(users.adjustCredits(member.id, 20)).toBe(26);
    expect(() => users.adjustCredits(member.id, -27)).toThrow(expect.objectContaining({ code: 'insufficient_credits', details: { balance: 26, required: 27 } }));
    expect(member.fresh().aiCredits).toBe(26);
    expect(users.setCredits(member.id, 600)).toBe(600);
    expect(() => users.adjustCredits('missing', 1)).toThrow(expect.objectContaining({ code: 'not_found' }));
  });

  it('changes tier and credits together and announces tier.changed once', async () => {
    t = createTestApp();
    const member = await t.signUp();
    const events: DomainEvents['tier.changed'][] = [];
    t.ctx.bus.on('tier.changed', (event) => void events.push(event));

    const upgraded = t.ctx.users.setTier(member.id, 'pro', { source: 'billing', aiCredits: 600 });
    expect(upgraded).toMatchObject({ tier: 'pro', aiCredits: 600 });
    t.ctx.users.setTier(member.id, 'pro', { source: 'billing' });
    expect(events).toEqual([{ userId: member.id, from: 'free', to: 'pro', source: 'billing' }]);
  });

  it('looks members up one by one and in bulk', async () => {
    t = createTestApp();
    const ada = await t.signUp({ handle: 'ada_l', email: 'ada@example.com' });
    const grace = await t.signUp();
    const { users } = t.ctx;
    expect(users.getById(ada.id)?.handle).toBe('ada_l');
    expect(users.getByHandle('ada_l')?.id).toBe(ada.id);
    expect(users.getByEmail('ADA@example.com')?.id).toBe(ada.id);
    expect(users.getById('missing')).toBeNull();
    expect([...users.getMany([ada.id, grace.id, 'missing', ada.id]).keys()].sort()).toEqual([ada.id, grace.id].sort());
    expect(users.publicByIds([ada.id]).get(ada.id)).not.toHaveProperty('email');
    expect(users.toMe(users.getById(ada.id)!)).toHaveProperty('email', 'ada@example.com');
    expect(users.count()).toBe(2);
  });

  it('stores gamification state through update', async () => {
    t = createTestApp();
    const member = await t.signUp();
    expect(t.ctx.users.update(member.id, { xp: 250, level: 3, streak: 4 })).toMatchObject({ xp: 250, level: 3, streak: 4 });
    expect(() => t.ctx.users.update('missing', { xp: 1 })).toThrow(expect.objectContaining({ code: 'not_found' }));
  });
});

describe('settings, secrets, stats and ids', () => {
  it('stores JSON settings that survive a restart', async () => {
    t = createTestApp();
    const { settings } = t.ctx;
    expect(settings.get('community.welcome')).toBeUndefined();
    expect(settings.get('community.welcome', 'hello')).toBe('hello');
    settings.set('community.welcome', { text: 'Welcome!', pinned: true });
    expect(settings.get('community.welcome')).toEqual({ text: 'Welcome!', pinned: true });
    expect(settings.has('community.welcome')).toBe(true);

    const reopened = createTestApp({ dataDir: t.dataDir });
    expect(reopened.ctx.settings.get('community.welcome')).toEqual({ text: 'Welcome!', pinned: true });
    reopened.ctx.settings.delete('community.welcome');
    expect(reopened.ctx.settings.has('community.welcome')).toBe(false);
    await reopened.close();
  });

  it('gives modules typed, validated settings with defaults', () => {
    t = createTestApp();
    const schema = z.object({ model: z.string(), maxTokens: z.number().int().positive() });
    const setting = t.ctx.settings.define('ai.defaults', schema, { model: 'default-model', maxTokens: 1024 });
    expect(setting.get()).toEqual({ model: 'default-model', maxTokens: 1024 });
    setting.set({ model: 'other-model', maxTokens: 2048 });
    expect(setting.get().maxTokens).toBe(2048);
    expect(() => setting.set({ model: 'x', maxTokens: -1 })).toThrow();
    t.ctx.settings.set('ai.defaults', { model: 42 });
    expect(setting.get()).toEqual({ model: 'default-model', maxTokens: 1024 });
    setting.reset();
    expect(t.ctx.settings.has('ai.defaults')).toBe(false);
  });

  it('encrypts secrets with AES-256-GCM keyed from APP_SECRET', () => {
    t = createTestApp();
    const { secrets } = t.ctx;
    const key = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz-1234';
    const sealed = secrets.encrypt(key);

    expect(sealed).not.toContain(key);
    expect(sealed.startsWith('v1.')).toBe(true);
    expect(secrets.encrypt(key)).not.toBe(sealed);
    expect(secrets.decrypt(sealed)).toBe(key);
    expect(secrets.decrypt(secrets.encrypt(''))).toBe('');

    const tampered = `${sealed.slice(0, -2)}${sealed.endsWith('AA') ? 'BB' : 'AA'}`;
    expect(() => secrets.decrypt(tampered)).toThrow();
    expect(secrets.tryDecrypt(tampered)).toBeNull();
    expect(secrets.tryDecrypt('not-a-secret')).toBeNull();
    expect(createSecrets('a-completely-different-application-secret').tryDecrypt(sealed)).toBeNull();

    expect(secrets.mask(key)).toBe('sk-ant-…1234');
    expect(secrets.mask('short')).toBe('…');
    const signature = secrets.sign('unsubscribe:u1');
    expect(secrets.verify('unsubscribe:u1', signature)).toBe(true);
    expect(secrets.verify('unsubscribe:u2', signature)).toBe(false);
  });

  it('collects named counters and survives a provider that throws', async () => {
    // Core only: the real modules register their own stats groups (including "community").
    t = createTestApp({ modules: [] });
    await t.signUp({ tier: 'pro' });
    await t.signUp({ onboarded: false });
    t.ctx.stats.register('community', () => ({ posts: 3, comments: 12 }));
    t.ctx.stats.register('broken', () => {
      throw new Error('no such table');
    });

    const all = t.ctx.stats.collect();
    expect(all.community).toEqual({ posts: 3, comments: 12 });
    expect(all.broken).toEqual({});
    expect(all.members).toMatchObject({ total: 2, pro: 1, elite: 0, suspended: 0, onboarded: 1, joinedLast7Days: 2, online: 0 });
    expect(all.library).toMatchObject({ tracks: 2, lessons: 6, problems: 1 });
    expect(() => t.ctx.stats.register('community', () => ({}))).toThrow(/already registered/);
  });

  it('generates sortable, unique ids', () => {
    const earlier = newId(Date.parse('2026-01-01T00:00:00Z'));
    const later = newId(Date.parse('2026-01-01T00:00:01Z'));
    expect(earlier).toMatch(/^[0-9a-hjkmnp-tv-z]{26}$/);
    expect(earlier < later).toBe(true);
    expect(new Set(Array.from({ length: 1000 }, () => newId())).size).toBe(1000);
  });

  it('generates strictly increasing ids, even within one millisecond', () => {
    const ids = Array.from({ length: 5000 }, () => newId());
    expect(ids.every((id) => /^[0-9a-hjkmnp-tv-z]{26}$/.test(id))).toBe(true);
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
    // A backdated id sorts by its own time, not after the ids made "now".
    expect(newId(Date.parse('2020-01-01T00:00:00Z')) < (ids[0] ?? '')).toBe(true);
  });
});

/** Reads server-sent events from a streaming response until `count` messages arrived. */
async function readMessages(res: Response, count: number): Promise<{ messages: RealtimeMessage[]; raw: string }> {
  const reader = res.body?.getReader();
  if (!reader) throw new Error('The response has no body');
  const decoder = new TextDecoder();
  const messages: RealtimeMessage[] = [];
  let raw = '';
  let consumed = 0;
  while (messages.length < count) {
    const { value, done } = await reader.read();
    if (done) break;
    raw += decoder.decode(value, { stream: true });
    for (;;) {
      const end = raw.indexOf('\n\n', consumed);
      if (end === -1) break;
      const frame = raw.slice(consumed, end);
      consumed = end + 2;
      const data = frame.split('\n').find((line) => line.startsWith('data: '));
      if (data) messages.push(JSON.parse(data.slice(6)) as RealtimeMessage);
    }
  }
  await reader.cancel();
  return { messages, raw };
}

describe('realtime stream', () => {
  it('requires a session', async () => {
    t = createTestApp();
    const res = await t.anon.get('/api/stream');
    expect(res.status).toBe(401);
    expect(res.error?.code).toBe('unauthorized');
  });

  it('streams messages published to the member, by bearer token or cookie, and nobody else', async () => {
    t = createTestApp();
    const ada = await t.signUp();
    const grace = await t.signUp();
    const { realtime } = t.ctx;

    const adaStream = await ada.raw('GET', '/api/stream');
    const graceStream = await grace.browser.raw('GET', '/api/stream');
    expect(adaStream.status).toBe(200);
    expect(adaStream.headers.get('content-type')).toContain('text/event-stream');
    expect(adaStream.headers.get('cache-control')).toContain('no-transform');
    expect(adaStream.headers.get('content-encoding')).toBeNull();
    expect(realtime.isOnline(ada.id)).toBe(true);
    expect(realtime.onlineUserIds().sort()).toEqual([ada.id, grace.id].sort());

    realtime.publish(ada.id, { type: 'notification.new', data: { id: 'n1' } });
    realtime.publish('someone-offline', { type: 'notification.new', data: { id: 'lost' } });
    realtime.broadcast({ type: 'announcement.new', data: { title: 'Hello' } });
    realtime.broadcast({ type: 'staff.only', data: {} }, (userId) => userId === grace.id);
    realtime.publishMany([ada.id, ada.id], { type: 'message.new', data: { id: 'm1' } });

    const adaGot = await readMessages(adaStream, 4);
    expect(adaGot.messages).toEqual([
      { type: 'stream.ready', data: {} },
      { type: 'notification.new', data: { id: 'n1' } },
      { type: 'announcement.new', data: { title: 'Hello' } },
      { type: 'message.new', data: { id: 'm1' } },
    ]);
    expect(adaGot.raw.startsWith('retry: 5000\n\n')).toBe(true);
    const graceGot = await readMessages(graceStream, 3);
    expect(graceGot.messages.map((message) => message.type)).toEqual(['stream.ready', 'announcement.new', 'staff.only']);

    // both readers cancelled: the hub forgets the connections
    expect(realtime.connectionCount()).toBe(0);
    expect(realtime.isOnline(ada.id)).toBe(false);
  });

  it('ends the streams of a member who is suspended, and every stream on close', async () => {
    t = createTestApp();
    const ada = await t.signUp();
    const grace = await t.signUp();
    const adaStream = await ada.raw('GET', '/api/stream');
    const graceStream = await grace.raw('GET', '/api/stream');

    ada.update({ status: 'suspended' });
    expect(t.ctx.realtime.isOnline(ada.id)).toBe(false);
    expect((await readMessages(adaStream, 99)).messages).toEqual([{ type: 'stream.ready', data: {} }]);

    expect(t.ctx.realtime.isOnline(grace.id)).toBe(true);
    await t.close();
    expect((await readMessages(graceStream, 99)).messages).toHaveLength(1);
  });
});

describe('realtime heartbeat', () => {
  it('sends comment pings so proxies keep idle streams open', async () => {
    const { createRealtimeHub } = await import('../src/core/realtime.ts');
    const { createLogger } = await import('../src/core/logger.ts');
    const hub = createRealtimeHub(createLogger('silent'), 15);
    const res = hub.open('u1');
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let raw = '';
    while (!raw.includes(': ping\n\n')) {
      const { value, done } = await reader.read();
      if (done) break;
      raw += decoder.decode(value);
    }
    await reader.cancel();
    expect(raw).toContain(': ping\n\n');
    expect(hub.connectionCount()).toBe(0);
  });
});

import type { AuthResult, DomainEventName, Me } from '@guild/shared';
import { planFor } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { AppError, SESSION_COOKIE } from '../src/core/index.ts';
import { type TestApp, TEST_PASSWORD, createTestApp } from '../src/testing.ts';

let t: TestApp;
afterEach(async () => {
  await t?.close();
});

const registration = (overrides: Record<string, unknown> = {}) => ({
  email: 'Ada@Example.com',
  password: TEST_PASSWORD,
  name: 'Ada Lovelace',
  ...overrides,
});

describe('registration', () => {
  it('creates the first member as an admin on the top plan and signs them in', async () => {
    t = createTestApp();
    const events: DomainEventName[] = [];
    t.ctx.bus.on('user.registered', () => void events.push('user.registered'));

    const res = await t.anon.post<AuthResult>('/api/auth/register', registration());

    expect(res.status).toBe(201);
    expect(res.data.user).toMatchObject({
      email: 'ada@example.com',
      name: 'Ada Lovelace',
      handle: 'ada_lovelace',
      role: 'admin',
      tier: 'elite',
      onboarded: false,
      xp: 0,
      level: 1,
      streak: 0,
      aiCredits: planFor('elite').monthlyAiCredits,
    });
    expect(res.data.token.length).toBeGreaterThan(30);
    expect(events).toEqual(['user.registered']);

    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain(`${SESSION_COOKIE}=${res.data.token}`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).not.toContain('Secure');
  });

  it('creates later members as free members with the free plan credits', async () => {
    t = createTestApp();
    await t.anon.post('/api/auth/register', registration());
    const res = await t.anon.post<AuthResult>('/api/auth/register', registration({ email: 'grace@example.com', name: 'Grace', handle: 'grace_h' }));

    expect(res.data.user).toMatchObject({ role: 'member', tier: 'free', handle: 'grace_h', aiCredits: planFor('free').monthlyAiCredits });
  });

  it('makes ADMIN_EMAIL an admin even when they are not first', async () => {
    t = createTestApp({ adminEmail: 'Owner@Example.com' });
    await t.signUp();
    const res = await t.anon.post<AuthResult>('/api/auth/register', registration({ email: 'owner@example.com' }));
    expect(res.data.user.role).toBe('admin');
  });

  it('marks the cookie Secure in production', async () => {
    t = createTestApp({ env: 'production', publicUrl: 'https://guild.example.com', adminEmail: 'ada@example.com' });
    const res = await t.anon.post<AuthResult>('/api/auth/register', registration());
    expect(res.headers.get('set-cookie')).toContain('Secure');
    expect(res.headers.get('strict-transport-security')).toContain('max-age=');
  });

  it('rejects a duplicate email with conflict, whatever its letter case', async () => {
    t = createTestApp();
    await t.anon.post('/api/auth/register', registration());
    const res = await t.anon.post('/api/auth/register', registration({ email: 'ADA@example.com' }));
    expect(res.status).toBe(409);
    expect(res.error).toMatchObject({ code: 'conflict', details: { field: 'email', fields: { email: 'An account with this email already exists' } } });
  });

  it('rejects a taken or reserved handle and derives a unique one when none is given', async () => {
    t = createTestApp();
    await t.anon.post('/api/auth/register', registration());
    const taken = await t.anon.post('/api/auth/register', registration({ email: 'b@example.com', handle: 'ada_lovelace' }));
    expect(taken.error).toMatchObject({ code: 'conflict', details: { field: 'handle' } });
    const reserved = await t.anon.post('/api/auth/register', registration({ email: 'c@example.com', handle: 'admin' }));
    expect(reserved.error?.code).toBe('conflict');
    const derived = await t.anon.post<AuthResult>('/api/auth/register', registration({ email: 'd@example.com' }));
    expect(derived.data.user.handle).toBe('ada_lovelace_2');
  });

  it('returns bad_request with field issues for invalid input', async () => {
    t = createTestApp();
    const res = await t.anon.post('/api/auth/register', { email: 'not-an-email', password: 'short', name: '' });
    expect(res.status).toBe(400);
    expect(res.error?.code).toBe('bad_request');
    const issues = res.error?.details as { path: string[]; message: string }[];
    expect(issues.map((issue) => issue.path.join('.')).sort()).toEqual(['email', 'name', 'password']);
    expect(issues.every((issue) => issue.message.length > 0)).toBe(true);

    const malformed = await t.anon.post('/api/auth/register', '{not json');
    expect(malformed.error).toMatchObject({ code: 'bad_request', message: 'The request body is not valid JSON' });
  });

  it('never stores the password or the session token in clear text', async () => {
    t = createTestApp();
    const res = await t.anon.post<AuthResult>('/api/auth/register', registration());
    const user = t.ctx.db.get<{ password_hash: string }>('SELECT password_hash FROM users');
    const session = t.ctx.db.get<{ token_hash: string }>('SELECT token_hash FROM sessions');
    expect(user?.password_hash.startsWith('scrypt$')).toBe(true);
    expect(user?.password_hash).not.toContain(TEST_PASSWORD);
    expect(session?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(session?.token_hash).not.toBe(res.data.token);
    expect(JSON.stringify(res.body)).not.toContain('password');
  });

  it('is closed to everyone but the first member when registration is closed', async () => {
    t = createTestApp({ registration: 'closed' });
    const first = await t.anon.post<AuthResult>('/api/auth/register', registration());
    expect(first.status).toBe(201);
    const second = await t.anon.post('/api/auth/register', registration({ email: 'b@example.com' }));
    expect(second.status).toBe(403);
    expect(second.error?.code).toBe('forbidden');
  });

  it('needs an invite accepted by a registration guard in invite mode', async () => {
    t = createTestApp({ registration: 'invite' });
    const used: string[] = [];
    t.ctx.registrationGuards.push(({ input }) => {
      if (input.inviteCode === undefined) return;
      if (input.inviteCode !== 'WELCOME') throw new AppError('forbidden', 'That invite code is not valid');
      return { inviteAccepted: true, onRegistered: (user) => void used.push(user.id) };
    });
    await t.signUp();

    const none = await t.anon.post('/api/auth/register', registration());
    expect(none.error).toMatchObject({ code: 'forbidden', message: 'A valid invite code is needed to join' });
    const wrong = await t.anon.post('/api/auth/register', registration({ inviteCode: 'NOPE' }));
    expect(wrong.error).toMatchObject({ code: 'forbidden', message: 'That invite code is not valid' });
    const good = await t.anon.post<AuthResult>('/api/auth/register', registration({ inviteCode: 'WELCOME' }));
    expect(good.status).toBe(201);
    expect(used).toEqual([good.data.user.id]);
  });

  it('lets an admin override the configured registration mode at runtime', async () => {
    t = createTestApp({ registration: 'open' });
    await t.signUp();
    t.ctx.registration.setMode('closed');
    expect((await t.anon.post('/api/auth/register', registration())).status).toBe(403);
    t.ctx.registration.setMode(null);
    expect((await t.anon.post('/api/auth/register', registration())).status).toBe(201);
  });

  it('rate limits sign-ups per client', async () => {
    t = createTestApp({ rateLimits: true });
    let last = await t.anon.post('/api/auth/register', registration({ email: 'u0@example.com' }));
    for (let i = 1; i <= 10; i++) last = await t.anon.post('/api/auth/register', registration({ email: `u${i}@example.com` }));
    expect(last.status).toBe(429);
    expect(last.error?.code).toBe('rate_limited');
    expect(Number(last.headers.get('retry-after'))).toBeGreaterThan(0);
  });
});

describe('login, me and logout', () => {
  it('signs in with the right password and returns the member', async () => {
    t = createTestApp();
    const member = await t.signUp({ email: 'ada@example.com' });
    const res = await t.anon.post<AuthResult>('/api/auth/login', { email: ' ADA@example.com ', password: TEST_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.data.user.id).toBe(member.id);
    expect(res.headers.get('set-cookie')).toContain(`${SESSION_COOKIE}=${res.data.token}`);

    const me = await t.client({ Authorization: `Bearer ${res.data.token}` }).get<Me>('/api/auth/me');
    expect(me.data).toMatchObject({ id: member.id, email: 'ada@example.com' });
    expect(me.headers.get('cache-control')).toBe('no-store');
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    t = createTestApp();
    await t.signUp({ email: 'ada@example.com' });
    const wrong = await t.anon.post('/api/auth/login', { email: 'ada@example.com', password: 'wrong-password' });
    const unknown = await t.anon.post('/api/auth/login', { email: 'nobody@example.com', password: 'wrong-password' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.error).toEqual(unknown.error);
    expect(wrong.error).toMatchObject({ code: 'unauthorized', message: 'Incorrect email or password' });
  });

  it('answers 401 unauthorized on /api/auth/me when signed out', async () => {
    t = createTestApp();
    const res = await t.anon.get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ ok: false, error: { code: 'unauthorized', message: 'Sign in to continue' } });
    const bogus = await t.client({ Authorization: 'Bearer not-a-real-token-not-a-real-token' }).get('/api/auth/me');
    expect(bogus.status).toBe(401);
  });

  it('ends the session on logout and clears the cookie', async () => {
    t = createTestApp();
    const member = await t.signUp();
    const out = await member.browser.post('/api/auth/logout');
    expect(out.status).toBe(200);
    expect(out.data).toEqual({});
    expect(out.headers.get('set-cookie')).toContain(`${SESSION_COOKIE}=;`);
    expect((await member.get('/api/auth/me')).status).toBe(401);
    expect((await t.anon.post('/api/auth/logout')).status).toBe(200);
  });

  it('rejects suspended members: at sign-in and on sessions they already had', async () => {
    t = createTestApp();
    const member = await t.signUp({ email: 'ada@example.com' });
    expect((await member.get('/api/auth/me')).status).toBe(200);

    member.update({ status: 'suspended' });

    expect((await member.get('/api/auth/me')).status).toBe(401);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sessions')?.n).toBe(0);
    const login = await t.anon.post('/api/auth/login', { email: 'ada@example.com', password: TEST_PASSWORD });
    expect(login.status).toBe(403);
    expect(login.error?.code).toBe('forbidden');
    const other = await t.signUp();
    expect((await other.get(`/api/users/${member.handle}`)).status).toBe(404);
  });

  it('rate limits repeated failed sign-ins for one account and resets after a success', async () => {
    t = createTestApp({ rateLimits: true });
    await t.signUp({ email: 'ada@example.com' });
    const attempt = (password: string) => t.anon.post('/api/auth/login', { email: 'ada@example.com', password });

    for (let i = 0; i < 5; i++) expect((await attempt('wrong-password')).status).toBe(401);
    expect((await attempt(TEST_PASSWORD)).status).toBe(200);
    for (let i = 0; i < 10; i++) expect((await attempt('wrong-password')).status).toBe(401);
    const blocked = await attempt(TEST_PASSWORD);
    expect(blocked.status).toBe(429);
    expect(blocked.error).toMatchObject({ code: 'rate_limited' });
    expect((blocked.error?.details as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan(0);
  });
});

describe('password change', () => {
  it('needs the current password, then signs out every other session', async () => {
    t = createTestApp();
    const member = await t.signUp({ email: 'ada@example.com' });
    const other = t.ctx.auth.createSession(member.id);
    const otherClient = t.client({ Authorization: `Bearer ${other.token}` });

    const wrong = await member.post('/api/me/password', { currentPassword: 'nope-nope-nope', newPassword: 'a-brand-new-password' });
    expect(wrong.status).toBe(400);
    expect((wrong.error?.details as { path: string[] }[])[0]?.path).toEqual(['currentPassword']);

    const weak = await member.post('/api/me/password', { currentPassword: TEST_PASSWORD, newPassword: 'short' });
    expect(weak.status).toBe(400);

    const changed = await member.post('/api/me/password', { currentPassword: TEST_PASSWORD, newPassword: 'a-brand-new-password' });
    expect(changed.data).toEqual({});
    expect((await member.get('/api/auth/me')).status).toBe(200);
    expect((await otherClient.get('/api/auth/me')).status).toBe(401);

    expect((await t.anon.post('/api/auth/login', { email: 'ada@example.com', password: TEST_PASSWORD })).status).toBe(401);
    expect((await t.anon.post('/api/auth/login', { email: 'ada@example.com', password: 'a-brand-new-password' })).status).toBe(200);
    expect((await t.anon.post('/api/me/password', {})).status).toBe(401);
  });
});

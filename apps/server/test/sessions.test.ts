import type { Me } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { CLIENT_HEADER, SESSION_COOKIE } from '../src/core/index.ts';
import { type TestApp, createTestApp } from '../src/testing.ts';

let t: TestApp;
afterEach(async () => {
  await t?.close();
});

const DAY = 24 * 60 * 60 * 1000;
const iso = (offsetMs: number): string => new Date(Date.now() + offsetMs).toISOString();

describe('sessions', () => {
  it('accepts the same session as a cookie (browsers) and as a bearer token (native shells)', async () => {
    t = createTestApp();
    const member = await t.signUp();
    const viaBearer = await member.get<Me>('/api/auth/me');
    const viaCookie = await member.browser.get<Me>('/api/auth/me');
    expect(viaBearer.data.id).toBe(member.id);
    expect(viaCookie.data.id).toBe(member.id);
  });

  it('lasts 30 days from creation', async () => {
    t = createTestApp();
    const member = await t.signUp();
    const row = t.ctx.db.get<{ expires_at: string }>('SELECT expires_at FROM sessions WHERE user_id = ?', member.id);
    const remainingDays = (Date.parse(row?.expires_at ?? '') - Date.now()) / DAY;
    expect(remainingDays).toBeGreaterThan(29.9);
    expect(remainingDays).toBeLessThanOrEqual(30);
  });

  it('rejects and deletes an expired session', async () => {
    t = createTestApp();
    const member = await t.signUp();
    t.ctx.db.run('UPDATE sessions SET expires_at = ? WHERE user_id = ?', iso(-1000), member.id);
    expect((await member.get('/api/auth/me')).status).toBe(401);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sessions')?.n).toBe(0);
  });

  it('rolls the expiry forward when a session is used a day or more after its last refresh', async () => {
    t = createTestApp();
    const member = await t.signUp();
    t.ctx.db.run('UPDATE sessions SET expires_at = ?, refreshed_at = ? WHERE user_id = ?', iso(5 * DAY), iso(-25 * DAY), member.id);

    const res = await member.browser.get('/api/auth/me');

    expect(res.status).toBe(200);
    const row = t.ctx.db.get<{ expires_at: string }>('SELECT expires_at FROM sessions WHERE user_id = ?', member.id);
    expect(Date.parse(row?.expires_at ?? '') - Date.now()).toBeGreaterThan(29 * DAY);
    // the browser's cookie is renewed together with the session
    expect(res.headers.get('set-cookie')).toContain(`${SESSION_COOKIE}=${member.token}`);
    expect(res.headers.get('set-cookie')).toContain('Max-Age=2592000');
  });

  it('does not touch a session that was refreshed recently', async () => {
    t = createTestApp();
    const member = await t.signUp();
    const before = t.ctx.db.get<{ expires_at: string }>('SELECT expires_at FROM sessions WHERE user_id = ?', member.id);
    const res = await member.browser.get('/api/auth/me');
    const after = t.ctx.db.get<{ expires_at: string }>('SELECT expires_at FROM sessions WHERE user_id = ?', member.id);
    expect(after?.expires_at).toBe(before?.expires_at);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('removes expired sessions when the app starts', async () => {
    t = createTestApp();
    const member = await t.signUp();
    t.ctx.auth.createSession(member.id);
    t.ctx.db.run('UPDATE sessions SET expires_at = ?', iso(-1000));
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sessions')?.n).toBe(2);

    const restarted = createTestApp({ dataDir: t.dataDir });
    try {
      expect(restarted.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sessions')?.n).toBe(0);
      expect(restarted.ctx.users.count()).toBe(1);
    } finally {
      await restarted.close();
    }
  });

  it('signs a member out everywhere with revokeSessions', async () => {
    t = createTestApp();
    const member = await t.signUp();
    t.ctx.auth.createSession(member.id);
    expect(t.ctx.auth.revokeSessions(member.id)).toBe(2);
    expect((await member.get('/api/auth/me')).status).toBe(401);
  });

  it('prefers the bearer token over a cookie when both are sent', async () => {
    t = createTestApp();
    const ada = await t.signUp({ name: 'Ada' });
    const grace = await t.signUp({ name: 'Grace' });
    const both = t.client({ Authorization: `Bearer ${grace.token}`, Cookie: `${SESSION_COOKIE}=${ada.token}`, [CLIENT_HEADER]: 'web' });
    expect((await both.get<Me>('/api/auth/me')).data.id).toBe(grace.id);
  });
});

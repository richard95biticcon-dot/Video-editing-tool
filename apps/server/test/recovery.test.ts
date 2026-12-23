import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AuthResult, DomainEvents, PasswordResetLink, PasswordResetStatus, PublicUser } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase, runMigrations } from '../src/core/db.ts';
import { coreMigrations } from '../src/core/migrations.ts';
import { type TestApp, type TestMember, TEST_PASSWORD, createTestApp } from '../src/testing.ts';

let t: TestApp;
afterEach(async () => {
  await t?.close();
});

const NEW_PASSWORD = 'a-brand-new-password';
const login = (email: string, password: string) => t.anon.post<AuthResult>('/api/auth/login', { email, password });
const tokenOf = (link: PasswordResetLink): string => link.url.split('/reset/')[1] ?? '';

async function issue(admin: TestMember, member: TestMember): Promise<PasswordResetLink> {
  const res = await admin.post<PasswordResetLink>(`/api/users/${member.id}/password-reset`);
  expect(res.status).toBe(200);
  return res.data;
}

describe('password recovery', () => {
  it('lets an admin issue a one-time link with which the member chooses a new password', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp({ email: 'ada@example.com' });
    const actions: DomainEvents['admin.action'][] = [];
    t.ctx.bus.on('admin.action', (action) => void actions.push(action));

    const link = await issue(admin, ada);
    const token = tokenOf(link);
    expect(link.url).toBe(`http://localhost/reset/${token}`);
    expect(token.length).toBeGreaterThan(30);
    const hours = (Date.parse(link.expiresAt) - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThanOrEqual(24);
    expect(actions).toEqual([
      { actorId: admin.id, action: 'core.password_reset_issued', targetType: 'user', targetId: ada.id, summary: `Issued a password reset link for @${ada.handle}` },
    ]);
    // Only a hash is stored: the database never holds a usable link.
    expect(JSON.stringify(t.ctx.db.all('SELECT * FROM password_resets'))).not.toContain(token);

    expect((await t.anon.get<PasswordResetStatus>(`/api/auth/reset/${token}`)).data).toEqual({ valid: true });
    const reset = await t.anon.post('/api/auth/reset', { token, newPassword: NEW_PASSWORD });
    expect(reset.status).toBe(200);
    expect(reset.data).toEqual({});

    expect((await login('ada@example.com', TEST_PASSWORD)).status).toBe(401);
    expect((await login('ada@example.com', NEW_PASSWORD)).status).toBe(200);
  });

  it('ends every session of the member when the password is reset', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();
    const stream = await ada.raw('GET', '/api/stream');
    expect(t.ctx.realtime.isOnline(ada.id)).toBe(true);

    const token = tokenOf(await issue(admin, ada));
    expect((await ada.get('/api/auth/me')).status).toBe(200);
    await t.anon.post('/api/auth/reset', { token, newPassword: NEW_PASSWORD });

    expect((await ada.get('/api/auth/me')).status).toBe(401);
    expect(t.ctx.realtime.isOnline(ada.id)).toBe(false);
    await stream.body?.cancel();
  });

  it('accepts a link once, and never after it expired or was replaced', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp({ email: 'ada@example.com' });

    const used = tokenOf(await issue(admin, ada));
    expect((await t.anon.post('/api/auth/reset', { token: used, newPassword: NEW_PASSWORD })).status).toBe(200);
    const again = await t.anon.post('/api/auth/reset', { token: used, newPassword: 'yet-another-password' });
    expect(again.status).toBe(400);
    expect(again.error).toMatchObject({ code: 'bad_request', details: [{ path: ['token'] }] });
    expect((await t.anon.get<PasswordResetStatus>(`/api/auth/reset/${used}`)).data).toEqual({ valid: false });
    expect((await login('ada@example.com', NEW_PASSWORD)).status).toBe(200);

    const first = tokenOf(await issue(admin, ada));
    const second = tokenOf(await issue(admin, ada));
    expect((await t.anon.get<PasswordResetStatus>(`/api/auth/reset/${first}`)).data).toEqual({ valid: false });
    expect((await t.anon.get<PasswordResetStatus>(`/api/auth/reset/${second}`)).data).toEqual({ valid: true });

    t.ctx.db.run('UPDATE password_resets SET expires_at = ?', new Date(Date.now() - 1000).toISOString());
    expect((await t.anon.get<PasswordResetStatus>(`/api/auth/reset/${second}`)).data).toEqual({ valid: false });
    expect((await t.anon.post('/api/auth/reset', { token: second, newPassword: 'yet-another-password' })).status).toBe(400);
    expect((await login('ada@example.com', NEW_PASSWORD)).status).toBe(200);
  });

  it('keeps the link usable when the new password is too weak, and says nothing useful about unknown links', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();
    const token = tokenOf(await issue(admin, ada));

    const weak = await t.anon.post('/api/auth/reset', { token, newPassword: 'short' });
    expect(weak.status).toBe(400);
    expect(weak.error).toMatchObject({ details: [{ path: ['newPassword'] }] });
    expect((await t.anon.get<PasswordResetStatus>(`/api/auth/reset/${token}`)).data).toEqual({ valid: true });

    expect((await t.anon.get<PasswordResetStatus>('/api/auth/reset/not-a-real-token-not-a-real-token-0000')).data).toEqual({ valid: false });
    expect((await t.anon.get<PasswordResetStatus>('/api/auth/reset/short')).data).toEqual({ valid: false });
  });

  it('never writes a reset token to the log, even at the most talkative level', async () => {
    const lines: string[] = [];
    t = createTestApp({ logLevel: 'debug', logSink: (_level, line) => void lines.push(line) });
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();
    const token = tokenOf(await issue(admin, ada));
    await t.anon.get(`/api/auth/reset/${token}`);
    await t.anon.post('/api/auth/reset', { token, newPassword: NEW_PASSWORD });
    expect(lines.some((line) => line.includes('/api/auth/reset/[token]'))).toBe(true);
    expect(lines.join('\n')).not.toContain(token);
  });

  it('is for admins only, and only for accounts that exist', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    const moderator = await t.signUp({ role: 'moderator' });
    const ada = await t.signUp();

    expect((await t.anon.post(`/api/users/${ada.id}/password-reset`)).status).toBe(401);
    expect((await ada.post(`/api/users/${ada.id}/password-reset`)).status).toBe(403);
    expect((await moderator.post(`/api/users/${ada.id}/password-reset`)).status).toBe(403);
    expect((await admin.post('/api/users/nobody/password-reset')).status).toBe(404);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM password_resets')?.n).toBe(0);
  });

  it('builds the link from the address the admin is using when no public address is configured', async () => {
    t = createTestApp({ publicUrl: undefined });
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();
    const res = await admin.post<PasswordResetLink>(`http://guild.internal:9000/api/users/${ada.id}/password-reset`);
    expect(res.data.url).toMatch(/^http:\/\/guild\.internal:9000\/reset\/.{30,}$/);
  });
});

describe('changing a member’s email address', () => {
  it('lets an admin correct the address the member signs in with', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp({ email: 'ada@exmaple.com' });
    const actions: string[] = [];
    t.ctx.bus.on('admin.action', (action) => void actions.push(action.action));

    const res = await admin.patch<PublicUser>(`/api/users/${ada.id}/email`, { email: ' Ada@Example.com ' });
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({ id: ada.id, handle: ada.handle });
    expect(res.data).not.toHaveProperty('email');
    expect(actions).toEqual(['core.email_changed']);

    expect(ada.fresh().email).toBe('ada@example.com');
    expect((await login('ada@exmaple.com', TEST_PASSWORD)).status).toBe(401);
    expect((await login('ada@example.com', TEST_PASSWORD)).status).toBe(200);
  });

  it('refuses an address another account has, an address that is not one, and anyone who is not an admin', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp({ email: 'ada@example.com' });
    const grace = await t.signUp({ email: 'grace@example.com' });

    const taken = await admin.patch(`/api/users/${ada.id}/email`, { email: 'GRACE@example.com' });
    expect(taken.status).toBe(409);
    expect(taken.error).toMatchObject({ code: 'conflict', details: { field: 'email' } });
    expect((await admin.patch(`/api/users/${ada.id}/email`, { email: 'not-an-address' })).status).toBe(400);
    expect((await admin.patch('/api/users/nobody/email', { email: 'new@example.com' })).status).toBe(404);
    expect((await grace.patch(`/api/users/${ada.id}/email`, { email: 'new@example.com' })).status).toBe(403);
    expect((await t.anon.patch(`/api/users/${ada.id}/email`, { email: 'new@example.com' })).status).toBe(401);
    expect(ada.fresh().email).toBe('ada@example.com');
  });
});

describe('closing an account', () => {
  it('needs the password, then anonymises the account, ends its sessions and announces it', async () => {
    t = createTestApp();
    const ada = await t.signUp({ email: 'ada@example.com', name: 'Ada Lovelace', handle: 'ada' });
    ada.update({ headline: 'Analyst', bio: 'Notes on the engine', avatarUrl: 'https://example.com/ada.png', business: { businessName: 'Engines Ltd' } });
    const deleted: string[] = [];
    t.ctx.bus.on('user.deleted', ({ userId }) => void deleted.push(userId));
    const stream = await ada.raw('GET', '/api/stream');

    expect((await t.anon.delete('/api/me', { body: { password: TEST_PASSWORD } })).status).toBe(401);
    const wrong = await ada.delete('/api/me', { body: { password: 'not-my-password' } });
    expect(wrong.status).toBe(400);
    expect(wrong.error).toMatchObject({ details: [{ path: ['password'] }] });
    expect((await ada.delete('/api/me', { body: {} })).status).toBe(400);
    expect(deleted).toEqual([]);

    const closed = await ada.browser.delete('/api/me', { body: { password: TEST_PASSWORD } });
    expect(closed.status).toBe(200);
    expect(closed.data).toEqual({});
    expect(closed.headers.get('set-cookie')).toContain('guild_session=;');
    expect(deleted).toEqual([ada.id]);

    const user = t.ctx.users.getById(ada.id);
    expect(user).toMatchObject({
      name: 'Deleted member',
      handle: `deleted_${ada.id.slice(-16)}`,
      email: '',
      headline: '',
      bio: '',
      avatarUrl: null,
      role: 'member',
      status: 'deleted',
    });
    expect(user?.business.businessName).toBe('');
    // Nothing that identified the member is left in the row.
    const row = JSON.stringify(t.ctx.db.get('SELECT * FROM users WHERE id = ?', ada.id));
    for (const trace of ['ada@example.com', 'Ada Lovelace', 'Analyst', 'Notes on the engine', 'ada.png', 'Engines Ltd', 'scrypt$']) expect(row).not.toContain(trace);

    expect((await ada.get('/api/auth/me')).status).toBe(401);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?', ada.id)?.n).toBe(0);
    expect(t.ctx.realtime.isOnline(ada.id)).toBe(false);
    await stream.body?.cancel();
    expect((await login('ada@example.com', TEST_PASSWORD)).status).toBe(401);
    expect((await login(`deleted_${ada.id}@deleted.invalid`, TEST_PASSWORD)).status).toBe(401);
    // The address is free again.
    expect((await t.anon.post('/api/auth/register', { email: 'ada@example.com', password: TEST_PASSWORD, name: 'Ada Again' })).status).toBe(201);
  });

  it('leaves a closed account closed: no profile, no changes, no reset link', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();
    await ada.delete('/api/me', { body: { password: TEST_PASSWORD } });
    const handle = t.ctx.users.getById(ada.id)?.handle ?? '';

    expect((await admin.get(`/api/users/${handle}`)).status).toBe(404);
    expect(() => t.ctx.users.update(ada.id, { status: 'active' })).toThrow(/closed/);
    expect(() => t.ctx.users.setEmail(ada.id, 'back@example.com')).toThrow(/closed/);
    expect((await admin.post(`/api/users/${ada.id}/password-reset`)).status).toBe(404);
    expect((await admin.patch(`/api/users/${ada.id}/email`, { email: 'back@example.com' })).status).toBe(404);
    expect(t.ctx.users.close(ada.id).status).toBe('deleted');
    expect(t.ctx.stats.collect().members).toMatchObject({ total: 1, closed: 1, suspended: 0 });
  });

  it('does not let the only admin close the account that runs the platform', async () => {
    t = createTestApp();
    const owner = await t.signUp({ role: 'admin' });
    const refused = await owner.delete('/api/me', { body: { password: TEST_PASSWORD } });
    expect(refused.status).toBe(409);
    expect(refused.error?.message).toMatch(/only admin/);
    expect(owner.fresh().role).toBe('admin');

    await t.signUp({ role: 'admin' });
    expect((await owner.delete('/api/me', { body: { password: TEST_PASSWORD } })).status).toBe(200);
  });
});

describe('the migration that adds the "deleted" status', () => {
  it('keeps every member, their status and everything that points at them', () => {
    const dir = mkdtempSync(join(tmpdir(), 'guild-migrate-'));
    const db = openDatabase(join(dir, 'guild.sqlite'));
    try {
      runMigrations(db, [{ owner: 'core', migrations: coreMigrations.slice(0, 3) }]);
      const insert = (id: string, status: string): void => {
        db.run(
          `INSERT INTO users (id, email, handle, password_hash, name, status, created_at, updated_at) VALUES (?, ?, ?, 'hash', ?, ?, 'then', 'then')`,
          id, `${id}@example.com`, id, id, status,
        );
        db.run(`INSERT INTO sessions (id, token_hash, user_id, created_at, refreshed_at, expires_at) VALUES (?, ?, ?, 'then', 'then', 'later')`, `s-${id}`, `t-${id}`, id);
      };
      insert('ada', 'active');
      insert('bob', 'suspended');
      expect(() => db.run("UPDATE users SET status = 'deleted' WHERE id = 'ada'")).toThrow(/CHECK/);

      runMigrations(db, [{ owner: 'core', migrations: coreMigrations }]);

      expect(db.all('SELECT id, status, email FROM users ORDER BY id')).toEqual([
        { id: 'ada', status: 'active', email: 'ada@example.com' },
        { id: 'bob', status: 'suspended', email: 'bob@example.com' },
      ]);
      expect(db.all<{ id: string }>('SELECT id FROM sessions ORDER BY id').map((row) => row.id)).toEqual(['s-ada', 's-bob']);
      db.run("UPDATE users SET status = 'deleted' WHERE id = 'ada'");
      expect(() => db.run("UPDATE users SET status = 'gone' WHERE id = 'bob'")).toThrow(/CHECK/);
      // Deleting a member still takes their sessions along.
      db.run("DELETE FROM users WHERE id = 'bob'");
      expect(db.all<{ id: string }>('SELECT id FROM sessions').map((row) => row.id)).toEqual(['s-ada']);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

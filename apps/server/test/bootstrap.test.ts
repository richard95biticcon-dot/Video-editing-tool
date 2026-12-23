import type { AuthResult, PublicConfig } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { type TestApp, type TestAppOptions, TEST_PASSWORD, createTestApp } from '../src/testing.ts';

let t: TestApp;
let lines: string[] = [];
afterEach(async () => {
  await t?.close();
  lines = [];
});

/** A hosted production server, as `npm start` or the Docker image runs it. */
const hosted = (options: TestAppOptions = {}): TestApp =>
  createTestApp({
    env: 'production',
    publicUrl: 'https://guild.example.com',
    trustProxy: 1,
    logLevel: 'warn',
    logSink: (_level, line) => void lines.push(line),
    ...options,
  });

const register = (overrides: Record<string, unknown> = {}) =>
  t.anon.post<AuthResult>('/api/auth/register', { email: 'stranger@example.com', password: TEST_PASSWORD, name: 'A Stranger', ...overrides });
const config = async (): Promise<PublicConfig> => (await t.anon.get<PublicConfig>('/api/config')).data;
const setupCodeFromLog = (): string => /setup code: ([A-Z0-9-]+)/.exec(lines.join('\n'))?.[1] ?? '';

describe('the first admin of a hosted server', () => {
  it('cannot be claimed by whoever registers first: it takes the setup code from the server log', async () => {
    t = hosted();
    const code = setupCodeFromLog();
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(lines.join('\n')).toContain(`https://guild.example.com/register?setup=${code}`);
    expect(await config()).toMatchObject({ registrationOpen: true, inviteOnly: false, setupRequired: true });

    const without = await register();
    expect(without.status).toBe(403);
    expect(without.error).toMatchObject({ code: 'forbidden', details: { field: 'setupCode' } });
    expect(without.error?.message).toMatch(/setup code from the server log/);
    const wrong = await register({ setupCode: 'AAAA-BBBB-CCCC' });
    expect(wrong.status).toBe(403);
    expect(wrong.error?.message).toMatch(/not right/);
    expect(t.ctx.users.count()).toBe(0);

    // Typed by hand: lower case and without the dashes is the same code.
    const owner = await register({ email: 'owner@example.com', name: 'The Owner', setupCode: code.replaceAll('-', '').toLowerCase() });
    expect(owner.status).toBe(201);
    expect(owner.data.user).toMatchObject({ role: 'admin', tier: 'elite' });
  });

  it('spends the code: afterwards anyone may join as an ordinary member and the code opens nothing', async () => {
    t = hosted();
    const code = setupCodeFromLog();
    await register({ email: 'owner@example.com', setupCode: code });

    expect(await config()).not.toHaveProperty('setupRequired');
    const next = await register({ setupCode: code });
    expect(next.status).toBe(201);
    expect(next.data.user).toMatchObject({ role: 'member', tier: 'free' });
    expect(t.ctx.settings.has('core.setupCode')).toBe(false);
  });

  it('keeps the same code across restarts until it is used, and prints none once there is an admin', async () => {
    t = hosted();
    const code = setupCodeFromLog();
    lines = [];
    const restarted = hosted({ dataDir: t.dataDir });
    try {
      expect(setupCodeFromLog()).toBe(code);
      await restarted.ctx.auth.createUser({ email: 'owner@example.com', password: TEST_PASSWORD, name: 'Owner', setupCode: code });
    } finally {
      await restarted.close();
    }
    lines = [];
    const again = hosted({ dataDir: t.dataDir });
    try {
      expect(lines.join('\n')).not.toMatch(/setup code/);
    } finally {
      await again.close();
    }
  });

  it('holds even when registration is closed or by invitation: the mode is no way around the code', async () => {
    t = hosted({ registration: 'closed' });
    expect(await config()).toMatchObject({ registrationOpen: true, setupRequired: true });
    expect((await register()).status).toBe(403);
    const owner = await register({ email: 'owner@example.com', setupCode: setupCodeFromLog() });
    expect(owner.data.user.role).toBe('admin');
    expect(await config()).toMatchObject({ registrationOpen: false, inviteOnly: false });
    expect((await register()).error?.message).toBe('Registration is closed right now');
  });

  it('with ADMIN_EMAIL, promotes that address only — never the first stranger — and needs no code', async () => {
    t = hosted({ adminEmail: 'owner@example.com' });
    expect(lines.join('\n')).not.toMatch(/setup code/);
    expect(await config()).not.toHaveProperty('setupRequired');

    const stranger = await register();
    expect(stranger.status).toBe(201);
    expect(stranger.data.user).toMatchObject({ role: 'member', tier: 'free' });

    const owner = await register({ email: 'Owner@Example.com', name: 'The Owner' });
    expect(owner.data.user).toMatchObject({ role: 'admin', tier: 'elite' });
  });

  it('with ADMIN_EMAIL and closed registration, lets only the owner in', async () => {
    t = hosted({ adminEmail: 'owner@example.com', registration: 'closed' });
    expect(await config()).toMatchObject({ registrationOpen: true });
    const stranger = await register();
    expect(stranger.status).toBe(403);
    expect(stranger.error?.message).toBe('Registration is closed right now');
    expect((await register({ email: 'owner@example.com' })).data.user.role).toBe('admin');
    expect(await config()).toMatchObject({ registrationOpen: false });
  });

  it('stops treating ADMIN_EMAIL as special once the platform has its admin', async () => {
    t = hosted({ adminEmail: 'owner@example.com' });
    await t.signUp({ role: 'admin' });
    const late = await register({ email: 'owner@example.com' });
    expect(late.data.user).toMatchObject({ role: 'member', tier: 'free' });
  });
});

describe('the first admin elsewhere', () => {
  it('is simply the first account in a single-user install, even in production', async () => {
    t = createTestApp({ env: 'production', standalone: true, logLevel: 'warn', logSink: (_level, line) => void lines.push(line) });
    expect(lines.join('\n')).not.toMatch(/setup code/);
    expect(await config()).not.toHaveProperty('setupRequired');
    expect((await register()).data.user).toMatchObject({ role: 'admin', tier: 'elite' });
    expect((await register({ email: 'second@example.com' })).data.user.role).toBe('member');
  });

  it('is simply the first account in development', async () => {
    t = createTestApp({ env: 'development', logLevel: 'warn', logSink: (_level, line) => void lines.push(line) });
    expect(lines.join('\n')).not.toMatch(/setup code/);
    expect((await register()).data.user.role).toBe('admin');
  });
});

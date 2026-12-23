import type { Me } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { CLIENT_HEADER, SESSION_COOKIE } from '../src/core/index.ts';
import { type TestApp, TEST_PASSWORD, createTestApp } from '../src/testing.ts';

let t: TestApp;
afterEach(async () => {
  await t?.close();
});

describe('CSRF defense', () => {
  it('refuses a cookie-authenticated mutation without the client header', async () => {
    t = createTestApp();
    const member = await t.signUp();
    const cookieOnly = t.client({ Cookie: `${SESSION_COOKIE}=${member.token}` });

    const res = await cookieOnly.patch('/api/me', { headline: 'Changed by a forged form' });

    expect(res.status).toBe(403);
    expect(res.error?.code).toBe('forbidden');
    expect(member.fresh().headline).toBe('');
  });

  it('accepts the same mutation when the web client header is present', async () => {
    t = createTestApp();
    const member = await t.signUp();
    const res = await member.browser.patch<Me>('/api/me', { headline: 'Changed on purpose' });
    expect(res.status).toBe(200);
    expect(res.data.headline).toBe('Changed on purpose');
  });

  it('refuses mutations whose Origin is not an allowed origin, even with the header', async () => {
    t = createTestApp();
    const member = await t.signUp();
    const res = await member.browser.patch('/api/me', { headline: 'x' }, { headers: { Origin: 'https://evil.example' } });
    expect(res.status).toBe(403);
    expect(member.fresh().headline).toBe('');
  });

  it('accepts the public URL, configured origins, native shells and the request host as origins', async () => {
    t = createTestApp({ publicUrl: 'https://guild.example.com', corsOrigins: ['https://app.example.com'] });
    const member = await t.signUp();
    for (const origin of ['https://guild.example.com', 'https://app.example.com', 'capacitor://localhost', 'http://localhost', 'app://guild']) {
      const res = await member.browser.patch('/api/me', { headline: origin }, { headers: { Origin: origin } });
      expect(res.status, origin).toBe(200);
    }
    const sameHost = await member.browser.patch('/api/me', { headline: 'same host' }, { headers: { Origin: 'https://proxy.example.net', Host: 'proxy.example.net' } });
    expect(sameHost.status).toBe(200);
  });

  it('blocks cross-site sign-in and sign-up attempts (login CSRF)', async () => {
    t = createTestApp();
    await t.signUp({ email: 'ada@example.com' });
    const evil = { headers: { Origin: 'https://evil.example' } };
    expect((await t.anon.post('/api/auth/login', { email: 'ada@example.com', password: TEST_PASSWORD }, evil)).status).toBe(403);
    expect((await t.anon.post('/api/auth/register', { email: 'x@example.com', password: TEST_PASSWORD, name: 'X' }, evil)).status).toBe(403);
    expect(t.ctx.users.count()).toBe(1);
  });

  it('does not apply to bearer tokens, which browsers never attach on their own', async () => {
    t = createTestApp();
    const member = await t.signUp();
    const res = await member.patch<Me>('/api/me', { headline: 'From the desktop app' });
    expect(res.status).toBe(200);
  });

  it('does not apply to reads', async () => {
    t = createTestApp();
    const member = await t.signUp();
    const cookieOnly = t.client({ Cookie: `${SESSION_COOKIE}=${member.token}`, Origin: 'https://evil.example' });
    expect((await cookieOnly.get('/api/auth/me')).status).toBe(200);
  });

  it('exposes the header name the web client must send', () => {
    expect(CLIENT_HEADER).toBe('X-Guild-Client');
  });
});

describe('CORS', () => {
  it('allows credentials for configured origins and native shells only', async () => {
    t = createTestApp({ publicUrl: 'https://guild.example.com' });
    const allowed = await t.anon.raw('OPTIONS', '/api/auth/me', {
      headers: { Origin: 'capacitor://localhost', 'Access-Control-Request-Method': 'PATCH', 'Access-Control-Request-Headers': 'authorization,x-guild-client' },
    });
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('access-control-allow-origin')).toBe('capacitor://localhost');
    expect(allowed.headers.get('access-control-allow-credentials')).toBe('true');
    expect(allowed.headers.get('access-control-allow-headers')?.toLowerCase()).toContain('x-guild-client');
    expect(allowed.headers.get('access-control-allow-headers')?.toLowerCase()).toContain('authorization');

    const denied = await t.anon.raw('GET', '/api/health', { headers: { Origin: 'https://evil.example' } });
    expect(denied.headers.get('access-control-allow-origin')).toBeNull();
  });
});

import { mkdirSync, writeFileSync } from 'node:fs';
import { request, type IncomingHttpHeaders } from 'node:http';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { readConfig } from './config';
import { startServer, type RunningServer } from './server';
import { SignIn, whereTo } from './signin';
import { tempDir, testConfig } from './testing';

const dir = tempDir('signin');
for (const name of Object.keys(process.env)) if (/^ANTHROPIC_|_API_KEY$|_TOKEN$/.test(name)) delete process.env[name];
process.env.ANTHROPIC_CONFIG_DIR = join(dir, 'no-sign-in');

const ORIGIN = 'https://cutroom.example.com';
const PASSWORD = 'a long & "odd" password';
const hosted = { origins: [ORIGIN], password: PASSWORD };
const PAGE = { accept: 'text/html' };
let server: RunningServer;

interface Answer { status: number; headers: IncomingHttpHeaders; text: string }
/** What arrives behind the service that takes in https and passes it on. */
function send(path: string, { method = 'GET', headers = {}, body }: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<Answer> {
  const usual = { host: 'cutroom.example.com', ...(method === 'GET' ? {} : { origin: ORIGIN }) };
  return new Promise((done, failed) => {
    request({ host: '127.0.0.1', port: server.port, path, method, headers: { ...usual, ...headers } }, (response) => {
      let text = '';
      response.setEncoding('utf8').on('data', (part) => (text += part)).on('end', () => done({ status: response.statusCode!, headers: response.headers, text }));
    }).on('error', failed).end(body);
  });
}
const signIn = (password: string, next = '/', headers: Record<string, string> = {}) =>
  send('/signin', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams({ password, next }).toString() });
const cookieOf = ({ headers }: Answer): string => headers['set-cookie']?.[0]?.split(';')[0] ?? '';
const change = (path: string, body: unknown, cookie: string, method = 'POST') => send(path, { method, headers: { cookie, 'content-type': 'application/json', 'x-cutroom': '1' }, body: JSON.stringify(body) });

beforeAll(async () => {
  const webDir = join(dir, 'web');
  mkdirSync(join(webDir, 'assets'), { recursive: true });
  writeFileSync(join(webDir, 'index.html'), '<!doctype html><title>The app</title>');
  writeFileSync(join(webDir, 'assets', 'app-1.js'), 'export {};');
  server = await startServer({ ...testConfig(join(dir, 'data')), webDir, hosted });
}, 30_000);
afterAll(() => server.close());

describe('a copy on the web', () => {
  it('lets nobody see anything without the password', async () => {
    for (const path of ['/api/projects', '/api/settings', '/api/outside', '/media/a/b/original', '/assets/app-1.js', '/', '//api/projects', '/%61pi/projects', '/api/health/', '/API/settings']) {
      const { status, text } = await send(path);
      expect(status, path).toBeGreaterThanOrEqual(400);
      expect(text, path).not.toContain('The app');
    }
    const settings = await send('/api/settings', { headers: PAGE });
    expect([settings.status, JSON.parse(settings.text).error.code]).toEqual([401, 'signed_out']);
    expect((await change('/api/projects', { name: 'x', kind: 'ad' }, '')).status).toBe(401);
    expect((await change('/api/signout', { everywhere: true }, '')).status).toBe(401);
  });

  it('shows the door in place of a page, and goes on to that page', async () => {
    const door = await send('/p/prj_1/edit?x="><script>', { headers: PAGE });
    expect(door.status).toBe(401);
    expect(door.text).toContain('name="next" value="/p/prj_1/edit"');
    expect(door.text).not.toContain('<script>');
    expect(door.headers['content-security-policy']).toContain("default-src 'none'");
    const into = await signIn(PASSWORD, '/p/prj_1/edit');
    expect([into.status, into.headers.location]).toEqual([303, '/p/prj_1/edit']);
    expect(into.headers['set-cookie']![0]).toMatch(/^__Host-cutroom=\d+\.[\w-]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=2592000; Secure$/);
    const cookie = cookieOf(into);
    const page = await send('/p/prj_1/edit', { headers: { ...PAGE, cookie } });
    expect(page).toMatchObject({ status: 200, text: expect.stringContaining('The app') });
    expect(page.headers['content-security-policy']).toContain('wss://cutroom.example.com');
    expect(page.headers['strict-transport-security']).toBeTruthy();
    expect((await send('/api/projects', { headers: { cookie } })).status).toBe(200);
    expect((await change('/api/projects', { name: 'Mine', kind: 'ad' }, cookie)).status).toBe(200);
  });

  it('never leads anywhere else after the password', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'evil', '', '/a b', '/a\r\nx: y']) expect(whereTo(bad), bad).toBe('/');
    expect(whereTo('/p/prj_1/edit')).toBe('/p/prj_1/edit');
  });

  it('refuses other names, other sites and made-up cookies', async () => {
    const cookie = cookieOf(await signIn(PASSWORD));
    expect((await send('/api/projects', { headers: { cookie, host: 'evil.example' } })).status).toBe(403);
    expect((await send('/api/projects', { headers: { cookie, host: `localhost:${server.port}` } })).status).toBe(403);
    expect((await signIn(PASSWORD, '/', { origin: 'https://evil.example' })).status).toBe(403);
    expect((await send('/api/projects', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' })).status).toBe(403);
    const [name, value] = cookie.split('=') as [string, string];
    const later = String(Date.now() + 1e10);
    for (const forged of [`${name}=${later}.${value.split('.')[1]}`, `${name}=${later}`, `${name}=.`, `${name}=`, `cutroom=${value}`]) expect((await send('/api/projects', { headers: { cookie: forged } })).status, forged).toBe(401);
  });

  it('opens sockets only for those who signed in, and closes them when everybody is signed out', async () => {
    const open = (cookie: string) => new WebSocket(`ws://127.0.0.1:${server.port}/api/events`, { headers: { host: 'cutroom.example.com', origin: ORIGIN, cookie } });
    const refused = await new Promise<string>((done) => open('').on('error', (error) => done(error.message)));
    expect(refused).toContain('401');
    const cookie = cookieOf(await signIn(PASSWORD));
    const socket = open(cookie);
    await new Promise((done) => socket.once('message', done));
    const closed = new Promise((done) => socket.once('close', done));
    const out = await change('/api/signout', { everywhere: true }, cookie);
    expect(out).toMatchObject({ status: 200 });
    expect(out.headers['set-cookie']![0]).toContain('Max-Age=0');
    await closed;
    expect((await send('/api/projects', { headers: { cookie } })).status).toBe(401);
  });

  it('says plainly what it cannot do from there', async () => {
    const cookie = cookieOf(await signIn(PASSWORD));
    const said = [
      await change('/api/projects/prj_1/assets/link', { path: '/etc' }, cookie), await change('/api/projects/prj_1/assets/look', { folder: '/' }, cookie), await change('/api/projects/prj_1/assets/a/relink', { path: '/etc/passwd' }, cookie),
      await change('/api/projects/prj_1/exports/show', {}, cookie), await change('/api/exports/j/show', {}, cookie), await change('/api/outside', { on: true }, cookie, 'PUT'),
    ];
    for (const { status, text } of said) expect([status, JSON.parse(text).error.code]).toEqual([422, 'unsupported']);
    expect((await send('/outside/call', { method: 'POST', headers: { host: `localhost:${server.port}`, 'content-type': 'application/json' }, body: '{}' })).status).toBe(403);
  });

  it('answers the one who asks whether it is well, under any name', async () => {
    const { status, text } = await send('/api/health', { headers: { host: '10.0.0.7:4317' } });
    expect([status, JSON.parse(text)]).toEqual([200, { app: 'cutroom', version: '', pid: process.pid }]);
  });

  it('stops listening to guesses, while those inside go on', async () => {
    const cookie = cookieOf(await signIn(PASSWORD));
    const answers: Answer[] = [];
    for (let i = 0; i < 31; i++) answers.push(await signIn(`guess ${i}`));
    expect(answers[0]).toMatchObject({ status: 401, text: expect.stringContaining('That is not the password.') });
    expect(answers[0]!.headers['set-cookie']).toBeUndefined();
    expect(answers.at(-1)!.status).toBe(429);
    expect((await signIn(PASSWORD)).status).toBe(429);
    expect((await send('/api/projects', { headers: { cookie } })).status).toBe(200);
  });
});

describe('the cookie', () => {
  const headersOf = (cookie: string) => ({ headers: { cookie: cookie.split(';')[0]! } });

  it('lasts a month, over restarts, and ends with a new password', async () => {
    const folder = tempDir('cookie');
    let now = 1_000_000;
    const door = await SignIn.open(folder, hosted, () => now);
    const cookie = headersOf(door.fresh());
    expect((await SignIn.open(folder, hosted, () => now)).left(cookie)).toBeGreaterThan(0);
    expect((await SignIn.open(folder, { ...hosted, password: 'another password' }, () => now)).left(cookie)).toBe(0);
    now += 31 * 86_400_000;
    expect(door.left(cookie)).toBe(0);
  });
});

describe('starting on the web', () => {
  const env = { CUTROOM_HOSTED: '1', RENDER_EXTERNAL_URL: 'https://cutroom-x.onrender.com', CUTROOM_PASSWORD: 'twelve signs', PORT: '10000' };

  it('takes the address and the port from the service', () => {
    expect(readConfig(env, [])).toMatchObject({ host: '0.0.0.0', port: 10_000, hosted: { origins: ['https://cutroom-x.onrender.com'], password: 'twelve signs' } });
    expect(readConfig({ ...env, CUTROOM_PUBLIC_URL: 'https://edit.example.com/' }, []).hosted!.origins).toEqual(['https://edit.example.com', 'https://cutroom-x.onrender.com']);
  });

  it('does not start without a password, an address or https', () => {
    expect(() => readConfig({ ...env, CUTROOM_PASSWORD: '' }, [])).toThrow('without a good password');
    expect(() => readConfig({ ...env, CUTROOM_PASSWORD: 'short' }, [])).toThrow('without a good password');
    expect(() => readConfig({ ...env, RENDER_EXTERNAL_URL: '' }, [])).toThrow('does not know its address');
    expect(() => readConfig({ ...env, CUTROOM_PUBLIC_URL: 'http://edit.example.com' }, [])).toThrow('cannot be the address');
  });

  it('stays on the own computer otherwise', () => {
    expect(readConfig({ PORT: '10000', CUTROOM_PASSWORD: 'twelve signs' }, [])).toMatchObject({ host: '127.0.0.1', port: 4317 });
    expect(readConfig({}, []).hosted).toBeUndefined();
  });
});

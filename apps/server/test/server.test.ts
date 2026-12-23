import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AuthResult, Me } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { type ServerModule, ok } from '../src/core/index.ts';
import { type RunningServer, startServer } from '../src/main.ts';
import { FIXTURE_CONTENT_DIR, TEST_PASSWORD } from '../src/testing.ts';

let running: RunningServer | null = null;
const dirs: string[] = [];
afterEach(async () => {
  await running?.stop();
  running = null;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const probe: ServerModule = {
  name: 'probe',
  migrations: [],
  register(app) {
    app.get('/api/probe/ip', (c) => ok(c, { ip: c.get('clientIp') }));
  },
};

/** Starts a real HTTP server on a free port chosen by the operating system. */
async function start(extra: Parameters<typeof startServer>[0] = {}): Promise<RunningServer> {
  const dataDir = mkdtempSync(join(tmpdir(), 'guild-http-'));
  dirs.push(dataDir);
  running = await startServer({
    env: 'test',
    processEnv: {},
    port: 0,
    host: '127.0.0.1',
    dataDir,
    contentDir: FIXTURE_CONTENT_DIR,
    webDist: join(dataDir, 'web-dist'),
    appSecret: 'http-secret-http-secret-http-secret-http',
    logLevel: 'silent',
    scryptCost: 1024,
    modules: [probe],
    ...extra,
  });
  return running;
}

describe('HTTP server', () => {
  it('listens on the given port, serves the API over a real socket and stops cleanly', async () => {
    const server = await start();
    expect(server.port).toBeGreaterThan(0);
    expect(server.url).toBe(`http://127.0.0.1:${server.port}`);

    const health = await fetch(`${server.url}/api/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true, data: { status: 'ok', version: '0.1.0', lessons: 6 } });

    const registered = await fetch(`${server.url}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ada@example.com', password: TEST_PASSWORD, name: 'Ada' }),
    });
    const { data } = (await registered.json()) as { data: AuthResult };
    const me = await fetch(`${server.url}/api/auth/me`, { headers: { Authorization: `Bearer ${data.token}` } });
    expect(((await me.json()) as { data: Me }).data.email).toBe('ada@example.com');

    await server.stop();
    await expect(fetch(`${server.url}/api/health`)).rejects.toThrow();
  });

  it('knows the client address, and trusts X-Forwarded-For only behind a configured proxy', async () => {
    const direct = await start();
    const spoofed = await fetch(`${direct.url}/api/probe/ip`, { headers: { 'X-Forwarded-For': '203.0.113.9' } });
    expect(((await spoofed.json()) as { data: { ip: string } }).data.ip).toMatch(/127\.0\.0\.1$/);
    await direct.stop();

    const proxied = await start({ trustProxy: 1 });
    const forwarded = await fetch(`${proxied.url}/api/probe/ip`, { headers: { 'X-Forwarded-For': '198.51.100.7, 203.0.113.9' } });
    expect(((await forwarded.json()) as { data: { ip: string } }).data.ip).toBe('203.0.113.9');
  });

  it('ends open realtime streams when it stops, instead of hanging', async () => {
    const server = await start();
    const user = await server.ctx.auth.createUser({ email: 'ada@example.com', password: TEST_PASSWORD, name: 'Ada' });
    const { token } = server.ctx.auth.createSession(user.id);
    const stream = await fetch(`${server.url}/api/stream`, { headers: { Authorization: `Bearer ${token}` } });
    expect(stream.headers.get('content-type')).toContain('text/event-stream');
    const reader = stream.body!.getReader();
    const first = new TextDecoder().decode((await reader.read()).value);
    expect(first).toContain('retry: 5000');
    expect(server.ctx.realtime.isOnline(user.id)).toBe(true);

    const started = Date.now();
    await server.stop();
    expect(Date.now() - started).toBeLessThan(5000);
    // the stream was ended by the server
    let done = false;
    while (!done) done = (await reader.read()).done;
    expect(done).toBe(true);
  });

  it('frees the hub when a client disconnects', async () => {
    const server = await start();
    const user = await server.ctx.auth.createUser({ email: 'ada@example.com', password: TEST_PASSWORD, name: 'Ada' });
    const { token } = server.ctx.auth.createSession(user.id);
    const controller = new AbortController();
    const stream = await fetch(`${server.url}/api/stream`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal });
    await stream.body!.getReader().read();
    expect(server.ctx.realtime.connectionCount()).toBe(1);

    controller.abort();
    for (let i = 0; i < 100 && server.ctx.realtime.connectionCount() > 0; i++) await new Promise((resolve) => setTimeout(resolve, 20));
    expect(server.ctx.realtime.connectionCount()).toBe(0);
  });

  it('keeps idle connections open longer than a proxy in front does', async () => {
    // Node's default is 5 seconds; proxies reuse upstream connections for a minute or more.
    const server = await start();
    const http = server.server as unknown as { keepAliveTimeout: number; headersTimeout: number };
    expect(http.keepAliveTimeout).toBe(75_000);
    expect(http.headersTimeout).toBeGreaterThan(http.keepAliveTimeout);
    await server.stop();

    const tuned = await start({ keepAliveTimeoutMs: 120_000 });
    const tunedHttp = tuned.server as unknown as { keepAliveTimeout: number; headersTimeout: number };
    expect(tunedHttp.keepAliveTimeout).toBe(120_000);
    expect(tunedHttp.headersTimeout).toBe(121_000);
  });

  it('warns at start-up when an https address is served without TRUST_PROXY', async () => {
    const lines: string[] = [];
    const production = { env: 'production' as const, publicUrl: 'https://guild.example.com', adminEmail: 'owner@example.com', logLevel: 'warn' as const, logSink: (_level: string, line: string) => void lines.push(line) };

    const misconfigured = await start(production);
    expect(lines.filter((line) => line.includes('TRUST_PROXY'))).toHaveLength(1);
    expect(lines.join('\n')).toMatch(/share one sign-in and sign-up rate limit/);
    await misconfigured.stop();

    lines.length = 0;
    await start({ ...production, trustProxy: 1 });
    expect(lines.filter((line) => line.includes('TRUST_PROXY'))).toEqual([]);
  });

  it('reports a port that is already in use with a clear message', async () => {
    const first = await start();
    await expect(
      startServer({
        env: 'test',
        processEnv: {},
        port: first.port,
        host: '127.0.0.1',
        dataDir: first.ctx.config.dataDir,
        databasePath: ':memory:',
        contentDir: FIXTURE_CONTENT_DIR,
        appSecret: 'http-secret-http-secret-http-secret-http',
        logLevel: 'silent',
        modules: [],
      }),
    ).rejects.toThrow(/already in use/);
  });
});

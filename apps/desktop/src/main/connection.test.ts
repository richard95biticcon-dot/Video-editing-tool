import { describe, expect, it } from 'vitest';
import { checkServer, isPrivateHost, normalizeServerUrl } from './connection.ts';

const url = (input: string) => {
  const result = normalizeServerUrl(input);
  return result.ok ? result.url : `error: ${result.message}`;
};

describe('normalizeServerUrl', () => {
  it('assumes https and keeps only the origin', () => {
    expect(url('guild.example.com')).toBe('https://guild.example.com');
    expect(url('  https://guild.example.com/login?next=/home#top  ')).toBe('https://guild.example.com');
    expect(url('HTTPS://Guild.Example.com:8443/')).toBe('https://guild.example.com:8443');
  });

  it('accepts plain http only on this computer and private networks', () => {
    expect(url('localhost:8787')).toBe('http://localhost:8787');
    expect(url('192.168.1.20:8787')).toBe('http://192.168.1.20:8787');
    expect(url('http://10.0.0.5')).toBe('http://10.0.0.5');
    expect(url('http://guild.local:8787')).toBe('http://guild.local:8787');
    expect(url('https://localhost:8443')).toBe('https://localhost:8443');
    expect(url('http://guild.example.com')).toMatch(/^error: Use an https:\/\/ address/);
    expect(url('http://8.8.8.8')).toMatch(/^error: Use an https/);
  });

  it('refuses what is not a server address', () => {
    expect(url('')).toMatch(/^error: Enter the address/);
    expect(url('my community')).toMatch(/^error: An address cannot contain spaces/);
    expect(url('ftp://guild.example.com')).toMatch(/^error: The address must start with https/);
    expect(url('file:///etc/passwd')).toMatch(/^error/);
    expect(url('javascript://alert(1)')).toMatch(/^error/);
    expect(url('https://ada:secret@guild.example.com')).toMatch(/^error: Leave your user name and password out/);
    expect(url('https://')).toMatch(/^error/);
  });
});

describe('isPrivateHost', () => {
  it('knows loopback, private ranges and local names', () => {
    for (const host of ['localhost', 'dev.localhost', '127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.0.1', '169.254.1.1', '[::1]', 'nas.local', 'guild.lan', 'fd12:3456::1', 'fe80::1']) {
      expect(isPrivateHost(host), host).toBe(true);
    }
    for (const host of ['example.com', '8.8.8.8', '172.32.0.1', '192.169.0.1', 'localhost.example.com', '2001:db8::1']) {
      expect(isPrivateHost(host), host).toBe(false);
    }
  });
});

describe('checkServer', () => {
  const health = (data: unknown, status = 200) => async () => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

  it('recognises a community server', async () => {
    const requested: string[] = [];
    const result = await checkServer('https://guild.example.com', async (target) => {
      requested.push(target);
      return health({ ok: true, data: { status: 'ok', version: '1.2.0', lessons: 1920 } })();
    });
    expect(requested).toEqual(['https://guild.example.com/api/health']);
    expect(result).toEqual({ ok: true, url: 'https://guild.example.com', version: '1.2.0', lessons: 1920 });
  });

  it('explains what is wrong with any other answer', async () => {
    expect(await checkServer('https://x.test', health('<html>', 200))).toMatchObject({ ok: false, message: expect.stringContaining('not a community server') });
    expect(await checkServer('https://x.test', health({ ok: true, data: { status: 'ok' } }))).toMatchObject({ ok: false });
    expect(await checkServer('https://x.test', health({}, 404))).toMatchObject({ ok: false, message: expect.stringContaining('HTTP 404') });
    expect(
      await checkServer('https://x.test', async () => {
        throw new TypeError('fetch failed');
      }),
    ).toMatchObject({ ok: false, message: expect.stringContaining('Could not reach that address') });
  });

  it('gives up on a server that does not answer', async () => {
    const never = (_target: string, init: { signal: AbortSignal }) =>
      new Promise<Response>((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
    expect(await checkServer('https://x.test', never, 20)).toMatchObject({ ok: false, message: expect.stringContaining('did not answer in time') });
  });
});

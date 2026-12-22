import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { createSafeFetch, isPublicAddress, safeFetch } from './net';

const servers: Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
});

/** A site on this machine that the fetcher reaches under a made-up public name. */
async function site(handler: RequestListener) {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return (server.address() as AddressInfo).port;
}
const names = (table: Record<string, string>) => async (host: string) => (table[host] ? [{ address: table[host], family: table[host].includes(':') ? 6 : 4 }] : []);
const open = (table: Record<string, string>, ...allow: string[]) => createSafeFetch({ resolve: names(table), allow: () => allow });

describe('addresses', () => {
  it('knows public from private', () => {
    for (const ok of ['8.8.8.8', '1.1.1.1', '172.15.0.1', '172.32.0.1', '100.128.0.1', '223.255.255.255', '2606:4700::1111', '2a00:1450:4001::200e', '64:ff9b::8.8.8.8', '64:ff9b::808:808', '::ffff:8.8.8.8']) expect(isPublicAddress(ok), ok).toBe(true);
    for (const no of [
      '127.0.0.1', '127.9.9.9', '0.0.0.0', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '100.100.100.200', '198.18.0.1', '192.0.0.192', '224.0.0.1', '240.0.0.1', '255.255.255.255',
      '::', '::1', 'fe80::1', 'fe80::1%eth0', 'fc00::1', 'fd00:ec2::254', 'ff02::1', 'fec0::1', '2001:db8::1', '2001::1', '2002:7f00:1::1', '3fff::1', '100::1', '::7f00:1', '::127.0.0.1',
      '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:169.254.169.254', '64:ff9b::127.0.0.1', '64:ff9b::a9fe:a9fe', '64:ff9b:1::1', '', 'localhost', '1.2.3',
    ]) expect(isPublicAddress(no), no).toBe(false);
  });

  it('refuses this computer and its network in every spelling', async () => {
    const port = await site((_req, res) => res.end('secret'));
    for (const url of [
      `http://127.0.0.1:${port}/`, `http://localhost:${port}/`, `http://127.1:${port}/`, `http://2130706433:${port}/`, `http://0x7f000001:${port}/`, `http://0177.0.0.1:${port}/`, `http://0:${port}/`,
      `http://[::1]:${port}/`, `http://[::ffff:127.0.0.1]:${port}/`, 'http://169.254.169.254/latest/meta-data/', 'http://192.168.0.1/', 'http://[fd00:ec2::254]/',
    ]) await expect(safeFetch(url), url).rejects.toMatchObject({ code: 'invalid', status: 403 });
  });

  it('refuses names that point inside, even when only one of the answers does', async () => {
    const inside = createSafeFetch({ resolve: async () => [{ address: '10.0.0.5', family: 4 }] });
    await expect(inside('https://totally-public.example/')).rejects.toMatchObject({ code: 'invalid' });
    const mixed = createSafeFetch({ resolve: async () => [{ address: '8.8.8.8', family: 4 }, { address: '::1', family: 6 }] });
    await expect(mixed('https://mixed.example/')).rejects.toMatchObject({ code: 'invalid' });
  });

  it('refuses other schemes and embedded passwords', async () => {
    for (const url of ['file:///etc/passwd', 'ftp://example.com/a', 'data:text/plain,hi', 'gopher://example.com', 'not a url', '//example.com', 'https://user:pass@example.com/']) await expect(safeFetch(url), url).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('redirects', () => {
  it('checks every hop', async () => {
    const secret = await site((_req, res) => res.end('secret'));
    const port = await site((_req, res) => res.writeHead(302, { location: `http://127.0.0.1:${secret}/` }).end());
    await expect(open({ 'cdn.example': '127.0.0.1' }, 'cdn.example')(`http://cdn.example:${port}/a.mp4`)).rejects.toMatchObject({ code: 'invalid', status: 403 });
    const named = await site((_req, res) => res.writeHead(307, { location: `http://inner.example:${secret}/` }).end());
    await expect(open({ 'cdn.example': '127.0.0.1', 'inner.example': '127.0.0.1' }, 'cdn.example')(`http://cdn.example:${named}/`)).rejects.toMatchObject({ code: 'invalid' });
  });

  it('follows allowed ones, relative too, and keeps credentials on their own site', async () => {
    const seen: (string | undefined)[] = [];
    const other = await site((req, res) => {
      seen.push(req.headers.authorization);
      res.end('there');
    });
    const port = await site((req, res) => {
      seen.push(req.headers.authorization);
      if (req.url === '/start') res.writeHead(302, { location: '/next' }).end();
      else res.writeHead(302, { location: `http://b.example:${other}/end` }).end();
    });
    const got = await open({ 'a.example': '127.0.0.1', 'b.example': '127.0.0.1' }, 'a.example', 'b.example')(`http://a.example:${port}/start`, { headers: { authorization: 'Bearer k' } });
    expect(got.url).toBe(`http://b.example:${other}/end`);
    expect(Buffer.from(await got.bytes()).toString()).toBe('there');
    expect(seen).toEqual(['Bearer k', 'Bearer k', undefined]);
  });

  it('gives up on loops', async () => {
    const port = await site((_req, res) => res.writeHead(301, { location: '/again' }).end());
    await expect(open({ 'a.example': '127.0.0.1' }, 'a.example')(`http://a.example:${port}/`)).rejects.toMatchObject({ code: 'unreachable' });
  });
});

describe('limits', () => {
  it('connects to the address that was checked, whatever DNS says later', async () => {
    const port = await site((req, res) => res.end(req.headers.host));
    let calls = 0;
    const fetcher = createSafeFetch({ allow: () => ['a.example'], resolve: async () => [{ address: calls++ ? '10.0.0.1' : '127.0.0.1', family: 4 }] });
    expect(Buffer.from(await (await fetcher(`http://a.example:${port}/`)).bytes()).toString()).toBe(`a.example:${port}`);
    expect(calls).toBe(1);
  });

  it('stops at the size limit with and without a length header, also after unpacking', async () => {
    const zeros = Buffer.alloc(3_000_000);
    const port = await site((req, res) => {
      if (req.url === '/length') res.writeHead(200, { 'content-length': zeros.length }).end(zeros);
      else if (req.url === '/chunked') res.write(zeros), res.end();
      else res.writeHead(200, { 'content-encoding': 'gzip' }).end(gzipSync(zeros));
    });
    const fetcher = open({ 'a.example': '127.0.0.1' }, 'a.example');
    await expect(fetcher(`http://a.example:${port}/length`, { maxBytes: 1e6 })).rejects.toMatchObject({ code: 'too_large', status: 413 });
    for (const path of ['chunked', 'gzip']) await expect((await fetcher(`http://a.example:${port}/${path}`, { maxBytes: 1e6 })).bytes(), path).rejects.toMatchObject({ code: 'too_large' });
    expect((await (await fetcher(`http://a.example:${port}/gzip`)).bytes()).length).toBe(zeros.length);
  });

  it('stops at the time limit, also in the middle of a body nobody reads', async () => {
    const port = await site((req, res) => {
      if (req.url === '/silent') return;
      res.writeHead(200, req.url === '/zip' ? { 'content-encoding': 'gzip' } : {});
      res.write(req.url === '/zip' ? gzipSync('hello').subarray(0, 12) : 'hello');
    });
    const fetcher = open({ 'a.example': '127.0.0.1' }, 'a.example');
    await expect(fetcher(`http://a.example:${port}/silent`, { timeoutMs: 150 })).rejects.toMatchObject({ code: 'timeout' });
    await expect((await fetcher(`http://a.example:${port}/slow`, { timeoutMs: 150 })).bytes()).rejects.toMatchObject({ code: 'timeout' });
    await fetcher(`http://a.example:${port}/zip`, { timeoutMs: 100 });
    await fetcher(`http://a.example:${port}/slow`, { timeoutMs: 100 });
    await new Promise((done) => setTimeout(done, 250));
  });

  it('does not wait for a DNS server that never answers', async () => {
    const fetcher = createSafeFetch({ resolve: () => new Promise(() => {}) });
    await expect(fetcher('https://slow-dns.example/', { timeoutMs: 100 })).rejects.toMatchObject({ code: 'timeout' });
  });

  it('reports cut-off downloads, unknown names and cancelling', async () => {
    const port = await site((_req, res) => {
      res.writeHead(200, { 'content-length': 100 });
      res.write('partial');
      setTimeout(() => res.destroy(), 30);
    });
    const fetcher = open({ 'a.example': '127.0.0.1' }, 'a.example');
    await expect((await fetcher(`http://a.example:${port}/`)).bytes()).rejects.toMatchObject({ code: 'unreachable' });
    await expect(fetcher('http://nowhere.example/')).rejects.toMatchObject({ code: 'unreachable', message: 'nowhere.example does not exist.' });
    const stop = new AbortController();
    stop.abort();
    await expect(fetcher(`http://a.example:${port}/`, { signal: stop.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });
});

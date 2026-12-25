import type { Asset, ImportResult, OpenProject, PackFacts, ServerEvent } from '@cutroom/core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request, type IncomingHttpHeaders } from 'node:http';
import { connect } from 'node:net';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { readConfig } from './config';
import { checkSender, DEV_PORT, ownOrigins } from './guard';
import { parseRange } from './serve';
import { startServer, type RunningServer } from './server';
import { createServices } from './services';
import { beep, make, numbered, tempDir, testConfig, until } from './testing';

const dir = tempDir('server');
// The AI half looks for keys and sign-ins. Tests must not find those of this computer.
for (const name of Object.keys(process.env)) if (/^ANTHROPIC_|_API_KEY$|_TOKEN$/.test(name)) delete process.env[name];
process.env.ANTHROPIC_CONFIG_DIR = join(dir, 'no-sign-in');

let server: RunningServer;
let own: string;
let project: OpenProject['project'];
let film: string;
let asset: Asset;

interface Answer {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
  json<T = { error: { code: string; message: string; hint?: string } }>(): T;
}

/** Plain HTTP without a browser's or fetch's own ideas about headers and paths. Behaves like the page itself unless told otherwise. */
function send(path: string, { method = 'GET', headers = {}, body }: { method?: string; headers?: Record<string, string | undefined>; body?: Buffer | string } = {}): Promise<Answer> {
  const usual: Record<string, string | undefined> = { host: `localhost:${server.port}`, ...(method === 'GET' || method === 'HEAD' ? {} : { origin: own, 'x-cutroom': '1' }), ...headers };
  return new Promise((done, failed) => {
    const sent = request({ host: '127.0.0.1', port: server.port, path, method, headers: Object.fromEntries(Object.entries(usual).filter(([, value]) => value !== undefined)) as Record<string, string> }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk) => chunks.push(chunk)).on('end', () => {
        const all = Buffer.concat(chunks);
        done({ status: response.statusCode!, headers: response.headers, body: all, json: () => JSON.parse(all.toString()) });
      });
    });
    sent.on('error', failed).end(body);
  });
}
const post = (path: string, body: unknown, headers: Record<string, string | undefined> = {}) => send(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } });

beforeAll(async () => {
  const webDir = join(dir, 'web');
  mkdirSync(join(webDir, 'assets'), { recursive: true });
  writeFileSync(join(webDir, 'index.html'), '<!doctype html><title>Cutroom</title>');
  writeFileSync(join(webDir, 'assets', 'app-1a2b.js'), 'export {};');
  writeFileSync(join(dir, 'private.txt'), 'secret');
  server = await startServer({ ...testConfig(join(dir, 'data')), webDir });
  own = `http://localhost:${server.port}`;
  film = make(join(dir, 'film.mp4'), ...numbered(30), ...beep(0, 1), '-c:v', 'libx264', '-c:a', 'aac');
  ({ project } = (await post('/api/projects', { name: 'Test', kind: 'edit' })).json<OpenProject>());
  const uploaded = await send(`/api/projects/${project.id}/assets?name=${encodeURIComponent('Fil – 映画.mp4')}&path=${encodeURIComponent('Shoot/Tag 1')}&role=broll`, { method: 'POST', body: readFileSync(film), headers: { 'content-type': 'application/octet-stream' } });
  expect(uploaded.status).toBe(200);
  const result = uploaded.json<ImportResult>();
  asset = result.assets[0]!;
  expect(result).toMatchObject({ assets: [{ name: 'Fil – 映画.mp4', role: 'broll' }], bins: [{ name: 'Shoot' }, { name: 'Tag 1' }], skipped: [] });
  await until(async () => (await server.services.media.asset(project.id, asset.id)).status === 'ready', 'the import');
}, 30_000);
afterAll(() => server.close());

describe('files', () => {
  const url = () => `/media/${project.id}/${asset.id}/original.mp4`;
  const get = (range: string, headers: Record<string, string> = {}) => send(url(), { headers: { range, ...headers } });

  it('are sent whole, with their type and nothing a browser could misread', async () => {
    const whole = await send(url());
    expect(whole).toMatchObject({ status: 200, headers: { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', 'content-security-policy': expect.stringContaining('sandbox'), 'cache-control': 'no-store' } });
    expect(whole.body.equals(readFileSync(film))).toBe(true);
    const head = await send(url(), { method: 'HEAD' });
    expect([head.status, head.headers['content-length'], head.body.length]).toEqual([200, String(whole.body.length), 0]);
  });

  it('are sent in parts, which is how players jump', async () => {
    const bytes = readFileSync(film);
    const size = bytes.length;
    const cases: [string, number, number][] = [['bytes=0-99', 0, 99], ['bytes=500-', 500, size - 1], ['bytes=-250', size - 250, size - 1], [`bytes=100-${size * 2}`, 100, size - 1], [`bytes=-${size * 2}`, 0, size - 1]];
    for (const [range, from, to] of cases) {
      const part = await get(range);
      expect(part, range).toMatchObject({ status: 206, headers: { 'content-range': `bytes ${from}-${to}/${size}`, 'content-length': String(to - from + 1) } });
      expect(part.body.equals(bytes.subarray(from, to + 1)), range).toBe(true);
    }
    expect(await get(`bytes=${size}-`)).toMatchObject({ status: 416, headers: { 'content-range': `bytes */${size}` } });
    // Forms that are not supported get the whole file, as the standard allows.
    for (const range of ['bytes=0-1,5-6', 'bytes=9-5', 'lines=1-2', 'bytes=-']) expect((await get(range)).status, range).toBe(200);
  });

  it('are not sent again when the browser has them', async () => {
    const { etag } = (await send(url())).headers;
    expect(etag).toMatch(/^".+"$/);
    expect(await send(url(), { headers: { 'if-none-match': etag! } })).toMatchObject({ status: 304, headers: { etag } });
    expect((await get('bytes=0-9', { 'if-range': etag! })).status).toBe(206);
    // The file has changed since the first part was loaded: parts of two versions must not be mixed.
    expect((await get('bytes=0-9', { 'if-range': '"old"' })).status).toBe(200);
  });

  it('can be asked for by what they are, too', async () => {
    const poster = await send(`/media/${project.id}/${asset.id}/poster`);
    expect(poster).toMatchObject({ status: 200, headers: { 'content-type': 'image/jpeg' } });
    expect((await send(`/media/${project.id}/${asset.id}/peaks.bin`)).body.toString('latin1', 0, 3)).toBe('PK1');
  });

  it('survive a player that hangs up in the middle', async () => {
    for (let i = 0; i < 20; i++) await new Promise<void>((done) => {
      const socket = connect(server.port, '127.0.0.1', () => socket.write(`GET ${url()} HTTP/1.1\r\nHost: localhost:${server.port}\r\n\r\n`));
      socket.once('data', () => socket.destroy()).once('close', () => done());
    });
    expect((await get('bytes=0-9')).status).toBe(206);
  });
});

describe('ranges', () => {
  it.each<[string | undefined, number, ReturnType<typeof parseRange>]>([
    [undefined, 10, null], ['bytes=0-0', 10, [0, 0]], ['bytes=9-9', 10, [9, 9]], ['bytes=10-', 10, 'none'], ['bytes=-0', 10, 'none'], ['bytes=0-', 0, 'none'], ['bytes= 2 - 3', 10, [2, 3]], ['bytes=a-b', 10, null],
  ])('%s of %i bytes', (header, size, expected) => expect(parseRange(header, size)).toEqual(expected));
});

describe('nobody else gets in', () => {
  const refused = { status: 403, headers: { 'content-type': expect.stringContaining('application/json') } };

  it('under another name, which is how a web page reaches programs on this computer', async () => {
    for (const host of ['evil.example', `evil.example:${server.port}`, `localhost:${server.port + 1}`, 'localhost', `192.168.1.5:${server.port}`]) {
      expect(await send('/api/projects', { headers: { host } }), host).toMatchObject(refused);
      expect(await send('/', { headers: { host } }), host).toMatchObject(refused);
    }
    // Without any name at all, which only a program can do.
    for (const start of ['GET / HTTP/1.0\r\n', 'GET / HTTP/1.1\r\n', 'GET / HTTP/1.1\r\nHost:\r\n']) {
      const answer = await new Promise<string>((done) => {
        const socket = connect(server.port, '127.0.0.1', () => socket.write(`${start}\r\n`));
        socket.once('data', (data) => {
          socket.destroy();
          done(String(data));
        });
      });
      expect(answer, start).toMatch(/^HTTP\/1\.1 40[03]/);
    }
    for (const host of [`localhost:${server.port}`, `127.0.0.1:${server.port}`, `[::1]:${server.port}`]) expect((await send('/api/projects', { headers: { host } })).status, host).toBe(200);
  });

  it('from another page', async () => {
    const body = { name: 'Stolen', kind: 'edit' };
    const before = (await send('/api/projects')).json<unknown[]>().length;
    for (const headers of [{ origin: 'https://evil.example' }, { origin: 'null' }, { origin: undefined }, { origin: `https://localhost:${server.port}` }, { origin: `http://localhost:${server.port + 1}` }, { 'x-cutroom': undefined }]) {
      expect(await post('/api/projects', body, headers), JSON.stringify(headers)).toMatchObject(refused);
    }
    expect((await send('/api/projects')).json<unknown[]>()).toHaveLength(before);
    expect(await send(`/api/projects/${project.id}`, { headers: { origin: 'https://evil.example' } })).toMatchObject(refused);
    for (const path of ['/%61pi/projects', '/ap%69/projects?x=1', `/medi%61/${project.id}/${asset.id}/original.mp4`, '/%zz']) expect(await send(path, { headers: { 'sec-fetch-site': 'cross-site' } }), path).toMatchObject(refused);
    for (const path of ['/api/projects', `/media/${project.id}/${asset.id}/original.mp4`]) {
      expect(await send(path, { headers: { 'sec-fetch-site': 'cross-site' } }), path).toMatchObject(refused);
      expect(await send(path, { headers: { 'sec-fetch-site': 'same-site' } }), path).toMatchObject(refused);
      expect((await send(path, { headers: { 'sec-fetch-site': 'same-origin' } })).status, path).toBe(200);
    }
    // A link to the app in a mail or a chat has to work.
    expect((await send(`/p/${project.id}/edit`, { headers: { 'sec-fetch-site': 'cross-site' } })).status).toBe(200);
  });

  it('from the port of the development page, unless that is running', async () => {
    const [host, origin] = [`127.0.0.1:${server.port}`, `http://localhost:${DEV_PORT}`];
    for (const headers of [{ host, origin }, { host: `localhost:${DEV_PORT}`, origin }]) expect(await post('/api/projects', { name: 'Stolen', kind: 'edit' }, headers)).toMatchObject(refused);
    const from = { method: 'POST', url: '/api/projects', headers: { host, origin, 'x-cutroom': '1' } };
    expect(() => checkSender(from, ownOrigins({}, server.port))).toThrow('Only the Cutroom page itself may do this.');
    expect(() => checkSender(from, ownOrigins({ dev: true }, server.port))).not.toThrow();
    expect(readConfig({}, ['node', 'index.ts']).dev).toBe(false);
    expect(readConfig({}, ['node', 'index.ts', '--dev']).dev).toBe(true);
  });

  it('through the sockets', async () => {
    const attempt = (path: string, headers: Record<string, string>) => new Promise<number>((done) => {
      const socket = new WebSocket(`ws://127.0.0.1:${server.port}${path}`, { headers });
      socket.on('open', () => done(101)).on('unexpected-response', (_, response) => done(response.statusCode!)).on('error', () => {});
      setTimeout(() => socket.terminate(), 500);
    });
    expect(await attempt('/api/events', { origin: own })).toBe(101);
    expect(await attempt('/api/events', { origin: 'https://evil.example' })).toBe(403);
    expect(await attempt('/api/events', { origin: `http://localhost:${DEV_PORT}` })).toBe(403);
    expect(await attempt('/api/events', {})).toBe(403);
    expect(await attempt('/api/events', { origin: own, host: 'evil.example' })).toBe(403);
    expect(await attempt('/api/exports/job_abc/frames', { origin: 'https://evil.example' })).toBe(403);
    expect(await attempt('/api/other', { origin: own })).toBe(404);
  });

  it('and no path leads out of the folders', async () => {
    const up = '..%2f'.repeat(6);
    const paths = [
      '/../private.txt', '/%2e%2e/private.txt', '/..%2fprivate.txt', `/assets/${up}private.txt`, '/assets/..%5c..%5cprivate.txt', '/%2fetc%2fpasswd.txt', '/%zz', '/%00.txt',
      `/media/${project.id}/${asset.id}/asset.json`, `/media/${project.id}/${asset.id}/..%2f..%2fproject.json`, `/media/${project.id}/${asset.id}/${up}private.txt`,
      `/media/${project.id}/..%2f..%2f${project.id}/original.mp4`, `/media/..%2f..%2f/${asset.id}/original.mp4`, '/media/x/y/z', '/media/__proto__/constructor/toString', `/media/${project.id}/__proto__/original`,
      `/api/projects/..%2f..%2fprivate`, '/api/projects/__proto__', `/api/exports/..%2f..%2fx/file`,
    ];
    for (const path of paths) {
      const answer = await send(path);
      expect([400, 403, 404], `${path} gave ${answer.status}`).toContain(answer.status);
      expect(answer.body.toString(), path).not.toMatch(/secret|"rev"|"facts"/);
    }
  });
});

describe('the web app', () => {
  it('is served with rules for what it may load', async () => {
    const page = await send('/');
    expect(page).toMatchObject({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY', 'cache-control': 'no-cache', 'permissions-policy': 'camera=(self), microphone=(self), display-capture=(self)' } });
    const policy = page.headers['content-security-policy'] as string;
    for (const part of ["script-src 'self' blob: 'wasm-unsafe-eval'", "worker-src 'self' blob:", 'https://huggingface.co', 'https://storage.googleapis.com', 'https://cdn-lfs.huggingface.co', `ws://localhost:${server.port}`, "frame-ancestors 'none'"]) expect(policy).toContain(part);
    expect(policy).not.toMatch(/unsafe-eval'(?<!wasm-unsafe-eval')|script-src[^;]*unsafe-inline/);
    expect(await send('/assets/app-1a2b.js')).toMatchObject({ status: 200, headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': expect.stringContaining('immutable') } });
  });

  it('answers for its own addresses, and says clearly what does not exist', async () => {
    for (const path of ['/p/prj_x/edit', '/settings', '/anything/else']) expect((await send(path)).body.toString(), path).toContain('<title>Cutroom</title>');
    expect(await send('/assets/old-9f9f.js')).toMatchObject({ status: 404 });
    for (const [method, path] of [['GET', '/api/nothing'], ['POST', '/api/nothing'], ['GET', '/api'], ['GET', '/media'], ['DELETE', '/api/projects']] as const) {
      const answer = await send(path, { method });
      expect(answer.status, `${method} ${path}`).toBe(404);
      expect(answer.json().error, `${method} ${path}`).toMatchObject({ code: 'not_found', message: `${method} ${path} does not exist.` });
    }
  });
});

describe('requests', () => {
  it('that make no sense are explained', async () => {
    expect((await send('/api/projects', { method: 'POST', body: '{"name":', headers: { 'content-type': 'application/json' } })).json().error).toMatchObject({ code: 'invalid', message: 'The request is not valid JSON.' });
    expect(await post('/api/projects', { name: 'x', kind: 'film' })).toMatchObject({ status: 422 });
    expect((await post('/api/projects', { kind: 'edit' })).json().error.message).toMatch(/^The request is not valid: name: /);
    expect((await send(`/api/projects/${project.id}/assets?name=a.mp4&role=villain`, { method: 'POST', body: 'x' })).status).toBe(422);
  });

  it('with a large body are heard to the end before they are refused', async () => {
    // Otherwise the browser would only see a broken connection.
    const answer = await send('/api/projects/prj_nothere0001/assets?name=a.mp4', { method: 'POST', body: Buffer.alloc(80 << 20), headers: { 'content-type': 'application/octet-stream' } });
    expect(answer.status).toBe(404);
    expect(answer.json().error.message).toBe('That project does not exist.');
    const junk = await send(`/api/projects/${project.id}/assets?name=.DS_Store`, { method: 'POST', body: Buffer.alloc(80 << 20) });
    expect(junk.json<ImportResult>().skipped).toHaveLength(1);
  });

  it('for transcripts and faces reach the media and every open window', async () => {
    const heard: ServerEvent[] = [];
    const socket = new WebSocket(`ws://localhost:${server.port}/api/events`, { origin: own });
    socket.on('message', (data) => heard.push(JSON.parse(String(data)) as ServerEvent));
    await until(() => heard[0], 'the greeting');
    expect(heard[0]).toEqual({ type: 'hello', version: 'test' });
    const one = `/api/projects/${project.id}/assets/${asset.id}`;
    expect(await send(`${one}/transcript`)).toMatchObject({ status: 404 });
    const transcript = { assetId: asset.id, language: 'en', provider: 'browser', words: [{ text: 'Hi', start: 0.1, end: 0.4 }] };
    expect((await send(`${one}/transcript`, { method: 'PUT', body: JSON.stringify(transcript), headers: { 'content-type': 'application/json' } })).json<{ asset: Asset }>().asset.hasTranscript).toBe(true);
    expect((await send(`${one}/transcript`)).json()).toEqual(transcript);
    const faces = { interval: 0.5, samples: [[{ x: 0.5, y: 0.4, w: 0.2, h: 0.3 }], []] };
    expect((await send(`${one}/faces`, { method: 'PUT', body: JSON.stringify(faces), headers: { 'content-type': 'application/json' } })).json<{ asset: Asset }>().asset.faces).toEqual(faces);
    await until(() => heard.some((e) => e.type === 'transcript' && e.assetId === asset.id) && heard.some((e) => e.type === 'asset' && e.asset.faces), 'the news');
    socket.close();
  });

  it('cover the whole life of a project', async () => {
    const { project: made } = (await post('/api/projects', { name: 'Short', kind: 'ad' })).json<OpenProject>();
    const save = (rev: number, name: string) => send(`/api/projects/${made.id}`, { method: 'PUT', body: JSON.stringify({ rev, project: { ...made, name } }), headers: { 'content-type': 'application/json' } });
    expect((await save(1, 'Renamed')).json()).toEqual({ rev: 2 });
    expect(await save(1, 'Too late')).toMatchObject({ status: 409 });
    const [backup] = (await send(`/api/projects/${made.id}/backups`)).json<{ id: string }[]>();
    expect((await post(`/api/projects/${made.id}/restore`, { backup: backup!.id })).json()).toMatchObject({ rev: 3, project: { name: 'Short' } });
    const { project: copy } = (await post(`/api/projects/${made.id}/duplicate`, {})).json<OpenProject>();
    expect(copy.name).toBe('Short copy');
    expect((await send(`/api/projects/${made.id}`, { method: 'DELETE' })).json()).toEqual({ ok: true });
    const names = (await send('/api/projects')).json<{ id: string }[]>().map((p) => p.id);
    expect([names.includes(made.id), names.includes(copy.id)]).toEqual([false, true]);
  });

  it('save a project as one file and open it again', async () => {
    const facts = (await send(`/api/projects/${project.id}/pack`)).json<PackFacts>();
    expect(facts).toMatchObject({ name: 'Test.cutroom', files: 1, lost: [], unfinished: [] });
    const file = await send(`/api/projects/${project.id}/pack/file`);
    expect(file.headers).toMatchObject({ 'content-length': String(facts.sizeBytes), 'content-disposition': expect.stringContaining('filename="Test.cutroom"') });
    expect(file.body.length).toBe(facts.sizeBytes);
    const open = (body: Buffer, headers = {}) => send('/api/projects/open', { method: 'POST', body, headers });
    const opened = (await open(file.body)).json<OpenProject>().project;
    expect(opened).toMatchObject({ name: 'Test 2', assets: { [asset.id]: { status: 'ready', name: asset.name } } });
    expect((await send(opened.assets[asset.id]!.files.original!)).body).toEqual(readFileSync(film));
    expect(await open(readFileSync(film))).toMatchObject({ status: 415 });
    expect(await open(file.body, { origin: 'http://evil.test' })).toMatchObject({ status: 403 });
  });
});

describe('without ffmpeg', () => {
  it('everything starts, and an import says how to get it', async () => {
    const services = await createServices({ ...testConfig(join(dir, 'bare')), ffmpeg: '', ffprobe: '' });
    await services.open();
    const { project: made } = await services.projects.create({ name: 'Bare', kind: 'edit' });
    await expect(services.intake.upload(made.id, Readable.from([readFileSync(film)]), { name: 'film.mp4' })).rejects.toMatchObject({ code: 'no_ffmpeg', message: expect.stringMatching(/ffmpeg is not installed/), hint: expect.stringMatching(/npm install|brew|winget|package manager/) });
    await services.close();
  });
});

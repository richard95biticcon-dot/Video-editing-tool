/** Small films of sections that take longer to draw than to play. */
import type { ExportAck, OpenProject } from '@cutroom/core';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { Films } from './films';
import { Paths } from './paths';
import { startServer, type RunningServer } from './server';
import { inspect, levels, tempDir, testConfig, testFfmpeg, times, until } from './testing';

const dir = tempDir('films');
for (const name of Object.keys(process.env)) if (/^ANTHROPIC_|_API_KEY$|_TOKEN$/.test(name)) delete process.env[name];
process.env.ANTHROPIC_CONFIG_DIR = join(dir, 'no-sign-in');

const [W, H, FRAMES] = [96, 64, 30];
const keyOf = (letter: string) => letter.repeat(28);
const level = (n: number) => 30 + ((n * 37) % 180);
/** The same on a screen, where 16 is black and 235 is white. */
const shown = (n: number) => ((level(n) - 16) * 255) / 219;
const frame = (n: number): Buffer => Buffer.concat([Buffer.alloc(W * H, level(n)), Buffer.alloc((W * H) / 2, 128)]);

let server: RunningServer;
let own: string;
let projectId: string;
beforeAll(async () => {
  server = await startServer(testConfig(join(dir, 'data')));
  own = `http://localhost:${server.port}`;
  projectId = (await (await post('/projects', { name: 'Test', kind: 'edit' })).json() as OpenProject).project.id;
});
afterAll(() => server.close());

const post = (path: string, body: unknown) => fetch(`${own}/api${path}`, { method: 'POST', headers: { origin: own, 'x-cutroom': '1', 'content-type': 'application/json' }, body: JSON.stringify(body) });
const ready = async (...keys: string[]) => (await (await post(`/projects/${projectId}/films`, { keys })).json() as { ready: string[] }).ready;
const folder = () => server.services.paths.project(projectId, 'films');
const files = () => (existsSync(folder()) ? readdirSync(folder()) : []);

/** Sends frames, each after the last was answered, and hangs up after the last answer. Resolves with everything the server has said. */
async function draw(key: string, count = FRAMES, { gone = false, bytes = frame, project = projectId, query = `width=${W}&height=${H}&frames=${FRAMES}&num=30000&den=1001` } = {}): Promise<ExportAck[]> {
  const socket = new WebSocket(`${own.replace('http', 'ws')}/api/projects/${project}/films/${key}?${query}`, { origin: own });
  const said: ExportAck[] = [];
  let sent = 0;
  socket.on('message', (data) => {
    said.push(JSON.parse(String(data)) as ExportAck);
    if (sent < count) socket.send(bytes(sent++));
    else if (gone) socket.terminate();
    else socket.close();
  });
  await new Promise((closed) => socket.on('close', closed).on('error', closed));
  return said;
}

describe('films of heavy sections', () => {
  it('have every frame at its time, and are there with the last answer', async () => {
    const said = await draw(keyOf('a'));
    expect(said.map((ack) => ack.received)).toEqual(Array.from({ length: FRAMES + 1 }, (_, i) => i));
    expect(files()).toEqual([`${keyOf('a')}.mp4`]);
    const response = await fetch(`${own}/api/projects/${projectId}/films/${keyOf('a')}`, { headers: { range: 'bytes=0-' } });
    expect([response.status, response.headers.get('content-type'), response.headers.get('cache-control')]).toEqual([206, 'video/mp4', 'no-store']);
    const path = join(dir, 'a.mp4');
    writeFileSync(path, new Uint8Array(await response.arrayBuffer()));
    levels(path).forEach((seen, n) => expect(Math.abs(seen - shown(n)), `frame ${n}`).toBeLessThan(3));
    expect((await times(path)).map((t) => Math.round((t * 30000) / 1001))).toEqual(Array.from({ length: FRAMES }, (_, i) => i));
    // A player finds its way in it without reading all of it, and shows the colours of an export.
    const bytes = readFileSync(path);
    expect(bytes.indexOf('moov')).toBeLessThan(bytes.indexOf('mdat'));
    const { streams: [video], packets } = await inspect<{ streams: Record<string, unknown>[]; packets: { flags: string }[] }>(['-show_streams', '-show_packets', path]);
    expect(video).toMatchObject({ codec_name: 'h264', pix_fmt: 'yuv420p', color_space: 'bt709', color_range: 'tv', width: W, height: H, has_b_frames: 0 });
    // Playing can begin in the middle of it without going far back.
    const keys = [...packets.flatMap(({ flags }, i) => (flags.startsWith('K') ? [i] : [])), FRAMES];
    expect(Math.max(...keys.slice(1).map((key, i) => key - keys[i]!))).toBeLessThanOrEqual(15);
  });

  it('are known by their keys', async () => {
    await draw(keyOf('b'));
    expect(await ready(keyOf('z'), keyOf('b'), '../project', keyOf('a'))).toEqual([keyOf('b'), keyOf('a')]);
    expect((await fetch(`${own}/api/projects/${projectId}/films/${keyOf('z')}`)).status).toBe(404);
    expect((await fetch(`${own}/api/projects/${projectId}/films/..%2Fproject`)).status).toBe(404);
  });

  it('leave nothing behind when the window goes away or sends something else', async () => {
    const before = files();
    await draw(keyOf('c'), 12, { gone: true });
    await until(() => files().length === before.length, 'the rest to be removed');
    expect((await draw(keyOf('c'), FRAMES, { bytes: () => Buffer.alloc(10) })).at(-1)!.error?.message).toMatch(/^Frame 1 has 10 bytes instead of 9216/);
    expect((await draw(keyOf('c'), FRAMES, { query: 'width=97&height=64&frames=30&num=30&den=1' })).at(-1)!.error?.code).toBe('invalid');
    expect((await draw('c')).at(-1)!.error?.code).toBe('not_found');
    expect((await draw(keyOf('c'), FRAMES, { project: 'prj_nothere000' })).at(-1)!.error?.code).toBe('not_found');
    expect(files()).toEqual(before);
    expect(existsSync(server.services.paths.project('prj_nothere000'))).toBe(false);
  });

  it('get limited room, and what nobody has used for longest goes first', async () => {
    const paths = new Paths(join(dir, 'full'));
    const [one, two] = ['prj_one0000000', 'prj_two0000000'];
    const put = (id: string, name: string, hoursAgo: number, size = 1000) => {
      const path = paths.project(id, 'films', name);
      mkdirSync(paths.project(id, 'films'), { recursive: true });
      writeFileSync(path, Buffer.alloc(size));
      utimesSync(path, Date.now() / 1000 - hoursAgo * 3600, Date.now() / 1000 - hoursAgo * 3600);
      return path;
    };
    const [oldest, old, used, fresh] = [put(one, `${keyOf('a')}.mp4`, 9), put(two, `${keyOf('b')}.mp4`, 8), put(one, `${keyOf('c')}.mp4`, 10), put(two, `${keyOf('d')}.mp4`, 1)];
    const [crashed, writing] = [put(one, `${keyOf('e')}.mp4.77-1.tmp`, 5), put(one, `${keyOf('f')}.mp4.78-1.tmp`, 0.1)];
    const films = new Films(paths, testFfmpeg, 2500);
    expect(await films.use(one, [keyOf('c')])).toEqual([keyOf('c')]);
    expect(Date.now() - statSync(used).mtimeMs).toBeLessThan(60_000);
    await films.tidy();
    expect([oldest, old, used, fresh, crashed, writing].map(existsSync)).toEqual([false, false, true, true, false, true]);
  });
});

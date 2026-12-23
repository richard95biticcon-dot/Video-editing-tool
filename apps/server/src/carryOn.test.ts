/** Exports that are broken off and carried on with, compared with those that were made in one go. */
import type { ExportAck, ExportLeft, ExportRequest, Job, OpenProject } from '@cutroom/core';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { startServer, type RunningServer } from './server';
import { Stretches, type Film } from './stretches';
import { inspect, levels, tempDir, testConfig, testFfmpeg, times, trusted, until } from './testing';

const dir = tempDir('carry-on');
for (const name of Object.keys(process.env)) if (/^ANTHROPIC_|_API_KEY$|_TOKEN$/.test(name)) delete process.env[name];
process.env.ANTHROPIC_CONFIG_DIR = join(dir, 'no-sign-in');

const [W, H] = [96, 64];
/** At five frames per second a stretch has 30 of them. */
const [FPS, STEP] = [5, 30];
/** What the server keeps for the window, without looking into it. */
const ORDER = { project: { name: 'As it was' }, version: 'a' };

let server: RunningServer;
let own: string;
let project: OpenProject['project'];

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const raw = body instanceof Uint8Array;
  const response = await fetch(`${own}/api${path}`, { method, headers: { origin: own, 'x-cutroom': '1', ...(raw ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: raw ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body) }) });
  const answer = await response.json();
  if (!response.ok) throw answer;
  return answer as T;
}
type Wish = { [K in keyof ExportRequest]?: ExportRequest[K] | undefined };
const start = async (fields: Wish = {}): Promise<Job> => (await call<{ job: Job }>('POST', `/projects/${project.id}/exports`, { sequenceId: project.activeSequenceId, name: 'Ad', format: 'mp4', codec: 'h264', quality: 'high', width: W, height: H, fps: [FPS, 1], frames: 100, hasAudio: false, transport: 'nv12', order: ORDER, ...fields })).job;
const left = (id: string, hand?: string) => call<ExportLeft>('POST', `/exports/${id}/carry-on`, { hand });
const stateOf = async (id: string) => (await call<OpenProject>('GET', `/projects/${project.id}`)).jobs.find((j) => j.id === id)!;
const done = (id: string): Promise<Job> => until(async () => {
  const job = await stateOf(id);
  return job.status === 'done' ? job : null;
}, 'the file to be made');
const at = (...rest: string[]) => server.services.paths.project(project.id, ...rest);
const inFolder = (...rest: string[]) => (existsSync(at(...rest)) ? readdirSync(at(...rest)) : []);
/** The names of what is written for good. */
const stretches = () => inFolder('exporting').flatMap((folder) => inFolder('exporting', folder)).filter((name) => name.startsWith('stretch-') && !name.endsWith('.tmp'));

const level = (n: number) => 30 + ((n * 37) % 180);
function frame(transport: ExportRequest['transport'], n: number): Buffer {
  if (transport === 'nv12') return Buffer.concat([Buffer.alloc(W * H, level(n)), Buffer.alloc((W * H) / 2, 128)]);
  const bytes = Buffer.alloc(W * H * 4, level(n));
  // Only the left half is solid.
  for (let i = 0; i < W * H; i++) bytes[i * 4 + 3] = i % W < W / 2 ? 255 : 0;
  return bytes;
}

interface Line {
  socket: WebSocket;
  /** What the server says to the call itself. */
  greeting: ExportAck;
  /** The last thing the server says before it hangs up. */
  farewell: Promise<ExportAck>;
  /** Sends frames and resolves when all of them are answered. */
  send(from: number, to: number, transport?: ExportRequest['transport']): Promise<void>;
}
async function connect(id: string, from?: number, hand = ''): Promise<Line> {
  const socket = new WebSocket(`${own.replace('http', 'ws')}/api/exports/${id}/frames${from === undefined ? '' : `?from=${from}&hand=${hand}`}`, { origin: own });
  let last: ExportAck = { received: 0 };
  const farewell = new Promise<ExportAck>((end) => void socket.on('message', (data) => (last = JSON.parse(String(data)) as ExportAck)).on('close', () => end(last)));
  await new Promise<void>((answered, failed) => socket.once('message', () => answered()).once('error', failed));
  return {
    socket, farewell, greeting: last,
    async send(first, to, transport = 'nv12') {
      for (let n = first; n < to; n++) {
        socket.send(frame(transport, n));
        if (n % 3 === 0) await until(() => last.received >= n - 2 || last.error, 'an answer');
      }
      await until(() => last.received >= to || last.error, 'the last answer');
      if (last.error) throw last.error;
    },
  };
}
/** Draws a part of an export and is then gone, as a window that crashes. */
async function drawAndCrash(id: string, to: number, transport?: ExportRequest['transport']): Promise<number> {
  const { kept } = await left(id);
  const line = await connect(id, kept);
  await line.send(kept, to, transport);
  line.socket.terminate();
  await until(async () => (await stateOf(id)).idle, 'the server to notice');
  return kept;
}
/** Does all that is left to do. */
async function drawRest(id: string, transport?: ExportRequest['transport'], sound?: Uint8Array): Promise<Job> {
  const { kept, request, ...there } = await left(id);
  const line = await connect(id, kept);
  if (request.hasAudio && !there.sound) await call('PUT', `/exports/${id}/audio`, sound);
  await line.send(kept, request.frames, transport);
  return done(id);
}
const sha = (path: string, ...map: string[]) => execFileSync(trusted.ffmpeg, ['-v', 'error', '-i', path, ...map, '-f', 'framemd5', 'pipe:1']).toString();
const fileOf = (job: Job) => at('exports', job.fileName!);
const noise = () => execFileSync(trusted.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'anoisesrc=d=20:c=pink:r=48000:a=0.4:seed=7', '-ac', '2', '-c:a', 'pcm_s24le', '-f', 'wav', 'pipe:1'], { maxBuffer: 1 << 26 });

const open = async () => {
  server = await startServer(testConfig(join(dir, 'data')));
  own = `http://localhost:${server.port}`;
};
beforeAll(open);
beforeEach(async () => {
  ({ project } = await call<OpenProject>('POST', '/projects', { name: 'Test', kind: 'ad' }));
});
afterAll(() => server.close());

describe('an export whose window is gone', () => {
  it.each<[what: string, request: Wish, exact: boolean]>([
    ['H.264', {}, false],
    ['H.264 at 29.97', { fps: [30_000, 1001], frames: 400 }, false],
    ['H.265', { codec: 'h265', quality: 'draft' }, false],
    ['ProRes 422', { format: 'mov', codec: 'prores' }, true],
    ['ProRes 4444', { format: 'mov', codec: 'prores', transport: 'rgba' }, true],
    ['WebM', { format: 'webm', codec: 'vp9', quality: 'draft' }, false],
    ['GIF', { format: 'gif', codec: undefined }, true],
  ])('is the same file afterwards as one that was made in one go: %s', async (_, request, exact) => {
    const { transport = 'nv12', format, frames = 100, fps = [FPS, 1] } = request;
    const hasAudio = format !== 'gif';
    const sound = noise();
    const whole = await drawRest((await start({ ...request, hasAudio, name: 'Whole' })).id, transport, sound);
    const { id } = await start({ ...request, hasAudio, name: 'Broken off' });
    const step = Math.round((fps[0] / fps[1]) * 2) * 3;
    expect(await drawAndCrash(id, step + 7, transport)).toBe(0);
    // Once with the sound already there, once in the middle of the third stretch.
    await call('PUT', `/exports/${id}/audio`, sound).catch((error) => expect(hasAudio, JSON.stringify(error)).toBe(false));
    expect(await drawAndCrash(id, 2 * step + 11, transport)).toBe(step);
    expect((await left(id)).kept).toBe(2 * step);
    const broken = await drawRest(id, transport, sound);

    const facts = async (job: Job) => {
      const { streams, format: { duration } } = await inspect<{ streams: Record<string, string>[]; format: { duration: string } }>(['-count_packets', '-show_entries', 'stream=codec_name,nb_read_packets,r_frame_rate,avg_frame_rate,start_time,duration,time_base:format=duration', '-i', fileOf(job)]);
      return { streams, duration };
    };
    expect(await facts(broken)).toEqual(await facts(whole));
    expect((await facts(broken)).streams[0]).toMatchObject({ nb_read_packets: String(frames) });
    expect(await times(fileOf(broken))).toEqual(await times(fileOf(whole)));
    if (hasAudio) expect(sha(fileOf(broken), '-map', '0:a')).toBe(sha(fileOf(whole), '-map', '0:a'));
    if (exact) expect(sha(fileOf(broken), '-map', '0:v')).toBe(sha(fileOf(whole), '-map', '0:v'));
    const [then, now] = [levels(fileOf(whole)), levels(fileOf(broken))];
    expect(now).toHaveLength(frames);
    now.forEach((brightness, n) => expect(Math.abs(brightness - then[n]!), `frame ${n}`).toBeLessThanOrEqual(1));
    expect(inFolder('exporting')).toEqual([]);
  }, 60_000);

  it('waits for the next one, which gets the order as it was given, and never keeps a stretch that is not complete', async () => {
    const { id } = await start();
    await until(async () => (await stateOf(id)).idle, 'the job to begin');
    await drawAndCrash(id, STEP + 12);
    expect(await stateOf(id)).toMatchObject({ status: 'running', idle: true, message: `${STEP} of 100 frames` });
    expect(stretches()).toHaveLength(1);
    expect(inFolder('exporting').flatMap((folder) => inFolder('exporting', folder)).filter((name) => name.endsWith('.tmp'))).toEqual([]);
    expect(await left(id)).toMatchObject({ order: ORDER, kept: STEP, sound: false, cover: false, request: { frames: 100 }, job: { id } });
    // No gap and no overlap.
    for (const from of [STEP - 1, STEP + 1, 2 * STEP, 100]) expect((await (await connect(id, from)).farewell).error).toMatchObject({ code: 'conflict' });
    expect((await stateOf(id)).idle).toBe(true);
    // Without a number everything is drawn anew.
    const line = await connect(id);
    await until(() => stretches().length === 0, 'the first stretch to be removed');
    await line.send(0, 100);
    expect((await done(id)).idle).toBeUndefined();
    expect(levels(fileOf(await stateOf(id)))).toHaveLength(100);
    expect(await left(id)).toMatchObject({ job: { status: 'done' }, order: null, kept: 100 });
  });

  it('belongs to one window at a time', async () => {
    const { id } = await start();
    const first = await connect(id, 0);
    await first.send(0, 3);
    expect((await stateOf(id)).idle).toBeUndefined();
    expect((await (await connect(id, 0)).farewell).error).toMatchObject({ code: 'conflict', message: expect.stringMatching(/Another window/) });
    await first.send(3, STEP);
    first.socket.terminate();
    // At once, as after a reload: it waits until the first one has let go.
    expect((await left(id)).kept).toBe(STEP);
    const second = await connect(id, STEP);
    // From then on the line is its own.
    expect(second.greeting).toEqual({ received: STEP });
    await second.send(STEP, 100);
    await done(id);
  });

  it('is drawn by one hand from the first frame to the last', async () => {
    const { id } = await start({ hasAudio: true });
    const draw = async (from: number, to: number, hand: string) => {
      const line = await connect(id, from, hand);
      await line.send(from, to);
      line.socket.terminate();
      await until(async () => (await stateOf(id)).idle, 'the server to notice');
    };
    await draw(0, STEP + 1, 'Chrome');
    expect([(await left(id, 'Chrome')).kept, (await left(id, 'Firefox')).kept]).toEqual([STEP, 0]);
    expect((await (await connect(id, STEP, 'Firefox')).farewell).error).toMatchObject({ code: 'conflict' });
    await draw(0, 2 * STEP + 1, 'Firefox');
    await server.close();
    await open();
    expect([(await left(id, 'Chrome')).kept, (await left(id, 'Firefox')).kept]).toEqual([0, 2 * STEP]);
    // The sound can come from anybody.
    await draw(2 * STEP, 100, 'Firefox');
    expect((await left(id, 'Chrome')).kept).toBe(100);
    await connect(id, 100, 'Chrome');
    await call('PUT', `/exports/${id}/audio`, noise());
    await done(id);
  });

  it('counts the windows that get no further, so that they do not try for ever', async () => {
    const { id } = await start();
    const tries = async () => (await left(id)).tries;
    expect(await tries()).toBe(0);
    for (const count of [1, 2, 3]) {
      await drawAndCrash(id, 5);
      expect(await tries()).toBe(count);
    }
    await drawAndCrash(id, STEP + 5);
    expect(await tries()).toBe(0);
    await drawAndCrash(id, STEP + 6);
    expect(await tries()).toBe(1);
  });

  it('is finished by the server when everything has arrived, also without being asked', async () => {
    const { id } = await start({ frames: 40, hasAudio: true, cover: true });
    const line = await connect(id, 0);
    await line.send(0, 40);
    line.socket.terminate();
    await call('PUT', `/exports/${id}/audio`, noise());
    expect(await stateOf(id)).toMatchObject({ status: 'running', idle: true });
    await call('PUT', `/exports/${id}/cover`, Buffer.from('a picture'));
    expect(await done(id)).toMatchObject({ fileName: 'Ad.mp4' });
    expect(readFileSync(at('exports', 'Ad.jpg')).toString()).toBe('a picture');
  });

  it('can be sound only', async () => {
    const { id } = await start({ format: 'wav', codec: undefined, width: 0, height: 0, frames: 50, hasAudio: true });
    const line = await connect(id, (await left(id)).kept);
    line.socket.terminate();
    await until(async () => (await stateOf(id)).idle, 'the server to notice');
    await connect(id, (await left(id)).kept);
    await call('PUT', `/exports/${id}/audio`, noise());
    await done(id);
  });
});

describe('an export with an order', () => {
  it('keeps what it has when it fails, and goes on from there', async () => {
    const { id } = await start();
    const line = await connect(id, 0);
    await line.send(0, STEP + 5);
    line.socket.send(Buffer.alloc(100));
    expect((await line.farewell).error).toMatchObject({ code: 'invalid' });
    await until(async () => (await stateOf(id)).status === 'failed', 'the job to end');
    expect(await stateOf(id)).toMatchObject({ idle: true, error: { code: 'invalid' } });
    // Its name is still taken.
    expect((await start()).fileName).toBe('Ad 2.mp4');
    expect(await left(id)).toMatchObject({ kept: STEP, order: ORDER, job: { fileName: 'Ad.mp4' } });
    expect((await stateOf(id)).error).toBeUndefined();
    const next = await connect(id, STEP);
    await next.send(STEP, 100);
    await done(id);
  });

  it('fails with the reason of the window that could not draw it, and waits for a person to carry on', async () => {
    const { id } = await start();
    await drawAndCrash(id, STEP + 5);
    const reason = { message: 'The picture of "Pan" is missing.', hint: 'Import it again.' };
    expect((await call<{ job: Job }>('POST', `/exports/${id}/give-up`, reason)).job).toMatchObject({ status: 'failed', idle: true, error: reason });
    await server.close();
    await open();
    expect(await stateOf(id)).toMatchObject({ status: 'failed', idle: true, error: reason });
    await expect(call('POST', `/exports/${id}/give-up`, reason)).rejects.toMatchObject({ error: reason });
    expect((await left(id)).kept).toBe(STEP);
    await drawRest(id);
  });

  it('leaves nothing behind when it is cancelled, or dismissed after a failure', async () => {
    const cancelled = await start();
    await drawAndCrash(cancelled.id, STEP + 5);
    await call('POST', `/jobs/${cancelled.id}/cancel`, {});
    await until(() => inFolder('exporting').length === 0, 'the work folder to be removed');
    await expect(left(cancelled.id)).rejects.toMatchObject({ error: { code: 'conflict', message: 'This export was cancelled.' } });
    const failed = await start();
    expect(failed.fileName).toBe('Ad.mp4');
    const line = await connect(failed.id, 0);
    await line.send(0, STEP);
    line.socket.send('text');
    await until(async () => (await stateOf(failed.id)).status === 'failed', 'the job to end');
    expect(inFolder('exporting')).toHaveLength(1);
    await call('DELETE', `/jobs/${failed.id}`);
    await until(() => inFolder('exporting').length === 0, 'the work folder to be removed');
    expect((await start()).fileName).toBe('Ad.mp4');
  });

  it('goes on after the server was started again, and so do those that waited', async () => {
    const drawing = await start({ hasAudio: true });
    const waiting = await start();
    await call('PUT', `/exports/${drawing.id}/audio`, noise());
    const line = await connect(drawing.id, 0);
    await line.send(0, 2 * STEP + 4);
    const alone = await start({ order: undefined } as Wish);
    await server.close();
    expect((await line.farewell).error).toMatchObject({ code: 'closing' });
    await open();
    // At once, before anything else has happened there.
    expect(await left(drawing.id)).toMatchObject({ kept: 2 * STEP, sound: true, order: ORDER });
    expect(stretches()).toHaveLength(2);
    // Without an order there is nobody who could go on with it.
    expect(await stateOf(alone.id)).toMatchObject({ status: 'failed', error: { code: 'interrupted' } });
    expect(inFolder('exporting')).toHaveLength(2);
    expect((await start()).fileName).toBe('Ad 3.mp4');
    expect(await drawRest(drawing.id)).toMatchObject({ fileName: 'Ad.mp4' });
    expect(await drawRest(waiting.id)).toMatchObject({ fileName: 'Ad 2.mp4' });
  });

  it('takes another name when somebody has put a file under its own in the meantime', async () => {
    const { id } = await start({ frames: 40, cover: true, subtitles: 'WEBVTT' });
    await drawAndCrash(id, STEP + 1);
    mkdirSync(at('exports'));
    writeFileSync(at('exports', 'Ad.jpg'), 'of somebody else');
    await call('PUT', `/exports/${id}/cover`, Buffer.from('a picture'));
    expect(await drawRest(id)).toMatchObject({ fileName: 'Ad 2.mp4', title: 'Ad 2.mp4' });
    expect(inFolder('exports').sort()).toEqual(['Ad 2.jpg', 'Ad 2.mp4', 'Ad 2.srt', 'Ad.jpg']);
    expect(readFileSync(at('exports', 'Ad.jpg')).toString()).toBe('of somebody else');
    // Nobody waits for the first name any more, and only the cover has it.
    expect((await start()).fileName).toBe('Ad.mp4');
  });

  it('is put together after a restart when everything had arrived', async () => {
    const { id } = await start({ frames: 20, hasAudio: true });
    const line = await connect(id, 0);
    await line.send(0, 20);
    line.socket.terminate();
    await until(async () => (await stateOf(id)).idle, 'the server to notice');
    await server.close();
    // As if the server had stopped a moment later, when the sound was there as well.
    const [folder] = inFolder('exporting');
    execFileSync(trusted.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:d=4', at('exporting', folder!, 'sound.wav')]);
    await open();
    await done(id);
  });

  it('is given up when nobody has carried on with it for two weeks', async () => {
    const [fresh, old] = [await start(), await start()];
    await drawAndCrash(old.id, STEP + 1);
    const folder = inFolder('exporting').find((name) => inFolder('exporting', name).some((file) => file.startsWith('stretch-')))!;
    const before = Date.now() / 1000 - 15 * 86_400;
    for (const file of inFolder('exporting', folder)) utimesSync(at('exporting', folder, file), before, before);
    await server.services.exporter.tidy();
    await until(async () => (await stateOf(old.id)).status === 'failed', 'the old one to end');
    expect(await stateOf(old.id)).toMatchObject({ error: { message: expect.stringMatching(/two weeks/) } });
    expect((await stateOf(old.id)).idle).toBeUndefined();
    await until(() => inFolder('exporting').length === 1, 'the work folder to be removed');
    expect(await stateOf(fresh.id)).toMatchObject({ status: 'running', idle: true });
    await call('POST', `/jobs/${fresh.id}/cancel`, {});
  });
});

it('says in a WebM file whether it has transparency, because browsers do not look for it otherwise', async () => {
  const alphaMode = Buffer.from([0x53, 0xc0, 0x81, 1]);
  for (const transport of ['rgba', 'nv12'] as const) {
    const job = await drawRest((await start({ format: 'webm', codec: 'vp9', quality: 'draft', frames: 40, transport })).id, transport);
    expect(readFileSync(fileOf(job)).subarray(0, 4000).includes(alphaMode)).toBe(transport === 'rgba');
  }
});

it('never joins what two different programs have written', async () => {
  const folder = tempDir('stretches');
  const film: Film = { folder, frames: 10, step: 4, rate: 5, ending: 'nut', version: '1', args: ['-f', 'rawvideo', '-pix_fmt', 'nv12', '-video_size', `${W}x${H}`, '-framerate', '5', '-i', 'pipe:0', '-c:v', 'ffv1', '-f', 'nut'] };
  const written = async (of: Film) => {
    const found = new Stretches(of, testFfmpeg, new AbortController().signal, (error) => expect.unreachable(String(error)));
    await found.recall();
    return found;
  };
  const first = await written(film);
  for (let n = 0; n < 9; n++) await first.write(frame('nv12', n));
  await first.leave();
  expect(first.kept).toBe(8);
  expect((await written(film)).kept).toBe(8);
  expect((await written({ ...film, version: '2' })).kept).toBe(0);
  expect(readdirSync(folder)).toEqual([]);
});

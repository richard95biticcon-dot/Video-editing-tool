/** Exports the way the browser does them: frames through the socket, sound by PUT, and then a close look at the file. */
import type { ExportAck, ExportRequest, Job, OpenProject } from '@cutroom/core';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { startServer, type RunningServer } from './server';
import { samples } from './sound';
import { beep, inspect, levels, make, numbered, passthrough, pixel, tempDir, testConfig, times, tools, trusted, until } from './testing';

const dir = tempDir('exporter');
for (const name of Object.keys(process.env)) if (/^ANTHROPIC_|_API_KEY$|_TOKEN$/.test(name)) delete process.env[name];
process.env.ANTHROPIC_CONFIG_DIR = join(dir, 'no-sign-in');

const [W, H] = [160, 120];
let server: RunningServer;
let own: string;
let project: OpenProject['project'];
/** What the file manager of this computer was asked for. */
const revealed: [path: string, folder: boolean][] = [];

interface Refusal {
  status: number;
  error: { code: string; message: string; hint?: string };
}
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const raw = body instanceof Uint8Array;
  const response = await fetch(`${own}/api${path}`, { method, headers: { origin: own, 'x-cutroom': '1', ...(raw ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: raw ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body) }) });
  const answer = await response.json();
  if (!response.ok) throw { status: response.status, ...(answer as object) } as Refusal;
  return answer as T;
}
type Wish = { [K in keyof ExportRequest]?: ExportRequest[K] | undefined };
const start = async (fields: Wish = {}): Promise<Job> => (await call<{ job: Job }>('POST', `/projects/${project.id}/exports`, { sequenceId: project.activeSequenceId, name: 'Ad', format: 'mp4', codec: 'h264', quality: 'draft', width: W, height: H, fps: [30, 1], frames: 30, hasAudio: false, transport: 'nv12', ...fields })).job;
const finish = async (id: string): Promise<Job> => (await call<{ job: Job }>('POST', `/exports/${id}/finish`, {})).job;
/** Resolves when the server has answered the call itself, which it does before anything else. `farewell` is the last thing it says before it hangs up. */
async function openSocket(id: string): Promise<{ socket: WebSocket; farewell: Promise<ExportAck> }> {
  const socket = new WebSocket(`${own.replace('http', 'ws')}/api/exports/${id}/frames`, { origin: own });
  const farewell = new Promise<ExportAck>((done) => {
    let last: ExportAck = { received: 0 };
    socket.on('message', (data) => (last = JSON.parse(String(data)) as ExportAck)).on('close', () => done(last));
  });
  await new Promise<void>((done, failed) => socket.once('message', () => done()).once('error', failed));
  return { socket, farewell };
}

/** Brightness as it is sent. Jumps up and down from frame to frame, so that two that changed places show. */
const level = (n: number) => 30 + ((n * 37) % 180);
/** The same as it looks on a screen. */
const shown = (sent: number) => ((sent - 16) * 255) / 219;
const expectLevels = (path: string, wanted: number[], within = 2.5) => {
  const found = levels(path);
  expect(found).toHaveLength(wanted.length);
  found.forEach((brightness, n) => expect(Math.abs(brightness - shown(wanted[n]!)), `frame ${n}`).toBeLessThanOrEqual(within));
};
const inOrder = (count: number) => Array.from({ length: count }, (_, n) => level(n));
function frame(transport: 'nv12' | 'rgba', n: number): Buffer {
  if (transport === 'nv12') return Buffer.concat([Buffer.alloc(W * H, level(n)), Buffer.alloc((W * H) / 2, 128)]);
  const bytes = Buffer.alloc(W * H * 4, Math.round(shown(level(n))));
  // Only the left half is solid.
  for (let i = 0; i < W * H; i++) bytes[i * 4 + 3] = i % W < W / 2 ? 255 : 0;
  return bytes;
}

/** Sends messages like the browser: never more than three that have not been answered. */
async function stream(id: string, messages: Buffer[]): Promise<number[]> {
  const { socket } = await openSocket(id);
  const answers: number[] = [];
  await new Promise<void>((done, failed) => {
    let sent = 0;
    const push = () => {
      while (sent < messages.length && sent - answers.length < 3) socket.send(messages[sent++]!);
    };
    socket.on('message', (data) => {
      const ack = JSON.parse(String(data)) as ExportAck;
      if (ack.error) return failed({ error: ack.error });
      answers.push(ack.received);
      if (answers.length === messages.length) done();
      else push();
    }).on('close', () => failed(new Error('closed early'))).on('error', failed);
    push();
  });
  socket.close();
  return answers;
}
const frames = (transport: 'nv12' | 'rgba', count: number) => Array.from({ length: count }, (_, n) => frame(transport, n));

/** The finished file as the browser downloads it. */
async function download(job: Job): Promise<{ path: string; name: string; type: string }> {
  const response = await fetch(own + job.downloadUrl!);
  const path = join(dir, `got-${job.id}.${job.fileName!.split('.').at(-1)}`);
  writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  return { path, name: decodeURIComponent(/filename\*=UTF-8''(\S+)/.exec(response.headers.get('content-disposition')!)![1]!), type: response.headers.get('content-type')! };
}
interface Found {
  streams: Record<string, string | number>[];
  format: { duration: string };
}
const look = (path: string) => inspect<Found>(['-count_packets', '-show_streams', '-show_format', '-i', path]);
const folderOf = (name: string) => server.services.paths.project(project.id, name);
const inFolder = (name: string) => (existsSync(folderOf(name)) ? readdirSync(folderOf(name)) : []);
const encoders = () => execFileSync('ps', ['-eo', 'args']).toString().split('\n').filter((line) => line.startsWith(tools.ffmpeg) && line.includes(folderOf('exporting')));

beforeAll(async () => {
  server = await startServer(testConfig(join(dir, 'data')), { reveal: async (path, folder) => void revealed.push([path, folder]) });
  own = `http://localhost:${server.port}`;
});
beforeEach(async () => {
  revealed.length = 0;
  ({ project } = await call<OpenProject>('POST', '/projects', { name: 'Test', kind: 'ad' }));
});
afterAll(() => server.close());

describe('a finished export', () => {
  const sound = () => execFileSync(trusted.ffmpeg, ['-v', 'error', ...beep(0.5, 1.5), '-ac', '2', '-c:a', 'pcm_s16le', '-f', 'wav', 'pipe:1']);

  it('has every frame in its place, the right colours, rate and length, and sound on time', async () => {
    const job = await start({ name: 'Summer: "Sale" 50%/ünï', quality: 'standard', fps: [30_000, 1001], frames: 45, hasAudio: true, subtitles: '1\n00:00:00,000 --> 00:00:01,000\nHello\n' });
    expect(job).toMatchObject({ kind: 'export', status: expect.stringMatching(/queued|running/), projectId: project.id, sequenceId: project.activeSequenceId });
    // The sound may come before, during or after the frames.
    const [answers] = await Promise.all([stream(job.id, frames('nv12', 45)), call('PUT', `/exports/${job.id}/audio`, sound())]);
    expect(answers).toEqual(Array.from({ length: 45 }, (_, i) => i + 1));
    const done = await finish(job.id);
    expect(done).toMatchObject({ id: job.id, status: 'done', progress: 1, sequenceId: project.activeSequenceId, fileName: 'Summer- -Sale- 50%-ünï.mp4', downloadUrl: `/api/exports/${job.id}/file` });

    const { path, name, type } = await download(done);
    expect([name, type]).toEqual([done.fileName, 'video/mp4']);
    const { streams, format } = await look(path);
    expect(streams).toMatchObject([
      { codec_name: 'h264', pix_fmt: 'yuv420p', width: W, height: H, r_frame_rate: '30000/1001', avg_frame_rate: '30000/1001', nb_read_packets: '45', start_time: '0.000000', color_range: 'tv', color_space: 'bt709', color_transfer: 'bt709', color_primaries: 'bt709' },
      { codec_name: 'aac', sample_rate: '48000', channels: 2 },
    ]);
    expect(Number(format.duration)).toBeCloseTo(45 * 1.001 / 30, 1);
    expectLevels(path, inOrder(45));
    // The table of contents is at the front, so that players on the web can start at once.
    expect(readFileSync(path).subarray(0, 4000).includes('moov')).toBe(true);
    const wav = make(join(dir, 'heard.wav'), '-i', path, '-vn', '-ac', '2', '-c:a', 'pcm_s16le');
    let [heard, before] = [-1, 0];
    for await (const chunk of samples(wav)) {
      const i = chunk.findIndex((v) => Math.abs(v) > 2000);
      if (heard < 0 && i >= 0) heard = (before + (i >> 1)) / 48_000;
      before += chunk.length / 2;
    }
    expect(heard).toBeCloseTo(0.5, 2);
    expect(await (await fetch(`${own}/api/exports/${job.id}/subtitles`)).text()).toContain('Hello');
    expect(inFolder('exports').sort()).toEqual(['Summer- -Sale- 50%-ünï.mp4', 'Summer- -Sale- 50%-ünï.srt']);
    expect(inFolder('exporting')).toEqual([]);
  });

  it('can be shown where it lies, and so can the folder of all of them, also while it is empty', async () => {
    await call('POST', `/projects/${project.id}/exports/show`, {});
    expect(revealed).toEqual([[folderOf('exports'), true]]);
    expect(inFolder('exports')).toEqual([]);
    const job = await start({ frames: 2 });
    await expect(call('POST', `/exports/${job.id}/show`, {})).rejects.toMatchObject({ status: 409 });
    await stream(job.id, frames('nv12', 2));
    await finish(job.id);
    await call('POST', `/exports/${job.id}/show`, {});
    expect(revealed.slice(1)).toEqual([[join(folderOf('exports'), 'Ad.mp4'), false]]);
    // Nothing is made or opened for a project that is not there.
    await expect(call('POST', '/projects/prj_nothere/exports/show', {})).rejects.toMatchObject({ status: 404 });
    expect(revealed).toHaveLength(2);
  });

  it('has its cover beside it, under its own name, and is not finished without one that was promised', async () => {
    const picture = readFileSync(make(join(dir, 'cover.jpg'), '-f', 'lavfi', '-i', 'color=red:s=64x64', '-frames:v', '1'));
    const making = async () => {
      const job = await start({ name: 'With cover', frames: 10, cover: true });
      await Promise.all([stream(job.id, frames('nv12', 10)), call('PUT', `/exports/${job.id}/cover`, picture)]);
      return finish(job.id);
    };
    const [first, second] = [await making(), await making()];
    expect(inFolder('exports').filter((f) => f.startsWith('With cover')).sort()).toEqual(['With cover 2.jpg', 'With cover 2.mp4', 'With cover.jpg', 'With cover.mp4']);
    const cover = await fetch(`${own}/api/exports/${second.id}/cover`);
    expect(cover.headers.get('content-type')).toBe('image/jpeg');
    expect(Buffer.from(await cover.arrayBuffer()).equals(picture)).toBe(true);
    expect(first.fileName).toBe('With cover.mp4');

    const alone = await start({ name: 'Promised', frames: 10, cover: true });
    await stream(alone.id, frames('nv12', 10));
    await expect(finish(alone.id)).rejects.toMatchObject({ error: { message: 'The cover of this export did not arrive.' } });
    const without = await start({ name: 'Without', frames: 10 });
    await expect(call('PUT', `/exports/${without.id}/cover`, picture)).rejects.toMatchObject({ error: { message: 'This export has no cover.' } });
    await call('POST', `/jobs/${without.id}/cancel`, {});
  });

  it.each<[what: string, request: Wish, stream: Record<string, string | number>]>([
    ['H.265', { codec: 'h265' }, { codec_name: 'hevc', codec_tag_string: 'hvc1', color_space: 'bt709', nb_read_packets: '20' }],
    ['ProRes 422', { format: 'mov', codec: 'prores' }, { codec_name: 'prores', pix_fmt: 'yuv422p10le', color_space: 'bt709', nb_read_packets: '20' }],
    ['WebM', { format: 'webm', codec: 'vp9' }, { codec_name: 'vp9', color_space: 'bt709', nb_read_packets: '20' }],
    ['GIF', { format: 'gif', codec: undefined, fps: [25, 1] }, { codec_name: 'gif', r_frame_rate: '25/1', nb_read_packets: '20' }],
  ])('can be %s', async (_, request, wanted) => {
    const job = await start({ frames: 20, ...request });
    await stream(job.id, frames('nv12', 20));
    const { path } = await download(await finish(job.id));
    expect((await look(path)).streams[0]).toMatchObject({ width: W, height: H, ...wanted });
    expectLevels(path, inOrder(20));
  });

  it.each<[what: string, request: Wish, before: string[]]>([
    ['ProRes 4444', { format: 'mov', codec: 'prores', quality: 'high' }, []],
    ['WebM', { format: 'webm', codec: 'vp9' }, ['-c:v', 'libvpx-vp9']],
    ['PNG', { format: 'png', codec: undefined, frames: 1 }, []],
    ['GIF', { format: 'gif', codec: undefined, fps: [15, 1] }, []],
  ])('keeps its transparency as %s', async (what, request, before) => {
    const count = request.frames ?? 8;
    const job = await start({ frames: count, transport: 'rgba', ...request });
    await stream(job.id, frames('rgba', count));
    const { path } = await download(await finish(job.id));
    const still = make(join(dir, `${what}.png`), ...before, '-i', path, '-vf', `select=eq(n\\,${count - 1}),format=rgba`, '-frames:v', '1');
    const [solid, clear] = [pixel(still, 30, 60), pixel(still, 130, 60)];
    expect(solid[3]).toBeGreaterThan(250);
    expect(Math.abs(solid[0] - shown(level(count - 1)))).toBeLessThanOrEqual(3);
    expect(clear[3]).toBeLessThan(5);
  });

  it.each<[Wish]>([[{ format: 'mp4', codec: 'h264' }], [{ format: 'mov', codec: 'prores' }]])('says that AI made it, where other programs look for that: %o', async (wish) => {
    const note = async (madeWithAi?: 'all' | 'part') => {
      const job = await start({ ...wish, frames: 5, madeWithAi });
      await stream(job.id, frames('nv12', 5));
      const { path } = await download(await finish(job.id));
      expect((await look(path)).streams).toMatchObject([{ nb_read_packets: '5' }]);
      const { format } = await inspect<{ format: { tags?: { xmp?: string } } }>(['-export_xmp', '1', '-show_entries', 'format_tags=xmp', '-i', path]);
      return format.tags?.xmp;
    };
    expect(await note('part')).toContain('digitalsourcetype/compositeWithTrainedAlgorithmicMedia"');
    expect(await note()).toBeUndefined();
  });

  it.each<[format: string, request: Wish]>([
    ['MP4', {}], ['MP4 without sound', { hasAudio: false, madeWithAi: 'part' }], ['MOV', { format: 'mov', codec: 'prores' }], ['WebM', { format: 'webm', codec: 'vp9' }], ['MP3', { format: 'mp3', codec: undefined, width: 0, height: 0 }],
  ])('has its chapters in it as %s, each until the next begins', async (_, request) => {
    const chapters = [{ start: 0, title: 'Eleven pounds = a start; #1' }, { start: 0.5, title: 'Über\n"uns" \\ 日本' }, { start: 9, title: 'After the end' }];
    const job = await start({ frames: 45, hasAudio: true, chapters, ...request });
    if (request.format !== 'mp3') await stream(job.id, frames('nv12', 45));
    if (request.hasAudio !== false) await call('PUT', `/exports/${job.id}/audio`, sound());
    const done = await finish(job.id);
    expect(done.chapters).toEqual(chapters);
    const { path } = await download(done);
    const { chapters: found } = await inspect<{ chapters: { start_time: string; end_time: string; tags: { title: string } }[] }>(['-show_chapters', '-i', path]);
    expect(found.map((c) => [Number(c.start_time), Number(c.end_time), c.tags.title])).toEqual([[0, 0.5, 'Eleven pounds = a start; #1'], [0.5, 1.5, 'Über "uns" \\ 日本']]);
    const { streams, format: { duration } } = await look(path);
    expect(streams.filter((s) => s.codec_type === 'video' || s.codec_type === 'audio')).toHaveLength(request.format === 'mp3' || request.hasAudio === false ? 1 : 2);
    expect(Number(duration)).toBeCloseTo(1.5, 1);
  });

  it('has none where its format has no place for them', async () => {
    const job = await start({ format: 'gif', codec: undefined, fps: [25, 1], frames: 10, chapters: [{ start: 0, title: 'Only one' }] });
    await stream(job.id, frames('nv12', 10));
    expect((await finish(job.id)).chapters).toBeUndefined();
  });

  it('can be sound only', async () => {
    for (const [format, codec] of [['wav', 'pcm_s16le'], ['mp3', 'mp3']] as const) {
      const job = await start({ format, codec: undefined, width: 0, height: 0, frames: 45, hasAudio: true });
      await call('PUT', `/exports/${job.id}/audio`, sound());
      const { streams, format: { duration } } = await look((await download(await finish(job.id))).path);
      expect(streams).toMatchObject([{ codec_name: codec, sample_rate: '48000', channels: 2 }]);
      expect(Number(duration)).toBeCloseTo(1.5, 1);
    }
  });

  /** The kinds of notes at the beginning of an MP3, and what a comment says. */
  function notesIn(mp3: Buffer): string[][] {
    const found: string[][] = [];
    const end = 10 + [21, 14, 7, 0].reduce((sum, by, i) => sum + (mp3[6 + i]! << by), 0);
    for (let at = 10; at < end && mp3[at]; ) {
      const [kind, length] = [mp3.toString('latin1', at, at + 4), mp3.readUInt32BE(at + 4)];
      const data = mp3.subarray(at + 10, at + 10 + length);
      found.push(kind === 'COMM' ? [kind, data.toString('latin1', 1, 4), ...data.toString('utf16le', 4).replaceAll('\ufeff', '').split('\0')] : [kind]);
      at += 10 + length;
    }
    // Behind them comes nothing but sound.
    expect(mp3[end]! === 0xff && (mp3[end + 1]! & 0xe0) === 0xe0).toBe(true);
    return found;
  }

  describe('an MP3 for a podcast', () => {
    const sounding: Wish = { format: 'mp3', codec: undefined, width: 0, height: 0, frames: 45, hasAudio: true };
    const art = () => new Uint8Array(readFileSync(make(join(dir, 'art.jpg'), '-f', 'lavfi', '-i', 'color=c=0x2060a0:s=300x300', '-frames:v', '1')));

    it.each([['with chapters', [{ start: 0, title: 'Hello' }, { start: 0.7, title: 'Goodbye' }]], ['without', undefined]])('holds its title, its show, its number and its cover, %s', async (_, chapters) => {
      const about = 'Ruth bakes at night.\nWhy "nine" is enough; and more = less. 日本';
      const job = await start({ ...sounding, chapters, cover: true, notes: { title: 'Nine people, one oven', show: 'Night Shift', by: 'Tom & Ruth', number: 12, season: 2, about } });
      await call('PUT', `/exports/${job.id}/audio`, sound());
      await call('PUT', `/exports/${job.id}/cover`, art());
      const { path, name } = await download(await finish(job.id));
      expect(name).toBe('Ad.mp3');
      expect(inFolder('exports')).toEqual(['Ad.mp3']);
      const { streams, format, chapters: found } = await inspect<Found & { format: { tags: Record<string, string> }; chapters: { tags: { title: string } }[] }>(['-count_packets', '-show_streams', '-show_format', '-show_chapters', '-i', path]);
      expect(format.tags).toMatchObject({ title: 'Nine people, one oven', album: 'Night Shift', artist: 'Tom & Ruth', album_artist: 'Tom & Ruth', track: '12', disc: '2', genre: 'Podcast', comment: about });
      // Players look for the comment that has no name. One with a name of its own is only for the program that wrote it.
      expect(notesIn(readFileSync(path))).toEqual(expect.arrayContaining([['COMM', 'eng', '', about]]));
      expect(notesIn(readFileSync(path)).map(([kind]) => kind)).not.toContain('TXXX');
      expect(streams).toMatchObject([{ codec_name: 'mp3', sample_rate: '48000' }, { codec_name: 'mjpeg', width: 300, height: 300, disposition: { attached_pic: 1 } }]);
      expect(Number(format.duration)).toBeCloseTo(1.5, 1);
      expect(found.map((c) => c.tags.title)).toEqual(chapters ? ['Hello', 'Goodbye'] : []);
    });

    it('is refused where no player would find that', async () => {
      const notes = { title: 'Nine people' };
      await expect(start({ ...sounding, format: 'wav', notes })).rejects.toMatchObject({ error: { message: expect.stringMatching(/WAV files have no place for the title/) } });
      await expect(start({ ...sounding, format: 'wav', cover: true })).rejects.toMatchObject({ error: { message: expect.stringMatching(/WAV files have no place for a cover/) } });
      await expect(start({ notes })).rejects.toMatchObject({ error: { message: expect.stringMatching(/MP4 files have no place/) } });
    });
  });

  describe('encoded in the browser', () => {
    /** One message per frame. The stream says it has 25 frames per second, which must not matter. */
    function encode(frames: number, ...options: string[]): Buffer[] {
      const stream = execFileSync(trusted.ffmpeg, ['-v', 'error', ...numbered(frames), '-c:v', 'libx264', ...options, '-x264-params', 'aud=1', '-bsf:v', 'h264_metadata=tick_rate=50', ...passthrough(), '-f', 'h264', 'pipe:1']);
      const beginning = Buffer.from([0, 0, 0, 1, 9]);
      const starts: number[] = [];
      for (let at = stream.indexOf(beginning); at >= 0; at = stream.indexOf(beginning, at + 5)) starts.push(at);
      expect(starts).toHaveLength(frames);
      return starts.map((from, i) => stream.subarray(from, starts[i + 1]));
    }

    it('is packed at the right speed, and counted all the same', async () => {
      const units = encode(40, '-bf', '0');
      const whole = await start({ transport: 'h264', frames: 40, hasAudio: true });
      await Promise.all([stream(whole.id, units), call('PUT', `/exports/${whole.id}/audio`, sound())]);
      const { path } = await download(await finish(whole.id));
      const { streams: [picture, tone] } = await look(path);
      expect(picture).toMatchObject({ codec_name: 'h264', nb_read_packets: '40', r_frame_rate: '30/1', color_space: 'bt709' });
      expect(Number(picture!.duration)).toBeCloseTo(40 / 30, 1);
      expect(Number(tone!.duration)).toBeCloseTo(40 / 30, 1);
      (await times(path)).forEach((at, n) => expect(at).toBeCloseTo(n / 30, 3));
      expectLevels(path, Array.from({ length: 40 }, (_, n) => 20 + 3 * n));
      const short = await start({ transport: 'h264', frames: 40 });
      await stream(short.id, units.slice(0, 37));
      await expect(finish(short.id)).rejects.toMatchObject({ error: { code: 'incomplete', message: expect.stringMatching(/only 37 of 40 frames/) } });
      expect(inFolder('exports')).toEqual(['Ad.mp4']);
    });

    it('is refused when the frames do not come in the order they are shown', async () => {
      const job = await start({ transport: 'h264', frames: 20 });
      await expect(stream(job.id, encode(20, '-bf', '2', '-b_strategy', '0'))).rejects.toMatchObject({ error: { code: 'unsupported', message: expect.stringMatching(/encodes the frames in an order/) } });
      await until(() => inFolder('exporting').length === 0, 'the work folder to be removed');
      expect(inFolder('exports')).toEqual([]);
    });
  });

  it('never replaces an earlier one, and stays in the list when its task is dismissed', async () => {
    const jobs = await Promise.all([start({ frames: 2 }), start({ frames: 2 }), start({ frames: 2, name: 'ad.MP4' })]);
    for (const job of jobs) {
      await stream(job.id, frames('nv12', 2));
      await finish(job.id);
    }
    expect(inFolder('exports').map((name) => name.toLowerCase()).sort()).toEqual(['ad 2.mp4', 'ad 3.mp4', 'ad.mp4']);
    await call('DELETE', `/jobs/${jobs[0]!.id}`);
    expect((await call<OpenProject>('GET', `/projects/${project.id}`)).jobs.map((j) => j.id)).not.toContain(jobs[0]!.id);
    const list = await call<Job[]>('GET', `/projects/${project.id}/exports`);
    expect(list.map((j) => j.id).sort()).toEqual(jobs.map((j) => j.id).sort());
    expect((await fetch(own + list[0]!.downloadUrl!)).status).toBe(200);
  });
});

describe('an export that goes wrong leaves no file that looks finished', () => {
  /** Nothing is left: no file, no folder, no encoder. */
  async function expectClean(): Promise<void> {
    await until(() => inFolder('exporting').length === 0, 'the work folder to be removed');
    expect(inFolder('exports')).toEqual([]);
    if (process.platform !== 'win32') await until(() => encoders().length === 0, 'the encoder to end');
  }
  const stateOf = async (id: string) => (await call<OpenProject>('GET', `/projects/${project.id}`)).jobs.find((j) => j.id === id)!;

  it('when frames are missing', async () => {
    const job = await start({ frames: 30 });
    await stream(job.id, frames('nv12', 20));
    await expect(finish(job.id)).rejects.toMatchObject({ status: 409, error: { code: 'incomplete', message: 'The export is incomplete: only 20 of 30 frames arrived.' } });
    expect(await stateOf(job.id)).toMatchObject({ status: 'failed', error: { code: 'incomplete' } });
    await expectClean();
  });

  it('when the window is closed', async () => {
    const job = await start({ frames: 30 });
    const { socket } = await openSocket(job.id);
    for (let n = 0; n < 5; n++) socket.send(frame('nv12', n));
    await until(async () => (await stateOf(job.id)).message?.startsWith('5 of 30'), 'the frames to arrive');
    socket.terminate();
    await until(async () => (await stateOf(job.id)).status === 'failed', 'the job to end');
    expect((await stateOf(job.id)).error).toMatchObject({ code: 'interrupted', message: expect.stringMatching(/closed or reloaded/), hint: expect.stringMatching(/keep the window open/) });
    await expect(finish(job.id)).rejects.toMatchObject({ status: 409, error: { code: 'interrupted' } });
    await expectClean();
  });

  it('when it is cancelled in the middle', async () => {
    const job = await start({ frames: 30 });
    const { socket, farewell } = await openSocket(job.id);
    socket.send(frame('nv12', 0));
    await until(async () => (await stateOf(job.id)).message?.startsWith('1 of 30'), 'the frame to arrive');
    expect((await call<{ job: Job }>('POST', `/jobs/${job.id}/cancel`, {})).job.status).toBe('cancelled');
    expect((await farewell).error).toMatchObject({ code: 'cancelled' });
    await expectClean();
  });

  it('when it is cancelled before it has begun', async () => {
    // Several times, because it depends on which of the two is faster.
    for (let i = 0; i < 6; i++) {
      const job = await start({ frames: 30 });
      const opening = openSocket(job.id);
      if (i % 2) await opening;
      await call('POST', `/jobs/${job.id}/cancel`, {});
      expect((await (await opening).farewell).error?.code).toMatch(/cancelled|conflict/);
      expect((await stateOf(job.id)).status).toBe('cancelled');
    }
    await expectClean();
  });

  it('when what arrives does not fit', async () => {
    const wrong = await openSocket((await start()).id);
    wrong.socket.send(Buffer.alloc(100));
    expect((await wrong.farewell).error).toMatchObject({ code: 'invalid', message: `Frame 1 has 100 bytes instead of ${(W * H * 3) / 2}.` });
    const many = await openSocket((await start({ frames: 2 })).id);
    for (let n = 0; n < 3; n++) many.socket.send(frame('nv12', n));
    expect((await many.farewell).error).toMatchObject({ code: 'invalid', message: expect.stringMatching(/More frames arrived than the 2/) });
    const text = await openSocket((await start()).id);
    text.socket.send('hello');
    expect((await text.farewell).error).toMatchObject({ code: 'invalid' });
    await expectClean();
  });

  it('when the sound never comes', async () => {
    const job = await start({ frames: 3, hasAudio: true });
    await stream(job.id, frames('nv12', 3));
    await expect(finish(job.id)).rejects.toMatchObject({ error: { code: 'incomplete', message: 'The sound of this export did not arrive.' } });
    await expectClean();
  });

  it('when a second window wants to send as well, only that one is turned away', async () => {
    const job = await start({ frames: 2 });
    const { socket } = await openSocket(job.id);
    expect((await (await openSocket(job.id)).farewell).error).toMatchObject({ code: 'conflict' });
    socket.send(frame('nv12', 0));
    socket.send(frame('nv12', 1));
    expect((await finish(job.id)).status).toBe('done');
    expect((await (await openSocket('job_unknown001')).farewell).error).toMatchObject({ code: 'not_found' });
  });
});

describe('what cannot work is said before the first frame', () => {
  it.each<[what: string, request: Record<string, unknown>, reason: RegExp]>([
    ['odd sizes', { width: 161 }, /even sides, but the export is 161 x 120/],
    ['a GIF at 60 frames', { format: 'gif', codec: undefined, fps: [60, 1] }, /more than 50 frames/],
    ['ProRes in MP4', { codec: 'prores' }, /MP4 files cannot hold prores/],
    ['a silent WAV', { format: 'wav', codec: undefined }, /no sound to export/],
    ['a PNG of a film', { format: 'png', codec: undefined }, /one frame/],
    ['H.265 encoded by the browser', { codec: 'h265', transport: 'h264' }, /Let the server|encoded in the browser/],
    ['an unknown quality', { quality: 'ultra' }, /not valid: quality/],
    ['nothing to export', { frames: 0 }, /not valid: frames/],
  ])('%s', async (_, request, reason) => {
    await expect(start(request as Wish)).rejects.toMatchObject({ status: 422, error: { message: expect.stringMatching(reason) } });
    expect(inFolder('exporting')).toEqual([]);
  });
});

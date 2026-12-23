/**
 * Exports. The browser draws the frames and mixes the sound; this side turns them into a file. Everything is written in a
 * folder of its own, and the result only gets its final name after its frames were counted.
 */
import { aiNoteForVideo, footprintShape, makeId, type ApiError, type ExportAck, type ExportFormat, type ExportRequest, type Job } from '@cutroom/core';
import { createWriteStream } from 'node:fs';
import { appendFile, mkdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import type { RawData, WebSocket } from 'ws';
import { z } from 'zod';
import { ServerError, type JobContext } from './contracts';
import { notFound, toApiError } from './errors';
import type { EventHub } from './events';
import { fromUs, type Ffmpeg } from './ffmpeg';
import { exists, moveInto, receive, safeName, tempPath, writeAtomic } from './files';
import { isFinished, type JobQueue } from './jobs';
import type { Paths } from './paths';
import { bytesPerFrame, frameRate, hasPicture, recipe, seconds, type Recipe } from './recipes';

/** How long an export waits for a browser that is not connected. Mixing the sound of a long film takes minutes. */
const AWAY_MS = 10 * 60_000;
/** The last frames may still be on their way when the browser asks for the file. */
const GRACE_MS = 3_000;
/** Messages held in memory before the browser is made to wait. */
const MAX_WAITING = 2;
const MAX_SIDE = 8192;
/** Share of the progress bar for the frames. */
const FRAMES_SHARE = 0.95;

export const EXPORT_TYPES: Record<ExportFormat, string> = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', gif: 'image/gif', png: 'image/png', wav: 'audio/wav', mp3: 'audio/mpeg' };
/** What can lie beside a video, under the same name. */
export const BESIDE = { subtitles: { ending: '.srt', mime: 'application/x-subrip' }, cover: { ending: '.jpg', mime: 'image/jpeg' } } as const;
const CODECS: Partial<Record<ExportFormat, string[]>> = { mp4: ['h264', 'h265'], mov: ['prores'], webm: ['vp9'] };

const whole = (min: number, max: number) => z.number().int().min(min).max(max);
const requestShape = z.object({
  sequenceId: z.string(),
  name: z.string().max(1000),
  format: z.enum(['mp4', 'mov', 'webm', 'gif', 'png', 'wav', 'mp3']),
  codec: z.enum(['h264', 'h265', 'prores', 'vp9']).optional(),
  quality: z.enum(['draft', 'standard', 'high']),
  width: whole(0, MAX_SIDE),
  height: whole(0, MAX_SIDE),
  fps: z.tuple([whole(1, 1_000_000), whole(1, 1_000_000)]),
  frames: whole(1, 10_000_000),
  hasAudio: z.boolean(),
  transport: z.enum(['nv12', 'rgba', 'h264']),
  subtitles: z.string().max(20_000_000).optional(),
  cover: z.boolean().optional(),
  madeWithAi: z.enum(['all', 'part']).optional(),
  footprint: footprintShape.optional(),
});

const invalid = (message: string, hint?: string): ServerError => new ServerError('invalid', message, hint, 422);

/** Finds out before the first frame is drawn what could only go wrong after the last one. */
function check(body: unknown): ExportRequest {
  const request = requestShape.parse(body) as ExportRequest;
  const { format, codec, transport, width, height, frames } = request;
  if (codec && !CODECS[format]?.includes(codec)) throw invalid(`${format.toUpperCase()} files cannot hold ${codec}.`);
  if (!hasPicture(request)) {
    if (!request.hasAudio) throw invalid('There is no sound to export.', 'Add music or speech, or export a video.');
    return request;
  }
  if (width < 2 || height < 2) throw invalid('The export needs a size.');
  if (frameRate(request) > 240) throw invalid('More than 240 frames per second cannot be exported.');
  if (transport === 'h264' && (format !== 'mp4' || codec === 'h265')) throw invalid('Only MP4 files with H.264 can be encoded in the browser.', 'Let the server do the encoding.');
  if ((transport === 'nv12' || ['mp4', 'mov', 'webm'].includes(format)) && (width % 2 || height % 2)) throw invalid(`Video files need even sides, but the export is ${width} x ${height}.`, 'Pick a size with even numbers.');
  if (format === 'gif' && frameRate(request) > 50) throw invalid('A GIF cannot show more than 50 frames per second.', 'Export it with 25 or fewer, which also makes the file much smaller.');
  if (format === 'png' && frames !== 1) throw invalid('A PNG holds one frame.');
  return request;
}

/** What the finished files are called. The captions and the cover lie beside the video. */
interface Names {
  file: string;
  subtitles: string | null;
  cover: string | null;
}

/** One export on its way from the browser to the disk. */
class Session {
  readonly stop = new AbortController();
  /** Frames, or bytes for a stream that was encoded in the browser. */
  received = 0;
  sound: string | null = null;
  cover: string | null = null;
  readonly folder: string;
  /** Messages with picture that are written. */
  arrived = 0;
  onProgress: (frames: number) => void = () => {};
  private readonly picture: string | null;
  /** Messages that have arrived and are not written yet. */
  private waiting = 0;
  private socket: WebSocket | undefined;
  private uploads = 0;
  private asked = false;
  private target: { stream: Writable; ended: Promise<void> } | null = null;
  private written: Promise<void> = Promise.resolve();
  private complete = false;
  private timer: NodeJS.Timeout | undefined;
  private changed: () => void = () => {};

  constructor(readonly request: ExportRequest, readonly plan: Recipe, readonly names: Names, folder: string, private readonly ffmpeg: Ffmpeg) {
    this.folder = folder;
    this.picture = plan.picture ? join(folder, plan.picture.file) : hasPicture(request) ? join(folder, 'picture.h264') : null;
    this.complete = !this.picture;
    this.stop.signal.addEventListener('abort', () => this.hangUp(toApiError(this.stop.signal.reason)), { once: true });
    this.watch();
  }

  fail(error: unknown): void {
    this.stop.abort(error);
  }

  /** Resolves when the browser has sent everything and has asked for the file. */
  async everything(): Promise<{ picture: string | null; sound: string | null; cover: string | null }> {
    const { signal } = this.stop;
    const aborted = new Promise<never>((_, reject) => {
      if (signal.aborted) reject(signal.reason);
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
    aborted.catch(() => {});
    while (!(this.asked && this.complete && !this.uploads)) await Promise.race([new Promise<void>((next) => (this.changed = next)), aborted]);
    await Promise.race([this.target?.ended, aborted]);
    if (this.request.hasAudio && !this.sound) throw new ServerError('incomplete', 'The sound of this export did not arrive.', 'Start the export again.', 422);
    if (this.request.cover && !this.cover) throw new ServerError('incomplete', 'The cover of this export did not arrive.', 'Start the export again.', 422);
    return { picture: this.picture, sound: this.sound, cover: this.cover };
  }

  connect(socket: WebSocket): void {
    if (!this.picture) return refuse(socket, invalid('This export has no picture.'));
    if (this.target) return refuse(socket, new ServerError('conflict', 'Another window is already sending the frames of this export.', 'Start a new export.', 409));
    this.socket = socket;
    this.target = this.open(this.picture);
    this.target.ended.catch((error) => this.fail(error));
    socket.on('message', (data: RawData, binary: boolean) => {
      if (++this.waiting >= MAX_WAITING) socket.pause();
      this.written = this.written.then(async () => {
        if (!this.stop.signal.aborted) await this.take(data as Buffer, binary);
        this.waiting--;
        if (this.waiting < MAX_WAITING && socket.isPaused) socket.resume();
        this.watch();
      }).catch((error) => this.fail(error));
    });
    socket.on('error', () => {}); // followed by "close"
    socket.on('close', (code) => void this.written.then(() => this.left(code)));
    this.watch();
  }

  /** Stores the sound. Sending it again replaces it. */
  async listen(body: Readable): Promise<void> {
    if (!this.request.hasAudio) throw invalid('This export has no sound.');
    await this.keep(body, 'sound.wav', (path) => (this.sound = path));
  }

  /** Stores the cover, which is a finished picture. */
  async show(body: Readable): Promise<void> {
    if (!this.request.cover) throw invalid('This export has no cover.');
    await this.keep(body, 'cover.jpg', (path) => (this.cover = path));
  }

  private async keep(body: Readable, name: string, arrived: (path: string) => void): Promise<void> {
    const path = join(this.folder, name);
    const temp = tempPath(path);
    this.uploads++;
    this.watch();
    try {
      await receive(body, temp, this.stop.signal);
      await moveInto(temp, path);
      arrived(path);
    } finally {
      this.uploads--;
      this.watch();
      this.changed();
      await rm(temp, { force: true });
    }
  }

  finish(): void {
    this.asked = true;
    // Nobody knows beforehand how long such a stream will be; this is where it ends.
    if (!this.plan.picture) void this.written.then(() => this.close());
    this.watch();
    this.changed();
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.target?.stream.destroy();
    this.socket?.close(1000);
  }

  private open(path: string): { stream: Writable; ended: Promise<void> } {
    const { picture } = this.plan;
    if (picture) {
      const { stdin, ended } = this.ffmpeg.feed([...picture.args, path], { signal: this.stop.signal });
      return { stream: stdin, ended };
    }
    const stream = createWriteStream(path);
    return { stream, ended: new Promise((resolve, reject) => stream.once('close', resolve).once('error', reject)) };
  }

  /** Writes one message and answers it. The answer waits for the encoder, which is what keeps memory flat. */
  private async take(data: Buffer, binary: boolean): Promise<void> {
    const { request, plan } = this;
    if (!binary) throw invalid('Frames have to be sent as binary messages.');
    if (this.complete) throw invalid(`More frames arrived than the ${request.frames} that were announced.`);
    if (plan.picture && data.length !== bytesPerFrame(request)) throw invalid(`Frame ${this.received + 1} has ${data.length} bytes instead of ${bytesPerFrame(request)}.`);
    if (!plan.picture && buildsOnLater(data)) throw new ServerError('unsupported', 'This browser encodes the frames in an order that cannot be put into a file here.', 'Export from Chrome or Edge, or install a full build of ffmpeg so that Cutroom does the encoding. "npm run doctor" shows how.', 422);
    const { stream, ended } = this.target!;
    await Promise.race([new Promise<void>((resolve, reject) => stream.write(data, (error) => (error ? reject(error) : resolve()))), ended]).catch(async (error) => {
      // A closed pipe says nothing; how the encoder ended does.
      await ended;
      throw error;
    });
    this.arrived++;
    this.received += plan.picture ? 1 : data.length;
    this.answer({ received: this.received });
    this.onProgress(this.arrived);
    if (plan.picture && this.received === request.frames) this.close();
  }

  /** No more frames. */
  private close(): void {
    if (this.complete) return;
    this.complete = true;
    this.target?.stream.end();
    if (!this.target) this.fail(this.short());
    this.changed();
  }

  private left(code: number): void {
    this.socket = undefined;
    const onPurpose = code === 1000 || code === 1005;
    if (!this.complete && (this.plan.picture || !onPurpose)) this.fail(this.asked ? this.short() : new ServerError('interrupted', 'The window that was drawing the frames was closed or reloaded before the export was done.', 'Start the export again and keep the window open.', 422));
    this.watch();
  }

  private short(): ServerError {
    return incomplete(this.arrived, this.request.frames);
  }

  /** Gives up when nobody is there any more. */
  private watch(): void {
    clearTimeout(this.timer);
    if (this.stop.signal.aborted || this.uploads || this.waiting || (this.asked && this.complete)) return;
    if (this.asked) this.timer = setTimeout(() => this.fail(this.short()), GRACE_MS);
    else if (!this.socket) this.timer = setTimeout(() => this.fail(new ServerError('interrupted', 'The browser stopped sending this export.', 'Keep the window open, and start the export again.', 422)), AWAY_MS).unref();
  }

  private answer(ack: ExportAck): void {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(ack));
  }

  private hangUp(error: ApiError): void {
    clearTimeout(this.timer);
    this.answer({ received: this.received, error });
    this.socket?.resume();
    this.socket?.close(1000);
  }
}

const incomplete = (arrived: number, frames: number): ServerError =>
  new ServerError('incomplete', `The export is incomplete: only ${arrived} of ${frames} frames arrived.`, 'Start the export again and keep the window open until it is done.', 422);

const START_CODE = Buffer.from([0, 0, 1]);

/** Finds B-frames. They are sent in another order than they are shown, and raw H.264 does not say when each has its turn. */
function buildsOnLater(data: Buffer): boolean {
  for (let at = data.indexOf(START_CODE); at >= 0; at = data.indexOf(START_CODE, at + 3)) {
    const [unit = 0, head = 0] = data.subarray(at + 3);
    if ((unit & 31) === 5) return false;
    // A slice begins with its first block, which is 0 and takes one bit, and its type. B is 1 or 6, in a code of 3 or 5 bits.
    if ((unit & 31) === 1) return (head & 0xf0) === 0xa0 || (head & 0xfc) === 0x9c;
  }
  return false;
}

export function refuse(socket: WebSocket, error: unknown): void {
  socket.on('error', () => {});
  socket.send(JSON.stringify({ received: 0, error: toApiError(error) } satisfies ExportAck));
  socket.close(1008);
}

export class Exporter {
  private readonly sessions = new Map<string, Session>();
  /** File names given to exports that are still being written. */
  private readonly promised = new Set<string>();

  constructor(private readonly paths: Paths, private readonly queue: JobQueue, private readonly ffmpeg: Ffmpeg, private readonly events: EventHub) {
    queue.register<{ request: ExportRequest }>('export', {
      concurrency: 1000,
      onRestart: () => 'fail',
      run: (context) => this.run(context),
    });
    events.subscribe((event) => {
      if (event.type === 'job' && event.job.kind === 'export' && isFinished(event.job.status)) void this.end(event.job).catch((error) => console.error('Cleaning up after an export failed:', error));
    });
  }

  async start(projectId: string, body: unknown): Promise<Job> {
    const request = check(body);
    if (!(await exists(this.paths.project(projectId)))) throw notFound('That project');
    const info = await this.ffmpeg.info();
    if (!info) await this.ffmpeg.run([]); // says how to install it
    const plan = recipe(request, info!);
    for (const [encoder, name] of Object.entries(plan.needs)) {
      if (!info!.encoders.has(encoder)) throw new ServerError('unsupported', `The ffmpeg on this computer cannot write ${name}.`, 'Choose another format, or install a full build of ffmpeg. "npm run doctor" shows how.', 422);
    }
    const names = await this.promise(projectId, request);
    const folder = this.paths.project(projectId, 'exporting', makeId('job'));
    try {
      await mkdir(folder, { recursive: true });
      const job = await this.queue.start({ projectId, kind: 'export', title: `Exporting "${names.file}"`, fileName: names.file }, { request });
      // At once, because the job begins as soon as it has been written to disk.
      this.sessions.set(job.id, new Session(request, plan, names, folder, this.ffmpeg));
      return job;
    } catch (error) {
      this.release(projectId, names);
      await rm(folder, { recursive: true, force: true });
      throw error;
    }
  }

  frames(jobId: string, socket: WebSocket): void {
    try {
      this.session(jobId).connect(socket);
    } catch (error) {
      refuse(socket, error);
    }
  }

  async audio(jobId: string, body: Readable): Promise<void> {
    await this.session(jobId).listen(body);
  }

  async cover(jobId: string, body: Readable): Promise<void> {
    await this.session(jobId).show(body);
  }

  /** Answers when the file is there. Throws the reason when it could not be made. */
  async finish(jobId: string): Promise<Job> {
    const known = this.queue.get(jobId);
    const running = this.sessions.get(jobId);
    if (known && !running) return result(known);
    const session = this.session(jobId);
    const ended = new Promise<Job>((resolve) => {
      const leave = this.events.subscribe((event) => {
        if (event.type !== 'job' || event.job.id !== jobId || !isFinished(event.job.status)) return;
        leave();
        resolve(event.job);
      });
    });
    session.finish();
    return result(await ended);
  }

  /** Finished exports whose files are still there, newest first. */
  async list(projectId: string): Promise<Job[]> {
    const jobs = this.queue.exports(projectId);
    const there = await Promise.all(jobs.map((job) => exists(this.paths.project(projectId, 'exports', job.fileName!))));
    return jobs.filter((_, i) => there[i]);
  }

  /** The finished file, or the captions or the cover that were written beside it. */
  async file(jobId: string, part: 'file' | keyof typeof BESIDE = 'file'): Promise<{ path: string; name: string; mime: string }> {
    const job = this.queue.get(jobId);
    if (!job || job.kind !== 'export') throw notFound('That export');
    if (job.status !== 'done') throw new ServerError('conflict', 'That export is not finished.', undefined, 409);
    const name = part === 'file' ? job.fileName! : job.fileName!.replace(/\.\w+$/, BESIDE[part].ending);
    const path = this.paths.project(job.projectId, 'exports', name);
    if (!(await exists(path))) throw notFound(`"${name}"`, 'It may have been moved or deleted. Export it again.');
    return { path, name, mime: part === 'file' ? EXPORT_TYPES[name.split('.').at(-1) as ExportFormat] : BESIDE[part].mime };
  }

  // -------------------------------------------------------------------------------------------------------------------

  private async run({ job, signal, progress }: JobContext<{ request: ExportRequest }>): Promise<Partial<Job>> {
    const session = this.sessions.get(job.id);
    if (!session) throw new ServerError('interrupted', 'An export cannot be repeated from here, because the browser has to draw the frames again.', 'Open the project and export it once more.', 422);
    const { request, names, folder } = session;
    const onAbort = () => session.fail(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    session.onProgress = (frames) => progress((frames / request.frames) * FRAMES_SHARE, `${frames} of ${request.frames} frames`);
    // Some may have come while the job was still being written to disk.
    if (session.arrived) session.onProgress(session.arrived);
    else progress(0, hasPicture(request) ? 'Waiting for the first frame' : 'Waiting for the sound');
    try {
      const parts = await session.everything();
      const exports = this.paths.project(job.projectId, 'exports');
      const out = join(folder, `final.${request.format}`);
      progress(FRAMES_SHARE, request.format === 'gif' ? 'Choosing the best colours' : 'Putting everything together');
      const runs = session.plan.finish({ picture: parts.picture ?? '', sound: parts.sound, folder, out });
      const length = seconds(request);
      for (const [i, args] of runs.entries()) {
        await this.ffmpeg.run(args, { signal: session.stop.signal, onTime: (t) => progress(FRAMES_SHARE + (1 - FRAMES_SHARE) * Math.min(1, (i + Math.min(1, t / length)) / runs.length)) });
      }
      if (request.madeWithAi && ['mp4', 'mov'].includes(request.format)) await appendFile(out, aiNoteForVideo(request.madeWithAi));
      await this.inspect(out, request);
      signal.throwIfAborted();
      await mkdir(exports, { recursive: true });
      if (names.subtitles) await writeAtomic(join(exports, names.subtitles), request.subtitles!);
      if (names.cover) await moveInto(parts.cover!, join(exports, names.cover));
      const { size } = await stat(out);
      await moveInto(out, join(exports, names.file));
      return { fileName: names.file, sizeBytes: size, downloadUrl: `/api/exports/${job.id}/file`, title: names.file };
    } catch (error) {
      session.fail(error);
      throw error;
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  }

  /** Also reached by a job that was cancelled before it could begin. */
  private async end(job: Job): Promise<void> {
    const session = this.sessions.get(job.id);
    if (!session) return;
    this.sessions.delete(job.id);
    if (job.status !== 'done') session.fail(new ServerError('cancelled', 'This export was cancelled.'));
    session.dispose();
    this.release(job.projectId, session.names);
    await rm(session.folder, { recursive: true, force: true });
  }

  /** The last look before a file gets its real name. A film that stops short must never look finished. */
  private async inspect(path: string, request: ExportRequest): Promise<void> {
    interface Found { streams?: { codec_type: string; nb_read_packets?: string; duration?: string }[]; format?: { duration?: string } }
    const { streams = [], format } = await this.ffmpeg.probe<Found>(['-count_packets', '-show_entries', 'stream=codec_type,nb_read_packets,duration:format=duration', ...fromUs(path)], { limitMs: 1_800_000 });
    const picture = streams.find((s) => s.codec_type === 'video');
    if (hasPicture(request)) {
      const frames = Number(picture?.nb_read_packets ?? 0);
      if (frames !== request.frames) throw incomplete(frames, request.frames);
    }
    if (request.hasAudio && request.format !== 'gif' && request.format !== 'png' && !streams.some((s) => s.codec_type === 'audio')) throw new ServerError('incomplete', 'The sound is missing from the finished file.', 'Export it again.', 422);
    if (request.format === 'png') return;
    const wanted = seconds(request);
    const frame = 1 / frameRate(request);
    const isLong = (what: string, length: number, slack: number) => {
      if (Math.abs(length - wanted) > slack) throw new ServerError('incomplete', `${what} is ${length.toFixed(2)} instead of ${wanted.toFixed(2)} seconds long.`, 'Export it again.', 422);
    };
    isLong('The finished file', Number(format?.duration ?? 0), 0.1 + frame);
    // Sound of the right length would hide a picture that runs at the wrong speed. WebM does not tell them apart.
    if (picture?.duration) isLong('The picture of the finished file', Number(picture.duration), 0.02 + frame);
  }

  private session(jobId: string): Session {
    const session = this.sessions.get(jobId);
    if (session) return session;
    const job = this.queue.get(jobId);
    if (!job || job.kind !== 'export') throw notFound('That export', 'Start it again.');
    if (job.error) throw new ServerError(job.error.code, job.error.message, job.error.hint, 409);
    throw new ServerError('conflict', job.status === 'cancelled' ? 'This export was cancelled.' : 'This export is already finished.', undefined, 409);
  }

  /** "Ad.mp4", then "Ad 2.mp4"… The captions and the cover get the same name, so all of them must be free. */
  private async promise(projectId: string, { name, format, subtitles, cover }: ExportRequest): Promise<Names> {
    const stem = safeName(name.replace(new RegExp(`\\.${format}$`, 'i'), ''));
    const folder = this.paths.project(projectId, 'exports');
    for (let n = 1; ; n++) {
      const title = n > 1 ? `${stem} ${n}` : stem;
      const names = { file: `${title}.${format}`, subtitles: subtitles?.trim() ? `${title}.srt` : null, cover: cover ? `${title}.jpg` : null };
      const wanted = [names.file, names.subtitles, names.cover].filter((file) => file !== null);
      const keys = wanted.map((file) => `${projectId}/${file.toLowerCase()}`);
      if (keys.some((key) => this.promised.has(key))) continue;
      keys.forEach((key) => this.promised.add(key));
      if (!(await Promise.all(wanted.map((file) => exists(join(folder, file))))).some(Boolean)) return names;
      keys.forEach((key) => this.promised.delete(key));
    }
  }

  private release(projectId: string, names: Names): void {
    for (const file of [names.file, names.subtitles, names.cover]) if (file) this.promised.delete(`${projectId}/${file.toLowerCase()}`);
  }
}

function result(job: Job): Job {
  if (job.status === 'done') return job;
  const { code, message, hint } = job.error ?? { code: 'cancelled', message: 'This export was cancelled.' };
  throw new ServerError(code, message, hint, 409);
}

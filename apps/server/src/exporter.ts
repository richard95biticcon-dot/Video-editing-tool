/**
 * Exports. The browser draws the frames and mixes the sound; this side turns them into a file. Everything is written in a
 * folder of its own, and the result only gets its final name after its frames were counted.
 *
 * An export that came with an order outlives the window that draws it. The order and what has arrived lie in its folder, and the next window
 * goes on from there: after a reload, a crash, a restart of the server, a full disk.
 */
import { aiNoteForVideo, footprintShape, isId, makeId, type ApiError, type ExportAck, type ExportFormat, type ExportLeft, type ExportRequest, type Job, type StartExportBody } from '@cutroom/core';
import { appendFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import type { RawData, WebSocket } from 'ws';
import { z } from 'zod';
import { addComment } from './comment';
import { ServerError, type JobContext } from './contracts';
import { notFound, toApiError } from './errors';
import type { EventHub } from './events';
import { fromUs, type Ffmpeg } from './ffmpeg';
import { exists, moveInto, moveWhole, readJson, receive, safeName, tempPath, writeAtomic } from './files';
import { isFinished, type JobQueue } from './jobs';
import type { Paths } from './paths';
import { bytesPerFrame, chapterNotes, frameRate, hasPicture, holdsChapters, recipe, seconds, type Recipe } from './recipes';
import { overtaken, Stretches } from './stretches';

/** How long an export without an order waits for a browser that is not connected. Mixing the sound of a long film takes minutes. */
const AWAY_MS = 10 * 60_000;
/** How long one with an order waits for somebody to carry on with it. */
const KEEP_IDLE_MS = 14 * 86_400_000;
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
export const beside = (fileName: string, part: keyof typeof BESIDE): string => fileName.replace(/\.\w+$/, BESIDE[part].ending);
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
  chapters: z.array(z.object({ start: z.number().min(0), title: z.string().min(1).max(300) })).max(1000).optional(),
  notes: z.object({
    title: z.string().max(300), show: z.string().max(300).optional(), by: z.string().max(300).optional(), number: whole(1, 99_999).optional(), season: whole(1, 999).optional(), about: z.string().max(10_000).optional(),
  }).optional(),
  madeWithAi: z.enum(['all', 'part']).optional(),
  footprint: footprintShape.optional(),
});

const invalid = (message: string, hint?: string): ServerError => new ServerError('invalid', message, hint, 422);

/** Finds out before the first frame is drawn what could only go wrong after the last one. */
function check(body: unknown): ExportRequest {
  const request = requestShape.parse(body) as ExportRequest;
  const { format, codec, transport, width, height, frames } = request;
  if (codec && !CODECS[format]?.includes(codec)) throw invalid(`${format.toUpperCase()} files cannot hold ${codec}.`);
  if (request.notes && format !== 'mp3') throw invalid(`${format.toUpperCase()} files have no place for the title, the show and the like.`, 'Export an MP3.');
  if (!hasPicture(request)) {
    if (!request.hasAudio) throw invalid('There is no sound to export.', 'Add music or speech, or export a video.');
    if (request.cover && format !== 'mp3') throw invalid(`${format.toUpperCase()} files have no place for a cover.`, 'Export an MP3.');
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

interface Saved {
  request: ExportRequest;
  /** Only with an order: where its work lies inside "exporting", and what its files will be called. */
  work?: { folder: string; names: Names };
}

/** The folder of a project in which exports are written, and what lies in that of one export. */
const WORK = 'exporting';
const [ORDER, SOUND, COVER, HAND, CHAPTERS] = ['order.json', 'sound.wav', 'cover.jpg', 'hand.txt', 'chapters.txt'];

/** One export on its way from the browser to the disk. */
class Session {
  readonly stop = new AbortController();
  onChange: () => void = () => {};
  private sound = false;
  private cover = false;
  private readonly picture: Stretches | null;
  /** Who drew what there is of the picture. */
  private hand = '';
  /** Where the last window began, and how many in a row have begun there. */
  private begun = { at: -1, times: 0 };
  /** Messages that have arrived and are not written yet. */
  private waiting = 0;
  /** The window that sends the frames. No other may as long as it is there. */
  private socket: WebSocket | undefined;
  private uploads = 0;
  private asked = false;
  /** One after the other: writing the frames, and beginning and ending with a window. */
  private work: Promise<unknown> = Promise.resolve();
  private timer: NodeJS.Timeout | undefined;
  private changed: () => void = () => {};

  /** `lasting`: another window may carry on with it. */
  constructor(readonly request: ExportRequest, private readonly plan: Recipe, readonly folder: string, public lasting: boolean, ffmpeg: Ffmpeg, version: string) {
    this.picture = plan.picture && new Stretches({ ...plan.picture, version, folder, frames: request.frames, rate: frameRate(request) }, ffmpeg, this.stop.signal, (error) => this.fail(error));
    this.stop.signal.addEventListener('abort', () => this.hangUp(toApiError(this.stop.signal.reason)), { once: true });
    this.watch();
  }

  /** Finds what had arrived before the server was started again. */
  async recall(): Promise<void> {
    await this.picture?.recall();
    this.hand = await readFile(join(this.folder, HAND), 'utf8').catch(() => '');
    [this.sound, this.cover] = await Promise.all([SOUND, COVER].map((name) => exists(join(this.folder, name))) as [Promise<boolean>, Promise<boolean>]);
  }

  /** Forgets it again. */
  async clear(): Promise<void> {
    await this.picture?.goOn(0);
    [this.sound, this.cover] = [false, false];
    for (const name of [SOUND, COVER]) await rm(join(this.folder, name), { force: true });
  }

  /** Frames that are written, or on their way there. */
  get frames(): number {
    return this.picture?.taken ?? this.request.frames;
  }

  /** Nobody is drawing it, and there is something left to draw or to send. */
  get idle(): boolean {
    return this.lasting && !this.socket && !this.ready;
  }

  /** What a window with this hand does not have to do again. */
  async arrived(hand: string): Promise<Omit<ExportLeft, 'job' | 'request' | 'order'>> {
    await this.work;
    await this.picture?.settled();
    const kept = !this.picture ? this.request.frames : this.goesWith(hand) ? this.picture.kept : 0;
    return { kept, tries: kept === this.begun.at ? this.begun.times : 0, sound: this.sound, cover: this.cover };
  }

  fail(error: unknown): void {
    this.stop.abort(error);
  }

  /** Resolves when the browser has sent everything. One without an order also has to ask for the file. */
  async everything(): Promise<void> {
    const { signal } = this.stop;
    const aborted = new Promise<never>((_, reject) => {
      if (signal.aborted) reject(signal.reason);
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
    aborted.catch(() => {});
    while (!this.ready) await Promise.race([new Promise<void>((next) => (this.changed = next)), aborted]);
    await Promise.race([this.picture?.settled(), aborted]);
    signal.throwIfAborted();
    if (this.request.hasAudio && !this.sound) throw new ServerError('incomplete', 'The sound of this export did not arrive.', 'Start the export again.', 422);
    if (this.request.cover && !this.cover) throw new ServerError('incomplete', 'The cover of this export did not arrive.', 'Start the export again.', 422);
  }

  /** The runs that make the file. */
  async runs(out: string): Promise<string[][]> {
    const { request, folder } = this;
    const chapters = holdsChapters(request) ? join(folder, CHAPTERS) : null;
    if (chapters) await writeAtomic(chapters, chapterNotes(request.chapters!, seconds(request)));
    const cover = request.cover && !hasPicture(request) ? join(folder, COVER) : null;
    return this.plan.finish({ picture: this.picture ? await this.picture.list() : '', sound: request.hasAudio ? join(folder, SOUND) : null, chapters, cover, folder, out });
  }

  /** Lets a window send the frames from this one on. */
  async connect(socket: WebSocket, from: number, hand: string): Promise<void> {
    await this.work;
    this.stop.signal.throwIfAborted();
    if (this.socket) throw new ServerError('conflict', 'Another window is already sending the frames of this export.', 'Start a new export.', 409);
    this.socket = socket;
    const begun = this.begin(from, hand);
    this.work = begun.catch(() => {});
    await begun.catch((error) => {
      this.socket = undefined;
      throw error;
    });
    socket.on('message', (data: RawData, binary: boolean) => {
      if (++this.waiting >= MAX_WAITING) socket.pause();
      this.next(async () => {
        if (!this.stop.signal.aborted) await this.take(data as Buffer, binary);
        this.waiting--;
        if (this.waiting < MAX_WAITING && socket.isPaused) socket.resume();
        this.watch();
      });
    });
    socket.on('error', () => {}); // followed by "close"
    const gone = () => this.next(() => this.left(socket));
    socket.on('close', gone);
    if (socket.readyState === socket.CLOSED) gone();
    this.answer({ received: from });
    this.watch();
    this.onChange();
  }

  /** Stores the sound. Sending it again replaces it. */
  async listen(body: Readable): Promise<void> {
    if (!this.request.hasAudio) throw invalid('This export has no sound.');
    await this.keep(body, SOUND, () => (this.sound = true));
  }

  /** Stores the cover, which is a finished picture. */
  async show(body: Readable): Promise<void> {
    if (!this.request.cover) throw invalid('This export has no cover.');
    await this.keep(body, COVER, () => (this.cover = true));
  }

  private async keep(body: Readable, name: string, arrived: () => void): Promise<void> {
    const path = join(this.folder, name);
    const temp = tempPath(path);
    this.uploads++;
    this.watch();
    try {
      await receive(body, temp, this.stop.signal);
      await moveWhole(temp, path);
      arrived();
    } finally {
      this.uploads--;
      this.watch();
      this.changed();
      await rm(temp, { force: true });
    }
  }

  finish(): void {
    this.asked = true;
    this.watch();
    this.changed();
  }

  /** Lets go of the window. Resolves when nothing writes into the folder any more. */
  async dispose(): Promise<void> {
    this.onChange = () => {};
    clearTimeout(this.timer);
    this.socket?.close(1000);
    await this.work;
    await this.picture?.leave();
  }

  /** Whether this hand may go on where the last one stopped. Of a picture that has all of its frames there is nothing left to draw. */
  private goesWith(hand: string): boolean {
    return this.complete || hand === this.hand;
  }

  private async begin(from: number, hand: string): Promise<void> {
    if (from && !this.goesWith(hand)) throw overtaken();
    await this.picture?.goOn(from);
    // Only now that nothing of another hand is left.
    if (!from && hand !== this.hand) await writeAtomic(join(this.folder, HAND), (this.hand = hand));
    this.begun = { at: from, times: from === this.begun.at ? this.begun.times + 1 : 1 };
  }

  private next(step: () => Promise<void>): void {
    this.work = this.work.then(step).catch((error) => this.fail(error));
  }

  private get complete(): boolean {
    return !this.picture || this.picture.complete;
  }

  private get ready(): boolean {
    const { hasAudio, cover } = this.request;
    return this.complete && !this.uploads && (this.asked || (this.lasting && (!hasAudio || this.sound) && (!cover || this.cover)));
  }

  /** Writes one message and answers it. The answer waits for the encoder, which is what keeps memory flat. */
  private async take(data: Buffer, binary: boolean): Promise<void> {
    const { request, picture } = this;
    if (!picture) throw invalid('This export has no picture.');
    if (!binary) throw invalid('Frames have to be sent as binary messages.');
    if (picture.complete) throw invalid(`More frames arrived than the ${request.frames} that were announced.`);
    if (request.transport === 'h264') {
      if (buildsOnLater(data)) throw new ServerError('unsupported', 'This browser encodes the frames in an order that cannot be put into a file here.', 'Export from Chrome or Edge, or install a full build of ffmpeg so that Cutroom does the encoding. "npm run doctor" shows how.', 422);
    } else if (data.length !== bytesPerFrame(request)) throw invalid(`Frame ${picture.taken + 1} has ${data.length} bytes instead of ${bytesPerFrame(request)}.`);
    await picture.write(data);
    this.answer({ received: picture.taken });
    this.onChange();
    if (picture.complete) this.changed();
  }

  private async left(socket: WebSocket): Promise<void> {
    if (this.socket !== socket) return;
    if (!this.complete) {
      if (!this.lasting) this.fail(this.asked ? this.short() : new ServerError('interrupted', 'The window that was drawing the frames was closed or reloaded before the export was done.', 'Start the export again and keep the window open.', 422));
      await this.picture?.leave();
      this.asked = false;
    }
    this.socket = undefined;
    this.watch();
    this.onChange();
  }

  private short(): ServerError {
    return incomplete(this.frames, this.request.frames);
  }

  /** Gives up when nobody is there any more. */
  private watch(): void {
    clearTimeout(this.timer);
    if (this.stop.signal.aborted || this.uploads || this.waiting || this.ready) return;
    if (this.asked) this.timer = setTimeout(() => this.fail(this.short()), GRACE_MS);
    else if (!this.lasting && !this.socket) this.timer = setTimeout(() => this.fail(new ServerError('interrupted', 'The browser stopped sending this export.', 'Keep the window open, and start the export again.', 422)), AWAY_MS).unref();
  }

  private answer(ack: ExportAck): void {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(ack));
  }

  private hangUp(error: ApiError): void {
    clearTimeout(this.timer);
    this.answer({ received: this.frames, error });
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
  private readonly sessions = new Map<string, Promise<Session>>();
  /** Where the unfinished ones lie, and the names their files will have. */
  private readonly works = new Map<string, { projectId: string; folder: string; names: Names }>();
  /** File names given to exports that are not finished. */
  private readonly promised = new Set<string>();
  private found = () => {};
  /** Windows may ask before the server has looked for what it left behind. */
  private readonly looked = new Promise<void>((done) => (this.found = done));

  constructor(private readonly paths: Paths, private readonly queue: JobQueue, private readonly ffmpeg: Ffmpeg, private readonly events: EventHub) {
    queue.register<Saved>('export', {
      concurrency: 1000,
      onRestart: (_job, { work }) => (work ? 'resume' : 'fail'),
      run: (context) => this.run(context),
    });
    events.subscribe((event) => {
      const gone = event.type === 'job-removed' ? event.jobId : event.type === 'job' && isFinished(event.job.status) ? event.job.id : undefined;
      if (gone && this.works.has(gone)) void this.end(gone).catch((error) => console.error('Cleaning up after an export failed:', error));
    });
  }

  /** Before the queues start: finds the exports that somebody can carry on with, and removes what is left of all others. */
  async recall(): Promise<void> {
    const wanted = new Set<string>();
    for (const job of this.queue.list()) {
      const work = job.kind === 'export' ? this.queue.state<Saved>(job.id)?.work : undefined;
      if (!work || !isId(work.folder, 'job') || !(job.idle || !isFinished(job.status))) continue;
      const folder = this.paths.project(job.projectId, WORK, work.folder);
      wanted.add(folder);
      this.works.set(job.id, { projectId: job.projectId, folder, names: work.names });
      for (const key of keysOf(job.projectId, work.names)) this.promised.add(key);
    }
    for (const projectId of await readdir(this.paths.projects)) {
      const root = join(this.paths.projects, projectId, WORK);
      const there = (await readdir(root).catch(() => [])).map((name) => join(root, name));
      const over = there.some((path) => wanted.has(path)) ? there.filter((path) => !wanted.has(path)) : [root];
      for (const path of over) await rm(path, { recursive: true, force: true });
    }
    this.found();
  }

  /** Gives up what nobody has carried on with for two weeks. */
  async tidy(): Promise<void> {
    for (const [jobId, { folder }] of this.works) {
      const job = this.queue.get(jobId);
      if (!job?.idle || Date.now() - (await lastTouched(folder)) < KEEP_IDLE_MS) continue;
      if (isFinished(job.status)) {
        await this.queue.dismiss(jobId);
        continue;
      }
      const session = await this.session(jobId);
      session.lasting = false;
      session.fail(new ServerError('interrupted', 'Nobody carried on with this export for two weeks, so what was drawn of it was removed.', 'Start it again.', 422));
    }
  }

  async start(projectId: string, body: unknown): Promise<Job> {
    const request = check(body);
    const { order } = body as StartExportBody;
    if (!(await exists(this.paths.project(projectId)))) throw notFound('That project');
    const begin = await this.prepare(request);
    const names = await this.promise(projectId, request);
    const work = { folder: makeId('job'), names };
    const folder = this.paths.project(projectId, WORK, work.folder);
    try {
      await mkdir(folder, { recursive: true });
      if (order) await writeAtomic(join(folder, ORDER), JSON.stringify(order));
      const job = await this.queue.start<Saved>({ projectId, kind: 'export', title: `Exporting "${names.file}"`, fileName: names.file, sequenceId: request.sequenceId }, { request, ...(order ? { work } : {}) });
      // At once, because the job begins as soon as it has been written to disk.
      this.works.set(job.id, { projectId, folder, names });
      this.sessions.set(job.id, Promise.resolve(begin(folder, Boolean(order))));
      return job;
    } catch (error) {
      this.release(projectId, names);
      await rm(folder, { recursive: true, force: true });
      throw error;
    }
  }

  /** What a window needs to go on with an export that has an order. One that had failed runs again. */
  async carryOn(jobId: string, hand = ''): Promise<ExportLeft> {
    const job = this.queue.get(jobId);
    const request = this.queue.state<Saved>(jobId)?.request;
    if (job?.kind !== 'export' || !request) throw notFound('That export', 'Start it again.');
    if (job.status === 'done') return { job, request, order: null, kept: request.frames, tries: 0, sound: true, cover: true };
    if (job.status === 'failed' && job.idle) await this.queue.retry(jobId);
    const session = await this.session(jobId);
    const order = await readJson<unknown>(join(session.folder, ORDER));
    if (!order) throw new ServerError('conflict', 'Another window cannot carry on with this export.', 'Start it again.', 409);
    const arrived = await session.arrived(hand);
    return { job: this.queue.get(jobId) ?? job, request, order, ...arrived };
  }

  /** `from` is the number of the first frame that will come. */
  async frames(jobId: string, socket: WebSocket, from: number, hand: string): Promise<void> {
    // Nobody listens yet, and what comes in the meantime would be lost.
    socket.pause();
    try {
      await (await this.session(jobId)).connect(socket, from, hand);
    } catch (error) {
      refuse(socket, error);
    } finally {
      socket.resume();
    }
  }

  async audio(jobId: string, body: Readable): Promise<void> {
    await (await this.session(jobId)).listen(body);
  }

  async cover(jobId: string, body: Readable): Promise<void> {
    await (await this.session(jobId)).show(body);
  }

  /** Answers when the file is there. Throws the reason when it could not be made. */
  async finish(jobId: string): Promise<Job> {
    const session = await this.sessions.get(jobId);
    const known = this.queue.get(jobId);
    if (known?.kind === 'export' && isFinished(known.status)) return result(known);
    const running = session ?? (await this.session(jobId));
    const ended = this.ended(jobId);
    running.finish();
    return result(await ended);
  }

  /** The window that drew it could not go on. Its reason stands with the export, and what has arrived stays for whoever carries on. */
  async giveUp(jobId: string, { message, hint }: { message: string; hint?: string | undefined }): Promise<Job> {
    const session = await this.session(jobId);
    const ended = this.ended(jobId);
    session.fail(new ServerError('browser', message, hint, 422));
    return ended;
  }

  /** Finished exports whose files are still there, newest first. */
  list(projectId: string): Promise<Job[]> {
    return this.queue.files(projectId, 'export');
  }

  /** The finished file, or the captions or the cover that were written beside it. */
  async file(jobId: string, part: 'file' | keyof typeof BESIDE = 'file'): Promise<{ path: string; name: string; mime: string }> {
    const job = this.queue.get(jobId);
    if (!job || job.kind !== 'export') throw notFound('That export');
    if (job.status !== 'done') throw new ServerError('conflict', 'That export is not finished.', undefined, 409);
    const name = part === 'file' ? job.fileName! : beside(job.fileName!, part);
    const path = this.paths.project(job.projectId, 'exports', name);
    if (!(await exists(path))) throw notFound(`"${name}"`, 'It may have been moved or deleted. Export it again.');
    return { path, name, mime: part === 'file' ? EXPORT_TYPES[name.split('.').at(-1) as ExportFormat] : BESIDE[part].mime };
  }

  // -------------------------------------------------------------------------------------------------------------------

  private ended(jobId: string): Promise<Job> {
    return new Promise((resolve) => {
      const leave = this.events.subscribe((event) => {
        if (event.type !== 'job' || event.job.id !== jobId || !isFinished(event.job.status)) return;
        leave();
        resolve(event.job);
      });
    });
  }

  private async run({ job, signal, progress, idle }: JobContext<Saved>): Promise<Partial<Job>> {
    const session = await this.session(job.id);
    const { request, folder } = session;
    const onAbort = () => session.fail(signal.reason);
    if (signal.aborted) onAbort();
    signal.addEventListener('abort', onAbort, { once: true });
    const waiting = hasPicture(request) ? 'Waiting for the first frame' : 'Waiting for the sound';
    session.onChange = () => {
      progress(hasPicture(request) ? (session.frames / request.frames) * FRAMES_SHARE : 0, hasPicture(request) && session.frames ? `${session.frames} of ${request.frames} frames` : waiting);
      idle(session.idle);
    };
    // Some may have come while the job was still being written to disk.
    session.onChange();
    try {
      await session.everything();
      session.onChange = () => {};
      idle(false);
      const exports = this.paths.project(job.projectId, 'exports');
      const out = join(folder, `final.${request.format}`);
      progress(FRAMES_SHARE, request.format === 'gif' ? 'Choosing the best colours' : 'Putting everything together');
      const runs = await session.runs(out);
      const length = seconds(request);
      for (const [i, args] of runs.entries()) {
        await this.ffmpeg.run(args, { signal: session.stop.signal, onTime: (t) => progress(FRAMES_SHARE + (1 - FRAMES_SHARE) * Math.min(1, (i + Math.min(1, t / length)) / runs.length)) });
      }
      if (request.madeWithAi && ['mp4', 'mov'].includes(request.format)) await appendFile(out, aiNoteForVideo(request.madeWithAi));
      if (request.notes?.about) await addComment(out, request.notes.about);
      await this.inspect(out, request).catch(async (error) => {
        // Put together once more it would be wrong once more.
        await session.clear();
        throw error;
      });
      signal.throwIfAborted();
      await mkdir(exports, { recursive: true });
      const names = await this.settle(job.id, request);
      if (names.subtitles) await writeAtomic(join(exports, names.subtitles), request.subtitles!);
      if (names.cover) await moveInto(join(folder, COVER), join(exports, names.cover));
      const { size } = await stat(out);
      await moveInto(out, join(exports, names.file));
      return { fileName: names.file, sizeBytes: size, downloadUrl: `/api/exports/${job.id}/file`, title: names.file, ...(holdsChapters(request) ? { chapters: request.chapters! } : {}) };
    } catch (error) {
      session.fail(error);
      idle(session.lasting);
      throw error;
    } finally {
      signal.removeEventListener('abort', onAbort);
      await session.dispose();
      this.sessions.delete(job.id);
    }
  }

  /** The export is done, has failed, or was cancelled, maybe before it could begin. Only a failed one can still be carried on with. */
  private async end(jobId: string): Promise<void> {
    const { projectId, folder, names } = this.works.get(jobId)!;
    if (this.queue.get(jobId)?.idle) return;
    this.works.delete(jobId);
    const session = await this.sessions.get(jobId);
    this.sessions.delete(jobId);
    session?.fail(new ServerError('cancelled', 'This export was cancelled.'));
    await session?.dispose();
    this.release(projectId, names);
    await rm(folder, { recursive: true, force: true });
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
    if (hasPicture(request) && picture?.duration) isLong('The picture of the finished file', Number(picture.duration), 0.02 + frame);
  }

  /** An export that is not finished, also when it was begun before the server was started again. */
  private session(jobId: string): Promise<Session> {
    let session = this.sessions.get(jobId);
    if (!session) {
      session = this.reopen(jobId);
      this.sessions.set(jobId, session);
      session.catch(() => this.sessions.delete(jobId));
    }
    return session;
  }

  private async reopen(jobId: string): Promise<Session> {
    await this.looked;
    const job = this.queue.get(jobId);
    const saved = this.queue.state<Saved>(jobId);
    if (job?.kind !== 'export' || !saved) throw notFound('That export', 'Start it again.');
    if (job.error) throw new ServerError(job.error.code, job.error.message, job.error.hint, 409);
    if (isFinished(job.status)) throw new ServerError('conflict', job.status === 'cancelled' ? 'This export was cancelled.' : 'This export is already finished.', undefined, 409);
    const folder = saved.work && this.works.get(jobId)?.folder;
    if (!folder || !(await exists(folder))) throw new ServerError('interrupted', 'What had been drawn of this export is no longer there, so nobody can carry on with it.', 'Export it once more.', 422);
    const session = (await this.prepare(saved.request))(folder, true);
    await session.recall();
    return session;
  }

  /** Finds out how it is written here, or why this computer cannot. */
  private async prepare(request: ExportRequest): Promise<(folder: string, lasting: boolean) => Session> {
    const info = await this.ffmpeg.info();
    if (!info) await this.ffmpeg.run([]); // says how to install it
    const plan = recipe(request, info!);
    for (const [encoder, name] of Object.entries(plan.needs)) {
      if (!info!.encoders.has(encoder)) throw new ServerError('unsupported', `The ffmpeg on this computer cannot write ${name}.`, 'Choose another format, or install a full build of ffmpeg. "npm run doctor" shows how.', 422);
    }
    return (folder, lasting) => new Session(request, plan, folder, lasting, this.ffmpeg, info!.version);
  }

  /** The names that were promised, or others: an export may have waited for days, and somebody may have put a file there under its name. */
  private async settle(jobId: string, request: ExportRequest): Promise<Names> {
    const work = this.works.get(jobId)!;
    const { projectId, names } = work;
    if (await this.areFree(projectId, names)) return names;
    work.names = await this.promise(projectId, request);
    this.release(projectId, names);
    return work.names;
  }

  private async areFree(projectId: string, names: Names): Promise<boolean> {
    const there = await Promise.all(filesOf(names).map((file) => exists(this.paths.project(projectId, 'exports', file))));
    return !there.some(Boolean);
  }

  /** "Ad.mp4", then "Ad 2.mp4"… The captions and the cover get the same name, so all of them must be free. */
  private async promise(projectId: string, { name, format, subtitles, ...request }: ExportRequest): Promise<Names> {
    // That of a sound file lies inside of it.
    const cover = request.cover && hasPicture({ format });
    const stem = safeName(name.replace(new RegExp(`\\.${format}$`, 'i'), ''));
    for (let n = 1; ; n++) {
      const title = n > 1 ? `${stem} ${n}` : stem;
      const names = { file: `${title}.${format}`, subtitles: subtitles?.trim() ? `${title}.srt` : null, cover: cover ? `${title}.jpg` : null };
      const keys = keysOf(projectId, names);
      if (keys.some((key) => this.promised.has(key))) continue;
      keys.forEach((key) => this.promised.add(key));
      if (await this.areFree(projectId, names)) return names;
      this.release(projectId, names);
    }
  }

  private release(projectId: string, names: Names): void {
    for (const key of keysOf(projectId, names)) this.promised.delete(key);
  }
}

const filesOf = ({ file, subtitles, cover }: Names): string[] => [file, subtitles, cover].filter((name) => name !== null);
const keysOf = (projectId: string, names: Names): string[] => filesOf(names).map((file) => `${projectId}/${file.toLowerCase()}`);

/** When something in the folder was written last. 0 when it is gone. */
async function lastTouched(folder: string): Promise<number> {
  const names = await readdir(folder).catch(() => []);
  return Math.max(0, ...(await Promise.all(names.map((name) => stat(join(folder, name)).then(({ mtimeMs }) => mtimeMs, () => 0)))));
}

function result(job: Job): Job {
  if (job.status === 'done') return job;
  const { code, message, hint } = job.error ?? { code: 'cancelled', message: 'This export was cancelled.' };
  throw new ServerError(code, message, hint, 409);
}

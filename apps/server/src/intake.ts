/** The ways media gets into a project: uploads, folders, links to files on this computer, addresses on the web and cut-outs. */
import { clockTime, fileStem, foreignFolder, isId, makeAsset, makeId, rawTwins, TIMELINE_FILES, timelineFormat, timelineName, TWIN_LEFT, type Asset, type AssetRole, type Bin, type Capability, type Cue, type FilesThere, type ImportResult, type LayerPlace, type LookBody, type MediaRights, type TimelineFile, type TranscriptWord } from '@cutroom/core';
import { mkdir, readdir, readFile, realpath, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join } from 'node:path';
import type { Readable } from 'node:stream';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { estimateWords } from './ai/words';
import { ServerError, type SafeFetch } from './contracts';
import type { Converter } from './convert';
import { toServerError } from './errors';
import { linkOrCopy, moveInto, receive, tempPath } from './files';
import { describe, settle, type Importer } from './importer';
import type { JobQueue } from './jobs';
import type { AssetRecord, Library } from './library';
import type { MediaService } from './media';
import type { Paths } from './paths';
import { measure, probe } from './probe';
import type { Projects } from './projects';
import { openLink } from './sharing';
import { decodeText, readTranscript, sniff } from './sniff';

export interface Arrival {
  name: string;
  /** Folder path inside a dropped folder, without the file name. */
  path?: string;
  role?: AssetRole;
  binId?: string | null;
  /** What is known about a picture that comes out of another file of the project. */
  layer?: LayerPlace;
  rights?: MediaRights;
  /** The picture of the project that it was cut out of in the browser, and how. */
  cutOut?: MadeBy & { of: string };
}

type Response = Awaited<ReturnType<SafeFetch>>;

const MAX_NAME = 200;
const MAX_LINKED = 5_000;
const MAX_DEPTH = 8;
const AT_ONCE = 4;
/** A subtitle file is small and often arrives before the video it belongs to. */
const SUBTITLES_WAIT_MS = 1_500;
const SUBTITLES_KEEP_MS = 10 * 60_000;
const MAX_TIMELINES = 20;
const MAX_TIMELINE_BYTES = 120e6;
/** How long to look where another program had files, and how long to look through a folder. */
const PLACES_MS = 5_000;
const FOLDER_MS = 20_000;
/** Addresses of other computers. Asking for a file there signs in at whatever machine a stranger wrote into a timeline. */
const ELSEWHERE = /^(\\\\|\/\/|\/net\/)/;

const SYSTEM_FILE = /^(\.DS_Store|\._.*|Thumbs\.db|ehthumbs\.db|desktop\.ini|Icon\r|\.localized|\.directory)$/i;
/** What a Mac leaves in the place of a file that is only in iCloud: ".IMG_0001.MOV.icloud". */
const IN_CLOUD = /^\.(.+)\.icloud$/i;
const UNFINISHED = /^(~\$|\.~lock)|\.(tmp|part|partial|crdownload|download|opdownload)$/i;

/** Why a file is left out without even looking inside. */
function junk(name: string, path = ''): string | null {
  if (SYSTEM_FILE.test(name)) return 'This is a file the system keeps for itself, not media.';
  if (IN_CLOUD.test(name)) return 'This file is only in iCloud. Show it in the Finder, press the cloud beside it, and bring it in when it is downloaded.';
  if (UNFINISHED.test(name)) return 'This is an unfinished or temporary file.';
  if (name.startsWith('.') || path.split(/[\\/]/).some((part) => /^\.[^./]/.test(part))) return 'This is a hidden file.';
  return null;
}

/** The name without folders and control characters, and short enough to be shown. */
function tidyName(name: string): string {
  const clean = (name.split(/[\\/]/).at(-1) ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  const ending = clean.length > MAX_NAME ? extname(clean).slice(0, 10) : '';
  // An emoji takes two places and must not be cut in half.
  return clean.slice(0, MAX_NAME - ending.length).replace(/[\ud800-\udbff]$/, '').trim() + ending || 'Untitled';
}
const stem = (name: string): string => tidyName(name).slice(0, -extname(tidyName(name)).length || undefined).toLowerCase();
const only = (assets: Asset[], bins: Bin[] = []): ImportResult => ({ assets, bins, skipped: [] });
const skip = (name: string, reason: string): ImportResult => ({ assets: [], bins: [], skipped: [{ name, reason }] });

/** Seconds of a film. */
interface Part {
  from: number;
  to: number;
}
/** What made a cut-out in the browser, and what somebody clicked on for it. */
interface MadeBy {
  model?: string | undefined;
  points?: string | undefined;
}
/** How a cut-out remembers what it was made from, so that it is known as one of that. */
const madeHere = (capability: Capability, of: string, { model = 'background removal in the browser', points }: MadeBy, part?: Part): NonNullable<Asset['ai']> =>
  ({ provider: 'local', model, capability, ...(part || points ? { params: { ...part, ...(points ? { points } : {}) } } : {}), sourceAssetIds: [of] });

export class Intake {
  /** Bins made for folders. Several files of one folder arrive before the browser has saved the first bin. */
  private readonly made = new Map<string, Map<string, Bin>>();
  private readonly arriving = new Set<{ projectId: string; stem: string; done: Promise<unknown> }>();
  private readonly subtitles = new Set<{ projectId: string; stem: string; cues: Cue[] }>();
  /** Downloads whose answer has begun, on their way from the request to the job. */
  private readonly begun = new Map<string, { response: Response; stop: AbortController }>();

  constructor(
    private readonly paths: Paths, private readonly library: Library, private readonly projects: Projects, private readonly media: MediaService,
    private readonly importer: Importer, private readonly convert: Converter, private readonly queue: JobQueue,
  ) {
    importer.redownload = (projectId, record) => this.queueDownload(projectId, record.asset, record.url!);
    queue.register<{ url: string }>('download', {
      concurrency: 3,
      onRestart: () => 'resume',
      run: ({ job, state, signal, progress }) => this.download(job.projectId, job.assetId!, state.url, signal, progress),
    });
  }

  async upload(projectId: string, body: Readable, arrival: Arrival): Promise<ImportResult> {
    const name = tidyName(arrival.name);
    const reason = junk(name, arrival.path);
    if (reason) return skip(name, reason);
    const temp = await this.incoming(projectId);
    const work = (async () => {
      try {
        await receive(body, temp);
        return await this.take(projectId, temp, { ...arrival, name });
      } finally {
        await rm(temp, { force: true });
      }
    })();
    const entry = { projectId, stem: stem(name), done: work.catch(() => {}) };
    if (!isSubtitleName(name)) this.arriving.add(entry);
    return work.finally(() => this.arriving.delete(entry));
  }

  /** Links a file, or everything in a folder. The files are only ever read; what is made from them goes into the project, there into a folder called `into`. */
  async link(projectId: string, typed: string, into = ''): Promise<ImportResult> {
    await this.library.all(projectId);
    const start = await findPath(typed);
    const info = await stat(start).catch(() => null);
    if (!info) throw new ServerError('not_found', `There is nothing at ${start}.`, 'Check the path. You can drag a file into a terminal window to see its full path.', 404);
    const foreign = info.isDirectory() && foreignFolder(basename(start));
    if (foreign) return skip(tidyName(basename(start)), foreign);
    const skipped: ImportResult['skipped'] = [];
    const found = info.isDirectory() ? await walk(start, basename(start), skipped) : [{ path: start, folder: '' }];
    const timelines = new Map<string, TimelineFile>();
    const files: typeof found = [];
    for (const file of found) {
      const many = timelines.size >= MAX_TIMELINES && TIMELINE_FILES.test(file.path);
      const timeline = many ? null : await timelineAt(file.path);
      if (timeline) timelines.set(file.path, timeline);
      else if (many) skipped.push({ name: tidyName(basename(file.path)), reason: `Only the first ${MAX_TIMELINES} timelines of a folder are opened at once.` });
      else files.push(file);
    }
    const twins = rawTwins(files.map(({ path }) => path));
    for (const path of twins) skipped.push({ name: tidyName(basename(path)), reason: TWIN_LEFT });
    const linked = new Set([...(await this.library.all(projectId)).values()].flatMap((r) => (r.linked && !r.trashedAt ? [r.linked.path] : [])));
    const results: ImportResult[] = [];
    // Subtitles last, when the media they belong to is there.
    const order = [...files.filter((f) => !isSubtitleName(f.path) && !twins.has(f.path)), ...files.filter((f) => isSubtitleName(f.path))];
    let next = 0;
    const worker = async () => {
      for (let file = order[next++]; file; file = order[next++]) {
        const name = tidyName(basename(file.path));
        if (linked.has(file.path)) results.push(skip(name, 'It is already in this project.'));
        else results.push(await this.take(projectId, file.path, { name, path: [into, file.folder].filter(Boolean).join('/') }, true));
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
    const bins = new Map(results.flatMap((r) => r.bins).map((bin) => [bin.id, bin]));
    return { assets: results.flatMap((r) => r.assets), bins: [...bins.values()], skipped: [...skipped, ...results.flatMap((r) => r.skipped)], ...(timelines.size ? { timelines: [...timelines.values()] } : {}) };
  }

  /** Finds files that somebody misses: where another program had them, and by their names in a folder that a person chose. Nothing is opened. */
  async look({ paths = [], folder, names = [] }: LookBody): Promise<FilesThere> {
    const files: FilesThere['files'] = [];
    const add = (path: string): void => void files.push({ name: tidyName(basename(path)), path });
    // A drive that went away can take minutes to say so.
    const late = wait(PLACES_MS, null, { ref: false });
    for (const path of paths) {
      if (!isAbsolute(path) || ELSEWHERE.test(path)) continue;
      const there = await Promise.race([stat(path).then((s) => s.isFile(), () => false), late]);
      if (there === null) break;
      if (there) add(path);
    }
    if (!folder) return { files };
    const start = await findPath(folder);
    if (!(await stat(start).catch(() => null))?.isDirectory()) throw new ServerError('not_found', `There is no folder at ${start}.`, 'Check the path. You can drag a folder into a terminal window to see its full path.', 404);
    const wanted = new Set(names.map(fileStem));
    const until = Date.now() + FOLDER_MS;
    for (const { path } of await walk(start, basename(start), [], { wants: (name) => wanted.has(fileStem(name)), until })) add(path);
    return { files, ...(Date.now() > until ? { cutShort: true } : {}) };
  }

  async url(projectId: string, { url, name, role, binId }: { url: string } & Partial<Arrival>): Promise<ImportResult> {
    await this.library.all(projectId);
    const stop = new AbortController();
    const found = await openLink(url, (address) => this.media.request(address, undefined, stop.signal));
    if ('feed' in found) return { ...skip(found.feed.title, 'This is a podcast. Choose which of its episodes to bring in.'), feed: found.feed };
    const { file: response, type, url: address } = found;
    const title = tidyName(name || nameOf(response));
    const names = [title, nameOf(response)];
    const kind = /^(video|audio|image)\//.exec(type)?.[1] ?? (names.some((n) => /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(n)) ? 'image' : names.some((n) => /\.(mp3|wav|m4a|aac|flac|ogg)$/i.test(n)) ? 'audio' : 'video');
    const asset = await this.media.reserve(projectId, { kind: kind as Asset['kind'], name: title, binId: binId ?? null, ...(role ? { role } : {}) }, { url: address });
    this.begun.set(asset.id, { response, stop });
    await this.queueDownload(projectId, asset, address);
    return only([asset]);
  }

  /**
   * Makes a see-through copy of a video from a matte the browser worked out. The picture itself is shared, not copied. With only a part of it
   * cut out, the matte has one empty picture for everything before that part and one for the rest.
   */
  async cutout(projectId: string, assetId: string, body: Readable, name?: string, part?: Part, by?: MadeBy): Promise<ImportResult> {
    const source = await this.library.find(projectId, assetId);
    const { facts, asset } = source;
    if (!facts?.video || facts.kind !== 'video' || !source.files.proxy) throw new ServerError('conflict', `"${asset.name}" is not ready for this yet.`, 'Wait until its import has finished.', 409);
    const temp = await this.incoming(projectId);
    try {
      await receive(body, temp);
      const matte = await probe(this.convert.ffmpeg, temp).catch(() => null);
      if (matte?.video?.codec !== 'h264' || matte.video.pixels !== 'yuv420p') throw new ServerError('invalid', 'The cut-out did not arrive as a video that can be used.', 'Run the background removal again.', 422);
      const [made, wanted] = await Promise.all([measure(this.convert.ffmpeg, temp), this.media.file(projectId, assetId, 'proxy').then((path) => measure(this.convert.ffmpeg, path))]);
      if (part ? !made.frames || made.frames > wanted.frames + 2 : made.frames !== wanted.frames) throw new ServerError('invalid', `The cut-out has ${made.frames} frames, but the video has ${wanted.frames}.`, 'Run the background removal again.', 422);
      if (part && Math.abs(made.duration - wanted.duration) > 1) throw new ServerError('invalid', `The cut-out is ${made.duration.toFixed(1)} seconds long, but the video ${wanted.duration.toFixed(1)}.`, 'Run the background removal again.', 422);
      return only([await this.addCutout(projectId, source, temp, name, part, by)]);
    } finally {
      await rm(temp, { force: true });
    }
  }

  // -------------------------------------------------------------------------------------------------------------------

  private async addCutout(projectId: string, source: AssetRecord, matte: string, name?: string, part?: Part, by: MadeBy = {}): Promise<Asset> {
    const id = makeId('ast');
    const [from, to] = [this.library.folder(projectId, source.asset.id), this.library.folder(projectId, id)];
    await mkdir(to, { recursive: true });
    const { poster: _poster, matte: _matte, thumbs: _thumbs, ...shared } = source.files;
    for (const [file, stored] of Object.entries(shared)) if (file !== 'original' || !source.linked) await linkOrCopy(join(from, stored), join(to, stored));
    await moveInto(matte, join(to, 'matte.mp4'));
    const { asset } = source;
    const files = { ...shared, matte: 'matte.mp4', poster: 'poster.png', thumbs: 'thumbs.png' };
    const [proxy, clear] = [join(to, shared.proxy!), join(to, 'matte.mp4')];
    const [thumbs] = await Promise.all([
      this.convert.thumbs(proxy, source.facts!, join(to, 'thumbs.png'), {}, clear),
      this.convert.cutoutPoster(proxy, clear, part ? (part.from + part.to) / 2 : Math.min(1, asset.duration * 0.1), asset, join(to, 'poster.png')),
    ]);
    const { description: _description, hasTranscript: _hasTranscript, ...facts } = asset;
    return this.library.add(projectId, {
      ...source, files, clear: true, edition: 0,
      asset: {
        ...facts, id, name: tidyName(name || `${asset.name.replace(/\.[^.]+$/, '')} cut-out`), createdAt: Date.now(), hasAlpha: true, role: 'cutout', status: 'ready', thumbs,
        ai: madeHere('remove-video-background', asset.id, by, part),
      },
    });
  }

  /** Adds a file that is complete on disk. What cannot be used is reported, not thrown, so that the rest of a folder goes on. */
  async take(projectId: string, file: string, arrival: Arrival, linked = false): Promise<ImportResult> {
    const { name } = arrival;
    try {
      const found = await sniff(file, name);
      if (found.type === 'subtitles') return await this.takeSubtitles(projectId, name, found.cues);
      const facts = await this.media.identify(file, name);
      const bins = await this.binsFor(projectId, arrival);
      const info = await stat(file);
      const id = makeId('ast');
      const stored = `original.${facts.ext}`;
      const asset = makeAsset({
        kind: 'video', ...('audio' in facts ? describe(facts, info.size, { name }) : { ...facts.asset, sizeBytes: info.size }), id, name, status: 'processing',
        binId: bins.at(-1)?.id ?? arrival.binId ?? null, ...(arrival.role ? { role: arrival.role } : {}), ...(linked ? { linkedPath: file } : {}),
        ...(arrival.layer ? { layer: arrival.layer } : {}), ...(arrival.rights ? { rights: arrival.rights } : {}),
        ...(arrival.cutOut ? { ai: madeHere('remove-background', arrival.cutOut.of, arrival.cutOut) } : {}),
      });
      const record: AssetRecord = {
        asset, files: { original: stored }, edition: 0, bins, ...('audio' in facts ? { facts } : {}),
        ...(linked ? { linked: { path: file, sizeBytes: info.size, mtimeMs: Math.round(info.mtimeMs) } } : {}),
      };
      if (!('audio' in facts)) settle(record);
      if (!linked) {
        await mkdir(this.library.folder(projectId, id), { recursive: true });
        await moveInto(file, join(this.library.folder(projectId, id), stored));
      }
      await this.library.add(projectId, record);
      const started = await this.importer.start(projectId, id);
      return only([(await this.claimSubtitles(projectId, started)) ?? started], bins);
    } catch (error) {
      const { code, message, hint } = toServerError(error);
      if (!['unsupported', 'ffmpeg', 'timeout'].includes(code) && !(linked && code === 'no_access')) throw error;
      return skip(name, [message, hint].filter(Boolean).join(' '));
    }
  }

  /** Where a file can lie until it is taken in. */
  async incoming(projectId: string): Promise<string> {
    await this.library.all(projectId);
    const folder = this.paths.project(projectId, 'incoming');
    await mkdir(folder, { recursive: true });
    return tempPath(join(folder, makeId('ast')));
  }

  /** The chain of bins that matches a folder path, reusing the ones that are there. */
  private async binsFor(projectId: string, { path = '', binId = null }: Arrival): Promise<Bin[]> {
    const names = path.split(/[\\/]+/).map((part) => part.normalize('NFC').trim()).filter((part) => part && !/^\.+$/.test(part)).slice(0, MAX_DEPTH);
    if (!names.length) return [];
    const saved = await this.projects.bins(projectId);
    const made = this.made.get(projectId) ?? new Map<string, Bin>();
    this.made.set(projectId, made);
    const chain: Bin[] = [];
    let parentId = isId(binId, 'bin') ? binId : null;
    for (const name of names.map((n) => n.slice(0, 100))) {
      const key = JSON.stringify([parentId, name]);
      const fits = (bin: Bin | undefined) => bin?.name === name && bin.parentId === parentId;
      const remembered = made.get(key);
      const bin = Object.values(saved).find(fits) ?? (remembered && (!saved[remembered.id] || fits(saved[remembered.id])) ? remembered : { id: makeId('bin'), name, parentId });
      made.set(key, bin);
      chain.push(bin);
      parentId = bin.id;
    }
    return chain;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Subtitles

  private async takeSubtitles(projectId: string, name: string, cues: Cue[]): Promise<ImportResult> {
    // "talk.en.srt" belongs to "talk.mp4".
    const names = [stem(name), stem(stem(name))];
    const match = async () => {
      const media = [...(await this.library.all(projectId)).values()].filter((r) => !r.trashedAt && r.asset.hasAudio && names.includes(stem(r.asset.name)));
      return media.sort((a, b) => b.asset.createdAt - a.asset.createdAt)[0];
    };
    let media = await match();
    for (const end = Date.now() + SUBTITLES_WAIT_MS; !media && Date.now() < end; media = await match()) {
      const coming = [...this.arriving].find((a) => a.projectId === projectId && names.includes(a.stem));
      await (coming ? coming.done : wait(50));
    }
    if (media) return only([await this.keepWords(projectId, media.asset.id, cues)]);
    const waiting = { projectId, stem: names.at(-1)!, cues };
    this.subtitles.add(waiting);
    setTimeout(() => this.subtitles.delete(waiting), SUBTITLES_KEEP_MS).unref();
    return skip(name, `Subtitles are added to the video or sound file with the same name, and there is none called "${stem(name)}". Import that file next, or rename this one.`);
  }

  private async claimSubtitles(projectId: string, asset: Asset): Promise<Asset | null> {
    const found = asset.hasAudio && [...this.subtitles].find((s) => s.projectId === projectId && s.stem === stem(asset.name));
    if (!found) return null;
    this.subtitles.delete(found);
    return this.keepWords(projectId, asset.id, found.cues);
  }

  /** A transcript that somebody has already, for this recording, whatever the file is called. */
  async transcript(projectId: string, assetId: string, body: Readable): Promise<Asset> {
    const { asset: { name, duration } } = await this.library.find(projectId, assetId);
    const temp = await this.incoming(projectId);
    try {
      await receive(body, temp);
      const cues = await readTranscript(temp);
      const last = cues.at(-1)!.start;
      if (duration && last > duration + 1) throw new ServerError('unsupported', `This transcript goes on until ${clockTime(last, 0)}, but "${name}" ends at ${clockTime(duration, 0)}.`, 'It seems to belong to another recording, or to a longer version of this one.', 422);
      return await this.keepWords(projectId, assetId, cues);
    } finally {
      await rm(temp, { force: true });
    }
  }

  private keepWords(projectId: string, assetId: string, cues: Cue[]): Promise<Asset> {
    const words = cues.flatMap(({ text, start, end, speaker }): TranscriptWord[] =>
      estimateWords(text, end - start).map((w) => ({ ...w, start: start + w.start, end: start + w.end, ...(speaker ? { speaker } : {}) })));
    return this.media.setTranscript(projectId, assetId, { assetId, language: 'und', provider: 'file', words });
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Downloads

  private async queueDownload(projectId: string, asset: Asset, url: string): Promise<void> {
    await this.queue.start({ projectId, kind: 'download', title: `Downloading "${asset.name}"`, assetId: asset.id }, { url });
  }

  private async download(projectId: string, assetId: string, url: string, signal: AbortSignal, progress: (value: number | null, message?: string) => void): Promise<void> {
    const begun = this.begun.get(assetId);
    this.begun.delete(assetId);
    if (begun) signal.addEventListener('abort', () => begun.stop.abort(signal.reason), { once: true });
    const response = begun?.response ?? (await this.media.request(url, undefined, signal));
    const total = Number(response.headers.get('content-length')) || 0;
    const temp = await this.incoming(projectId);
    try {
      await this.media.download(response, temp, (bytes) => progress(total ? bytes / total : null, `${(bytes / 1e6).toFixed(1)}${total ? ` of ${(total / 1e6).toFixed(1)}` : ''} MB`));
      signal.throwIfAborted();
      await this.media.store(projectId, assetId, temp, {}, (await this.library.find(projectId, assetId)).asset.name);
    } finally {
      await rm(temp, { force: true });
    }
  }
}

const isSubtitleName = (name: string): boolean => /\.(srt|vtt)$/i.test(name);

/** Paths are pasted in every form: with quotes, with escaped spaces, as file:// address, or with ~ for the home folder. */
async function findPath(typed: string): Promise<string> {
  let path = typed.trim().replace(/^(["'])(.*)\1$/, '$2');
  if (/^file:\/\//i.test(path)) path = fileURLToPath(path);
  if (path === '~' || /^~[\\/]/.test(path)) path = join(homedir(), path.slice(1));
  if (!isAbsolute(path)) throw new ServerError('invalid', 'Give the full path of the file or folder.', process.platform === 'win32' ? 'For example C:\\Videos\\shoot.' : 'For example /Users/you/Movies/shoot.', 422);
  if (process.platform !== 'win32' && path.includes('\\') && !(await stat(path).catch(() => null))) path = path.replace(/\\(.)/g, '$1');
  return realpath(path).catch(() => path);
}

/** A timeline of another program, or null for any other file. The browser opens it, so nothing is made from it here. */
async function timelineAt(path: string): Promise<TimelineFile | null> {
  if (!TIMELINE_FILES.test(path)) return null;
  const size = await stat(path).then((s) => s.size, () => 0);
  if (!size || size > MAX_TIMELINE_BYTES) return null;
  const text = decodeText(await readFile(path).catch(() => Buffer.alloc(0)));
  const name = timelineName(tidyName(basename(path)), dirname(path));
  return timelineFormat(name, text) ? { name, text, path } : null;
}

/** On a Mac a program is a folder too, with hundreds of small pictures in it. */
const isProgram = (path: string): Promise<boolean> => stat(join(path, 'Contents', 'Info.plist')).then(() => /\.app$/i.test(path), () => false);

async function walk(root: string, folder: string, skipped: ImportResult['skipped'], { wants, until = Infinity }: { wants?: (name: string) => boolean; until?: number } = {}): Promise<{ path: string; folder: string }[]> {
  const files: { path: string; folder: string }[] = [];
  const visit = async (here: string, shown: string, depth: number): Promise<void> => {
    const entries = await readdir(here, { withFileTypes: true }).catch((error) => {
      skipped.push({ name: shown, reason: toServerError(error).message });
      return [];
    });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
      if (Date.now() > until) return;
      if (wants && !entry.isDirectory() && !wants(entry.name)) continue;
      const path = join(here, entry.name);
      const reason = junk(entry.name);
      // Links are followed for files only, because a link to a folder can lead round in circles.
      const isFile = entry.isFile() || (entry.isSymbolicLink() && (await stat(path).then((s) => s.isFile(), () => false)));
      // Somebody who looks for a file by its name wants it wherever it is.
      const foreign = !wants && entry.isDirectory() && (foreignFolder(entry.name) ?? ((await isProgram(path)) && 'This is a program, not media.'));
      if (reason || foreign) skipped.push({ name: entry.name.replace(IN_CLOUD, '$1'), reason: reason || (foreign as string) });
      else if (entry.isDirectory()) {
        if (depth < 20) await visit(path, `${shown}/${entry.name}`, depth + 1);
      } else if (isFile) {
        if (files.length < MAX_LINKED) files.push({ path, folder: shown });
        else skipped.push({ name: entry.name, reason: `Only the first ${MAX_LINKED} files of a folder are linked at once.` });
      }
    }
  };
  await visit(root, folder, 0);
  return files;
}

function nameOf({ url, headers }: Response): string {
  const disposition = headers.get('content-disposition') ?? '';
  const encoded = /filename\*\s*=\s*[\w-]*'[^']*'([^;]+)/i.exec(disposition)?.[1];
  const plain = /filename\s*=\s*"?([^";]+)/i.exec(disposition)?.[1];
  const last = new URL(url).pathname.split('/').filter(Boolean).at(-1);
  for (const candidate of [encoded, plain, last]) {
    if (!candidate) continue;
    try {
      return decodeURIComponent(candidate);
    } catch {
      return candidate;
    }
  }
  return new URL(url).hostname;
}

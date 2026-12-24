/**
 * Everything that happens to a file after it was stored: waveform, poster, small copy, thumbnails and, where a browser
 * needs one, a full-size copy. Each part appears in the editor as soon as it is done, and one that fails leaves the rest usable.
 */
import { isFootage, type Asset, type Job, type MediaFile } from '@cutroom/core';
import { rm, stat, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join } from 'node:path';
import { ServerError } from './contracts';
import { longSide, type Converter, type Size, type Source } from './convert';
import type { EventHub } from './events';
import { toServerError } from './errors';
import type { RunOptions } from './ffmpeg';
import { filmedAt } from './filmed';
import { moveInto, tempPath } from './files';
import { withTiles } from './heif';
import { withPicture } from './raw';
import { isFinished, type JobQueue } from './jobs';
import { withWhole } from './layerDraw';
import type { AssetRecord, Library, Step } from './library';
import { PRIORITY, type Pool } from './pool';
import { measure, probe } from './probe';
import type { MediaCare } from './projects';
import { sniff } from './sniff';
import { measureSound } from './sound';
import { readTones } from './tones';
import { needsFrames, withFrames } from './webp';

/** Share of the progress bar, and what the person reads when a part did not work. */
const STEPS: Record<Step, { weight: number; doing: string; failed: string }> = {
  poster: { weight: 1, doing: 'Reading the picture', failed: 'No preview picture could be made' },
  sound: { weight: 2, doing: 'Reading the sound', failed: 'The sound could not be read' },
  proxy: { weight: 6, doing: 'Making a small copy for smooth editing', failed: 'The small copy for smooth editing could not be made' },
  thumbs: { weight: 1, doing: 'Making thumbnails', failed: 'No thumbnails could be made' },
  mezzanine: { weight: 8, doing: 'Making a copy your browser can play', failed: 'The full-size copy could not be made' },
  matte: { weight: 4, doing: 'Reading the transparency', failed: 'The transparency could not be read' },
};
/** After this many starts without an end, the file itself is the likely reason that the app stopped. */
const MAX_STARTS = 3;
const MAX_STILL_SIDE = 8192;
const DRAWING_SIDE = 2048;
const LINK_CHECK_MS = 3_000;

const busyStatus = (asset: Asset): boolean => asset.status === 'processing' || asset.status === 'uploading';
const sentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

/** Another file can take the place of a look, a font or a document when it is one as well. */
async function sameKind(asset: Asset, path: string): Promise<void> {
  if ((await sniff(path, basename(path))).type !== asset.kind) throw new ServerError('unsupported', `This file is something else than "${asset.name}".`, 'Choose the same file, or a newer version of it.', 415);
}

/** Small pictures that hold the place of the right ones until the small copy is done. */
const ROUGH = 'thumbs-rough.jpg';

/** What is still to be made. */
function missing({ facts, files, clear }: AssetRecord): Step[] {
  if (!facts) return [];
  const { kind, audio, video, cover, playable } = facts;
  const wanted: Partial<Record<Step, MediaFile>> = {
    ...(audio.length ? { sound: 'peaks' } : {}),
    ...(video || cover !== undefined ? { poster: 'poster' } : {}),
    ...(kind === 'video' ? { proxy: 'proxy', thumbs: 'thumbs' } : {}),
    ...(video && !playable ? { mezzanine: 'mezzanine' } : {}),
    ...(kind === 'video' && clear ? { matte: 'matte' } : {}),
  };
  return (Object.entries(wanted) as [Step, MediaFile][]).filter(([, file]) => !files[file] || files[file] === ROUGH).map(([step]) => step);
}

interface Run {
  projectId: string;
  assetId: string;
  signal: AbortSignal;
  /** 0..1 of one part. */
  progress(step: Step, done: number): void;
}

export class Importer implements MediaCare {
  /** Set by the download side: fetches a file again whose download was cut short. */
  redownload: (projectId: string, record: AssetRecord) => Promise<void> = async () => {};
  private readonly startedAt = Date.now();

  constructor(private readonly library: Library, private readonly queue: JobQueue, private readonly convert: Converter, private readonly pool: Pool, events: EventHub) {
    // Waiting for the processor is the pool's business, so that quick parts of all files come before slow parts of any.
    queue.register<{ starts?: number }>('import', {
      concurrency: 1000,
      onRestart: () => 'resume',
      run: async ({ job, signal, state, save, progress }) => {
        const starts = (state.starts ?? 0) + 1;
        if (starts > MAX_STARTS) throw await this.giveUp(job.projectId, job.assetId!, new ServerError('unsupported', 'Cutroom stopped several times while it worked on this file, so the file was left alone.', 'Convert it to MP4 (H.264) and import that.', 422));
        await save({ starts });
        await this.library.change(job.projectId, job.assetId!, begin);
        await this.run(job.projectId, job.assetId!, signal, progress);
        await save({});
      },
    });
    events.subscribe((event) => {
      if (event.type === 'job') void this.follow(event.job).catch((error) => console.error('Following a job failed:', error));
    });
  }

  /** Continues with a stored file. Does nothing when everything is there or already on its way. */
  async start(projectId: string, assetId: string): Promise<Asset> {
    const record = await this.library.find(projectId, assetId);
    if (this.liveJob(projectId, assetId, 'import')) return this.library.asset(projectId, record);
    if (!missing(record).length && (record.clear !== undefined || !record.facts?.video)) return this.library.change(projectId, assetId, settle);
    const asset = await this.library.change(projectId, assetId, begin);
    await this.queue.start({ projectId, kind: 'import', title: `Preparing "${asset.name}"`, assetId }, {});
    return asset;
  }

  /** Looks at a file and writes down what it is. Throws when it is nothing that can be used. */
  async identify(projectId: string, assetId: string): Promise<Asset> {
    const record = await this.library.find(projectId, assetId);
    const path = this.library.path(projectId, record, 'original');
    if (!path) throw new ServerError('not_found', 'The original file is not here any more.', 'Import it again.', 404);
    const facts = await this.look(path);
    const { size } = await stat(path);
    return this.library.change(projectId, assetId, (r) => {
      r.facts = facts;
      Object.assign(r.asset, describe(facts, size, r.asset));
    });
  }

  private async look(path: string): Promise<Source['facts']> {
    const found = await sniff(path);
    if (found.type !== 'still' && found.type !== 'media') throw new ServerError('unsupported', 'This is not a picture, video or sound.', undefined, 415);
    return probe(this.convert.ffmpeg, path, found.type === 'still' ? found : undefined);
  }

  /** Runs the import again: whatever is missing, or everything when nothing is. */
  async retry(projectId: string, assetId: string): Promise<Asset> {
    const record = await this.library.find(projectId, assetId);
    if (this.liveJob(projectId, assetId)) return this.library.asset(projectId, record);
    if (!record.files.original && !record.linked) {
      if (!record.url) throw new ServerError('not_found', 'There is no file to work with.', 'Import it again, or run the job that makes it once more.', 404);
      await this.redownload(projectId, record);
      return this.library.asset(projectId, record);
    }
    if (!isFootage(record.asset)) return this.library.change(projectId, assetId, settle);
    await this.identify(projectId, assetId);
    if (!missing(record).length) await this.library.change(projectId, assetId, startOver);
    return this.start(projectId, assetId);
  }

  /** Points a link to where the file lies now. As long as it is the same file, everything that was made from it and found out about it stays. */
  async relink(projectId: string, assetId: string, path: string): Promise<Asset> {
    const { linked, asset } = await this.library.find(projectId, assetId);
    if (!linked) throw new ServerError('conflict', `"${asset.name}" is a copy in the project, not a link to a file.`, 'Import the file again, and put that in its place.', 409);
    const found = isAbsolute(path) ? await stat(path).catch(() => null) : null;
    if (!found?.isFile()) throw new ServerError('not_found', `There is no file at ${path}.`, 'Check the path.', 404);
    await (isFootage(asset) ? this.look(path) : sameKind(asset, path));
    const same = found.size === linked.sizeBytes;
    await this.library.change(projectId, assetId, (r) => {
      r.linked = { path, sizeBytes: found.size, mtimeMs: Math.round(found.mtimeMs) };
      r.asset.linkedPath = path;
      if (same) settle(r);
      else startOver(r);
    });
    if (!same) await this.measureAgain(projectId, asset, found.size);
    return this.start(projectId, assetId);
  }

  /** A document that somebody goes on writing in has nothing to be measured but its size. */
  private measureAgain(projectId: string, asset: Asset, sizeBytes: number): Promise<Asset> {
    return isFootage(asset) ? this.identify(projectId, asset.id) : this.library.change(projectId, asset.id, (r) => void (r.asset.sizeBytes = sizeBytes));
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Looking after projects

  jobs(projectId: string): Job[] {
    return this.queue.list(projectId);
  }

  dropJobs(projectId: string): Promise<void> {
    return this.queue.dropProject(projectId);
  }

  async stop(projectId: string, assetId: string): Promise<void> {
    for (const kind of ['import', 'download', 'analyze'] as const) {
      const job = this.liveJob(projectId, assetId, kind);
      if (job) await this.queue.cancel(job.id).catch(() => {});
    }
  }

  async wake(projectId: string): Promise<void> {
    const records = [...(await this.library.all(projectId)).values()].filter((r) => !r.trashedAt);
    await Promise.all([...records.filter((r) => r.linked).map((r) => this.checkLink(projectId, r)), ...records.filter((r) => r.unseen).map((r) => this.meet(projectId, r))]);
    for (const record of records) {
      const { asset } = record;
      if (!busyStatus(asset) || this.liveJob(projectId, asset.id)) continue;
      if (record.facts) await this.start(projectId, asset.id);
      // Entries made since the start may be waiting for a job that is about to be created.
      else if (asset.createdAt < this.startedAt) {
        if (record.url) await this.redownload(projectId, record);
        else await this.library.change(projectId, asset.id, (r) => fail(r, 'Cutroom was closed before this file was complete. Import it again.'));
      }
    }
    void this.lookAgain(projectId, records).catch((error) => console.error('Looking at the pictures failed:', error));
  }

  /** Finds out what a file from another computer is, and makes what did not come with it. */
  private async meet(projectId: string, { asset }: AssetRecord): Promise<void> {
    const look = async () => !isFootage(asset) || this.identify(projectId, asset.id);
    const problem = await this.pool.run(look, { priority: PRIORITY.poster }).then(() => null, (error: unknown) => error);
    await this.library.change(projectId, asset.id, (r) => void delete r.unseen);
    if (problem) await this.giveUp(projectId, asset.id, problem);
    else await this.start(projectId, asset.id);
  }

  /** Linked files belong to the person: they may be moved, changed, or on a drive that is not connected. */
  private async checkLink(projectId: string, record: AssetRecord): Promise<void> {
    const { linked, asset } = record;
    // A network drive that went away can take minutes to say so.
    const found = await Promise.race([stat(linked!.path).catch(() => null), new Promise<null>((done) => setTimeout(done, LINK_CHECK_MS, null).unref())]);
    if (!found?.isFile()) {
      if (asset.status !== 'offline') await this.library.change(projectId, asset.id, (r) => Object.assign(r.asset, { status: 'offline', error: `The file is not where it was: ${linked!.path}. Connect the drive or move the file back and open the project again, or choose "Find missing files" in the menu of the library.` }));
      return;
    }
    if (found.size !== linked!.sizeBytes || Math.round(found.mtimeMs) !== linked!.mtimeMs) {
      await this.library.change(projectId, asset.id, (r) => {
        r.linked = { path: linked!.path, sizeBytes: found.size, mtimeMs: Math.round(found.mtimeMs) };
        startOver(r);
      });
      await this.measureAgain(projectId, asset, found.size).then(() => this.start(projectId, asset.id), (error) => this.giveUp(projectId, asset.id, error));
    } else if (asset.status === 'offline') {
      await this.library.change(projectId, asset.id, settle);
      await this.start(projectId, asset.id);
    }
  }

  /** Media must not look busy for ever when its job ends early, for example because it was cancelled or the app was closed. */
  private async follow(job: Job): Promise<void> {
    if (!job.assetId || !['import', 'generate', 'download'].includes(job.kind)) return;
    const record = (await this.library.all(job.projectId).catch(() => null))?.get(job.assetId);
    if (!record) return;
    if (job.kind === 'import') {
      if (!isFinished(job.status) || !busyStatus(record.asset) || this.liveJob(job.projectId, job.assetId, 'import')) return;
      const why = job.status === 'cancelled' ? 'The import was cancelled. Try again to finish it.' : [job.error?.message, job.error?.hint].filter(Boolean).join(' ');
      await this.library.change(job.projectId, job.assetId, (r) => {
        settle(r);
        if (why) r.asset.error = why;
      });
      return;
    }
    if (record.files.original || record.linked) return;
    if (!isFinished(job.status)) {
      if (record.asset.status === 'error') await this.library.change(job.projectId, job.assetId, (r) => {
        r.asset.status = 'processing';
        delete r.asset.error;
      });
    } else if (job.status !== 'done' && busyStatus(record.asset)) {
      const why = job.status === 'cancelled' ? 'This was cancelled before it was finished. Start it again, or remove it.' : [job.error?.message, job.error?.hint].filter(Boolean).join(' ');
      await this.library.change(job.projectId, job.assetId, (r) => fail(r, why || 'This could not be made. Start it again, or remove it.'));
    }
  }

  private liveJob(projectId: string, assetId: string, kind?: Job['kind']): Job | undefined {
    return this.queue.list(projectId).find((j) => j.assetId === assetId && !isFinished(j.status) && (!kind || j.kind === kind));
  }

  private async giveUp(projectId: string, assetId: string, error: unknown): Promise<ServerError> {
    const reason = toServerError(error);
    await this.library.change(projectId, assetId, (r) => fail(r, [reason.message, reason.hint].filter(Boolean).join(' ')));
    return reason;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // The steps

  private async run(projectId: string, assetId: string, signal: AbortSignal, tell: (done: number, message?: string) => void): Promise<void> {
    const record = await this.library.find(projectId, assetId);
    const { facts } = record;
    const path = this.library.path(projectId, record, 'original');
    if (!facts || !path) throw new ServerError('not_found', 'The original file is not here any more.', 'Import it again.', 404);
    const work = (source: Source) => this.everything(projectId, assetId, record, source, signal, tell);
    if (facts.video?.tiles) return withTiles(path, (stream) => work({ path: stream, facts }));
    if (facts.video?.inside) return withPicture(path, facts.video.inside, (jpeg) => work({ path: jpeg, facts }));
    if (needsFrames(facts)) return withFrames(path, this.convert.ffmpeg, async (png) => work({ path: png, facts: await this.look(png) }), { signal });
    if (facts.ext !== 'psd') return work({ path, facts });
    return withWhole(path, signal, () => this.convert.canRead({ path, facts }, { signal }), async (whole) => work({ path: whole, facts: whole === path ? facts : await this.look(whole) }));
  }

  private async everything(projectId: string, assetId: string, record: AssetRecord, source: Source, signal: AbortSignal, tell: (done: number, message?: string) => void): Promise<void> {
    const { facts } = source;
    const done = new Map<Step, number>();
    let steps = missing(record);
    const run: Run = {
      projectId, assetId, signal,
      progress: (step, value) => {
        done.set(step, value);
        const all = new Set([...steps, ...missing(record)]);
        const share = [...all].reduce((sum, s) => sum + STEPS[s].weight * (done.get(s) ?? 0), 0) / [...all].reduce((sum, s) => sum + STEPS[s].weight, 0);
        tell(share, STEPS[step].doing);
      },
    };
    const attempt = async (step: Step, work: () => Promise<(record: AssetRecord) => void>) => {
      if (!steps.includes(step)) return;
      try {
        const apply = await work();
        await this.library.change(projectId, assetId, apply);
        run.progress(step, 1);
      } catch (error) {
        signal.throwIfAborted();
        const { message, hint } = toServerError(error);
        await this.library.change(projectId, assetId, (r) => ((r.problems ??= {})[step] = `${STEPS[step].failed}: ${sentence(message)}${hint ? ` ${hint}` : ''}`));
      }
    };
    const picture = async () => {
      if (facts.cover !== undefined && !facts.video) return attempt('poster', () => this.cover(run, source));
      if (!facts.video) return;
      if (record.clear === undefined) {
        const clear = await this.pool.run(() => this.convert.isClear(source, { signal }), { priority: PRIORITY.poster, signal }).catch(() => {
          signal.throwIfAborted();
          return false;
        });
        await this.library.change(projectId, assetId, (r) => {
          r.clear = clear;
          r.asset.hasAlpha = clear;
        });
        steps = missing(record);
      }
      const clear = record.clear!;
      await attempt('poster', () => this.poster(run, source, clear));
      if (facts.kind === 'image') return attempt('mezzanine', () => this.stillCopy(run, source, clear));
      const rough = steps.includes('proxy') && !clear ? this.roughThumbs(run, source) : undefined;
      await attempt('proxy', () => this.proxy(run, source, clear));
      await rough;
      if (!clear) await attempt('thumbs', () => this.thumbs(run, source, false));
      await Promise.all([attempt('mezzanine', () => this.mezzanine(run, source, clear)), attempt('matte', () => this.matte(run, source))]);
      // The small pictures of a see-through film show only what can be seen of it, so they come after its transparency.
      if (clear) await attempt('thumbs', () => this.thumbs(run, source, !!record.files.matte));
    };
    await Promise.all([picture(), attempt('sound', () => this.sound(run, source))]);
    const asset = await this.library.change(projectId, assetId, settle);
    if (asset.status === 'error') throw new ServerError('unsupported', asset.error ?? 'This file could not be used.', undefined, 422);
  }

  /** Makes a file under a temporary name, so that a half-written one is never used. */
  private async make<T>({ projectId, assetId, signal, progress }: Run, step: Step, name: string, seconds: number, work: (out: string, options: RunOptions) => Promise<T>): Promise<T> {
    const target = join(this.library.folder(projectId, assetId), name);
    const temp = tempPath(target);
    try {
      return await this.pool.run(async () => {
        progress(step, 0);
        const result = await work(temp, { signal, behind: step !== 'poster', onTime: (t) => progress(step, seconds > 0 ? Math.min(0.99, t / seconds) : 0) });
        await moveInto(temp, target);
        return result;
      }, { priority: PRIORITY[step], signal });
    } finally {
      await rm(temp, { force: true });
    }
  }

  private async sound(run: Run, source: Source): Promise<(r: AssetRecord) => void> {
    const { facts } = source;
    await this.make(run, 'sound', 'audio.wav', facts.duration, (out, options) => this.convert.wav(source, out, options));
    const folder = this.library.folder(run.projectId, run.assetId);
    const sound = await measureSound(join(folder, 'audio.wav'), run.signal);
    if (sound.duration <= 0 && facts.video) {
      // Cameras with the microphone switched off still write an empty track.
      return (r) => {
        r.facts!.audio = [];
        Object.assign(r.asset, { hasAudio: false });
        delete r.asset.audioCodec;
        delete r.asset.channels;
      };
    }
    if (sound.duration <= 0) throw new ServerError('unsupported', 'nothing in it can be decoded', 'Try to play it in another player.', 422);
    const temp = tempPath(join(folder, 'peaks.bin'));
    await writeFile(temp, sound.peaks);
    await moveInto(temp, join(folder, 'peaks.bin'));
    return (r) => {
      Object.assign(r.files, { audio: 'audio.wav', peaks: 'peaks.bin' });
      Object.assign(r.asset, { silences: sound.silences, voiced: sound.voiced, voicedMost: sound.voicedMost });
      if (sound.loudness !== null) r.asset.loudness = sound.loudness;
      // Song files only estimate their length.
      if (!facts.video) r.asset.duration = r.facts!.duration = sound.duration;
    };
  }

  private async poster(run: Run, source: Source, clear: boolean): Promise<(r: AssetRecord) => void> {
    const name = clear ? 'poster.png' : 'poster.jpg';
    await this.make(run, 'poster', name, 0, (out, options) => this.convert.poster(source, clear, out, options));
    const path = join(this.library.folder(run.projectId, run.assetId), name);
    const seen = source.facts.kind === 'image' ? await readTones(this.convert.ffmpeg, path, source.facts.video!, { signal: run.signal }).catch(() => null) : null;
    return (r) => {
      r.files.poster = name;
      if (seen) r.asset.tones = seen;
    };
  }

  /** Pictures that came here before anybody looked at them, one after the other and with everything else going first. */
  private async lookAgain(projectId: string, records: AssetRecord[]): Promise<void> {
    for (const { asset, facts, files } of records) {
      // The first version of this did not find out what a photo mainly shows.
      if (asset.kind !== 'image' || asset.tones?.subject || asset.tones?.main || !facts?.video || !files.poster || this.liveJob(projectId, asset.id)) continue;
      const path = join(this.library.folder(projectId, asset.id), files.poster);
      const seen = await this.pool.run(() => readTones(this.convert.ffmpeg, path, facts.video!), { priority: PRIORITY.analysis }).catch(() => null);
      if (seen) await this.library.change(projectId, asset.id, (r) => void (r.asset.tones = seen));
    }
  }

  private async cover(run: Run, source: Source): Promise<(r: AssetRecord) => void> {
    await this.make(run, 'poster', 'poster.jpg', 0, (out, options) => this.convert.cover(source, out, options));
    return (r) => void (r.files.poster = 'poster.jpg');
  }

  private async stillCopy(run: Run, source: Source, clear: boolean): Promise<(r: AssetRecord) => void> {
    const v = source.facts.video!;
    const drawing = source.facts.ext === 'svg' ? DRAWING_SIDE / Math.max(v.width, v.height) : 1;
    const size: Size = longSide({ width: v.width * drawing, height: v.height * drawing }, MAX_STILL_SIDE);
    const name = clear ? 'mezzanine.png' : 'mezzanine.jpg';
    await this.make(run, 'mezzanine', name, 0, (out, options) => this.convert.stillCopy(source, size, clear, out, options));
    return (r) => {
      r.files.mezzanine = name;
      Object.assign(r.asset, size);
    };
  }

  private async proxy(run: Run, source: Source, clear: boolean): Promise<(r: AssetRecord) => void> {
    const { pictureEnd, live } = source.facts;
    await this.make(run, 'proxy', 'proxy.mp4', pictureEnd, (out, options) => this.convert.proxy(source, clear, out, options));
    const { duration } = await measure(this.convert.ffmpeg, join(this.library.folder(run.projectId, run.assetId), 'proxy.mp4'));
    // How long the last picture of a live recording was shown is a guess of up to a second.
    const cut = pictureEnd - duration > Math.max(live ? 2 : 1, pictureEnd * 0.02);
    return (r) => {
      r.files.proxy = 'proxy.mp4';
      if (!cut) return;
      if (r.asset.duration <= pictureEnd + 0.5) r.asset.duration = r.facts!.duration = duration;
      r.facts!.pictureEnd = duration;
      (r.problems ??= {}).proxy = `The file ends early: only ${duration.toFixed(1)} of ${pictureEnd.toFixed(1)} seconds can be read. It was probably not copied completely, so copy it again if you need the rest.`;
    };
  }

  /** Not a step of its own: nobody misses these pictures when they fail, because the right ones follow. */
  private async roughThumbs({ projectId, assetId, signal }: Run, source: Source): Promise<void> {
    const target = join(this.library.folder(projectId, assetId), ROUGH);
    const temp = tempPath(target);
    try {
      const sheet = await this.pool.run(() => this.convert.roughThumbs(source, temp, { signal, behind: true }), { priority: PRIORITY.thumbs, signal });
      if (!sheet) return;
      await moveInto(temp, target);
      await this.library.change(projectId, assetId, (r) => {
        r.files.thumbs = ROUGH;
        r.asset.thumbs = sheet;
      });
    } catch {
      await rm(temp, { force: true });
    }
  }

  private async thumbs(run: Run, source: Source, clear: boolean): Promise<(r: AssetRecord) => void> {
    const folder = this.library.folder(run.projectId, run.assetId);
    const name = clear ? 'thumbs.png' : 'thumbs.jpg';
    const sheet = await this.make(run, 'thumbs', name, 0, (out, options) => this.convert.thumbs(join(folder, 'proxy.mp4'), source.facts, out, options, clear ? join(folder, 'matte.mp4') : undefined));
    await rm(join(folder, ROUGH), { force: true });
    return (r) => {
      r.files.thumbs = name;
      r.asset.thumbs = sheet;
    };
  }

  private async mezzanine(run: Run, source: Source, clear: boolean): Promise<(r: AssetRecord) => void> {
    await this.make(run, 'mezzanine', 'mezzanine.mp4', source.facts.pictureEnd, (out, options) => this.convert.mezzanine(source, clear, out, options));
    return (r) => void (r.files.mezzanine = 'mezzanine.mp4');
  }

  private async matte(run: Run, source: Source): Promise<(r: AssetRecord) => void> {
    await this.make(run, 'matte', 'matte.mp4', source.facts.pictureEnd, (out, options) => this.convert.matte(source, out, options));
    return (r) => void (r.files.matte = 'matte.mp4');
  }
}

/** The part of an asset that follows from the file. */
export function describe(facts: NonNullable<AssetRecord['facts']>, sizeBytes: number, { name, ai }: Pick<Asset, 'name' | 'ai'>): Partial<Asset> {
  const { kind, mime, duration, fps, startsAt, video, audio, audioCodec, channels } = facts;
  // What a model made was filmed nowhere, whatever its file says.
  const filmed = ai ? undefined : filmedAt(name, facts.clock);
  return {
    kind, mime, duration, fps, sizeBytes, width: video?.width ?? 0, height: video?.height ?? 0, hasVideo: kind === 'video', hasAudio: audio.length > 0,
    ...(startsAt === undefined ? {} : { startsAt }), ...(filmed ? { filmedAt: filmed } : {}), ...(video ? { videoCodec: video.codec } : {}), ...(audioCodec ? { audioCodec } : {}), ...(channels ? { channels } : {}), ...(facts.loops ? { loops: true } : {}),
  };
}

export function fail(record: AssetRecord, message: string): void {
  record.asset.status = 'error';
  record.asset.error = message;
}

/** A new attempt: what went wrong before does not count any more. */
function begin(record: AssetRecord): void {
  record.asset.status = 'processing';
  delete record.asset.error;
  delete record.problems;
}

/** Decides whether an asset can be used the way it is now. */
export function settle(record: AssetRecord): void {
  const { asset, files, facts, problems } = record;
  const usable = !isFootage(asset) || (asset.kind === 'audio' ? files.audio : facts?.playable || files.mezzanine || files.proxy);
  asset.status = usable ? 'ready' : 'error';
  const [first] = Object.values(problems ?? {});
  if (first) asset.error = first;
  else if (usable) delete asset.error;
  else asset.error ??= 'This file could not be prepared. Try again.';
}

/** Forgets everything made from the file, because the file changed or everything is to be made again. */
function startOver(record: AssetRecord): void {
  const { original } = record.files;
  record.files = original ? { original } : {};
  record.edition++;
  delete record.problems;
  delete record.clear;
  for (const field of ['thumbs', 'silences', 'voiced', 'voicedMost', 'loudness', 'levels', 'scenes', 'worth', 'beats', 'bpm', 'drive', 'repeats', 'voice', 'faces', 'tones', 'error'] as const) delete record.asset[field];
}

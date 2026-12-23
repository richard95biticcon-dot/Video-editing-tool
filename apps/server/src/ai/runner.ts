/**
 * Carries out generations and transcriptions in the background. A run can be cut short at any point, by a restart, a
 * cancel or a vendor that is down, and the next one goes on from what is on disk. A request that was sent is never sent
 * again without a person asking for it.
 */
import { readdir, rm, stat } from 'node:fs/promises';
import { join as joinPath } from 'node:path';
import { KEEPS_SOUND, wordsOfPart, type Asset, type Job, type Transcript, type TranscriptWord } from '@cutroom/core';
import { ServerError, type JobContext, type Services } from '../contracts';
import { toServerError } from '../errors';
import { fromUs, type Ffmpeg } from '../ffmpeg';
import { exists } from '../files';
import { quote } from './ask';
import { findModel, vendorOf } from './catalog';
import type { Connections } from './connections';
import { VendorError } from './http';
import { quietParts, readSamples } from './local/wav';
import type { Ask, Made, Vendor } from './model';
import type { SpendLedger } from './spend';
import { cutUp, join } from './transcribe';
import { estimateWords } from './words';
import { inDoubt, isClosing, isUnderWay, openWork, startAfresh, type Work, type WorkState } from './work';

export interface RunnerOptions {
  services: Services;
  ffmpeg: Ffmpeg;
  connections: Connections;
  spend: SpendLedger;
  /** For files on their way in or out. */
  tempDir: string;
}

/** Everything one run needs, handed from step to step. */
interface Run {
  ctx: JobContext<WorkState>;
  ask: Ask;
  vendor: Vendor;
  work: Work;
}

/** How long a cancelled job may take to tell the vendor about it. */
const STOP_MS = 10_000;
/** Links to finished files expire. Asking the vendor again gives a fresh one, up to this often. */
const LINKS = 3;
const KEEP_TEMP_MS = 14 * 86_400_000;
/** What `fulfil` says when the file itself is the problem, and not the connection or the disk. */
const UNUSABLE = new Set(['not_found', 'unsupported', 'invalid']);

/** Lets a few in at a time, the others in the order they came. */
class Slots {
  private readonly line: (() => void)[] = [];

  constructor(private free: number) {}

  async enter(signal: AbortSignal, onWait: () => void): Promise<() => void> {
    if (this.free > 0) this.free--;
    else {
      onWait();
      await new Promise<void>((resolve, reject) => {
        const go = () => {
          signal.removeEventListener('abort', leave);
          resolve();
        };
        const leave = () => {
          this.line.splice(this.line.indexOf(go), 1);
          reject(signal.reason);
        };
        signal.addEventListener('abort', leave, { once: true });
        this.line.push(go);
      });
    }
    return () => {
      const next = this.line.shift();
      if (next) next();
      else this.free++;
    };
  }
}

export class Runner {
  private readonly slots = new Map<string, Slots>();

  constructor(private readonly options: RunnerOptions) {
    const { jobs } = options.services;
    const onRestart = (_job: Job, state: WorkState) => (inDoubt(state) ? 'unknown' : 'resume');
    // How many may run at once is decided per vendor below, so that a queue at one does not hold up the others.
    jobs.register<WorkState>('generate', { concurrency: 100, onRestart, run: (ctx) => this.carryOut(ctx, (run) => this.make(run)) });
    jobs.register<WorkState>('transcribe', { concurrency: 100, onRestart, run: (ctx) => this.carryOut(ctx, (run) => this.listen(run)) });
  }

  /** Removes files that jobs left behind long ago. */
  async tidy(now = Date.now()): Promise<void> {
    for (const name of await readdir(this.options.tempDir)) {
      const path = joinPath(this.options.tempDir, name);
      if (now - (await stat(path)).mtimeMs > KEEP_TEMP_MS) await rm(path, { force: true });
    }
  }

  private async carryOut(ctx: JobContext<WorkState>, finish: (run: Run) => Promise<Partial<Job>>): Promise<Partial<Job>> {
    const { job, state, signal } = ctx;
    const { connections, spend, services, ffmpeg, tempDir } = this.options;
    const model = findModel(state.ask.modelId);
    if (!model) throw new ServerError('unsupported', 'The model that was picked for this is not part of Cutroom any more.', 'Start it again with another model.', 422);
    const vendor = vendorOf(model.provider)!;
    const line = model.heavy ? `${vendor.id}, long` : vendor.id;
    const slots = this.slots.get(line) ?? new Slots(model.heavy ? 1 : vendor.slots);
    this.slots.set(line, slots);
    const leave = await slots.enter(signal, () => ctx.progress(null, vendor.id === 'local' ? 'Waiting for the one before it' : `Waiting for its turn at ${vendor.name}`));
    try {
      ctx.progress(null, state.notes || undefined);
      for (;;) {
        if (job.estimateUsd && !isUnderWay(state)) spend.check(job.estimateUsd, job.id);
        const ask: Ask = { ...state.ask, model };
        const run: Run = { ctx, ask, vendor, work: openWork(ask, ctx, connections.open(vendor, signal), { media: services.media, ffmpeg, tempDir }) };
        try {
          const done = await finish(run);
          await this.sweep(job.id);
          return { ...(state.notes && { message: state.notes }), ...done };
        } catch (error) {
          if (isClosing(signal)) throw error;
          if (signal.aborted) {
            await this.callOff(run);
            throw error;
          }
          if (!(error instanceof VendorError && error.over)) throw error;
          // After a clear "no" there is nothing to go back to, and the next try has to be a new request.
          const wasCalledOff = state.stopAsked;
          startAfresh(state);
          await ctx.save(state);
          await this.sweep(job.id);
          // The stop had worked after all, and since then someone asked for it again.
          if (!wasCalledOff) throw error;
        }
      }
    } finally {
      leave();
    }
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Generating

  private async make(run: Run): Promise<Partial<Job>> {
    const { ctx, ask, vendor, work } = run;
    const { job, state } = ctx;
    // Without a place for the result there is no point in paying for it.
    await this.options.services.media.asset(job.projectId, job.assetId!);
    for (let link = 1; ; link++) {
      const made = await ask.model.run!(work.task);
      const costUsd = await this.charge(run, made.cost ?? { usd: quote(ask, made.units).usd, exact: false });
      ctx.progress(null, 'Fetching the result');
      try {
        const asset = await this.deliver(run, made, costUsd);
        await this.caption(run, made, asset);
        return { ...(costUsd !== undefined && { costUsd }) };
      } catch (error) {
        const { code, message } = toServerError(error);
        if (!UNUSABLE.has(code)) throw error;
        if ('url' in made.media && link < LINKS) continue;
        startAfresh(state);
        await ctx.save(state);
        throw new ServerError('vendor', `${vendor.name} finished this, but its file could not be used: ${message}`, `Try again to have it made once more.${costUsd ? ' That costs the same again.' : ''}`, 502);
      }
    }
  }

  private async deliver({ ctx: { job }, ask }: Run, { media: file, patch }: Made, costUsd: number | undefined): Promise<Asset> {
    const { media } = this.options.services;
    const { model, prompt, params, inputs } = ask;
    const { files } = await media.asset(job.projectId, job.assetId!);
    if (!files.original && 'path' in file && !(await exists(file.path))) throw new ServerError('not_found', 'it is not on this computer any more.', undefined, 404);
    const sourceAssetIds = [inputs.image, inputs.endImage, inputs.video, inputs.audio, inputs.mask, ...inputs.references].flatMap((a) => a?.id ?? []);
    const ai: Asset['ai'] = {
      provider: model.provider, model: model.id, capability: model.capability, ...(prompt && { prompt }), params, ...(costUsd !== undefined && { costUsd }), jobId: job.id, ...(sourceAssetIds.length && { sourceAssetIds }),
    };
    return media.fulfil(job.projectId, job.assetId!, file, { ...patch, ai });
  }

  /** Whatever is spoken in the result, with its times, so that captions need no transcription. */
  private async caption({ ctx: { job }, ask, vendor }: Run, made: Made, asset: Asset): Promise<void> {
    const { media } = this.options.services;
    const { model, prompt, inputs, params } = ask;
    const store = async (transcript: Omit<Transcript, 'assetId'>) => {
      if (transcript.words.length) await media.setTranscript(job.projectId, asset.id, { assetId: asset.id, ...transcript });
    };
    if (model.capability === 'voiceover' || (model.script && !inputs.audio)) {
      const words = made.words ?? (await this.timeWords(prompt, await media.file(job.projectId, asset.id, 'original')));
      return store({ language: made.language ?? 'und', provider: vendor.id, words });
    }
    const from = Number(params.from ?? 0);
    if (inputs.video && KEEPS_SOUND.has(model.capability) && asset.hasAudio) {
      const known = await media.transcript(job.projectId, inputs.video.id);
      if (known) await store({ language: known.language, provider: known.provider, words: wordsOfPart(known.words, from, asset.duration) });
      return;
    }
    if (!inputs.audio || !['avatar', 'lipsync', 'clean-voice'].includes(model.capability)) return;
    const known = await media.transcript(job.projectId, inputs.audio.id);
    // In lip-sync the start and end are about the footage, and the voice is used from its beginning.
    if (known) await store({ language: known.language, provider: known.provider, words: wordsOfPart(known.words, inputs.video ? 0 : from, asset.duration) });
  }

  private async timeWords(script: string, path: string): Promise<TranscriptWord[]> {
    const rate = 16_000;
    const sound = await readSamples(this.options.ffmpeg, fromUs(path), rate);
    return estimateWords(script, sound.length / rate, quietParts(sound, rate));
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Transcribing

  private async listen(run: Run): Promise<Partial<Job>> {
    const { ctx, ask, vendor, work } = run;
    const { job, state } = ctx;
    const { media } = this.options.services;
    const source = ask.inputs.audio!;
    const pieces = cutUp(source.duration, ask.model.pieceSeconds);
    const price = ({ from, to }: { from: number; to: number }) => quote({ ...ask, length: to - from }).usd;
    const heard = (state.heard ??= []);
    while (heard.length < pieces.length) {
      const piece = pieces[heard.length]!;
      ctx.progress(heard.length / pieces.length || null, pieces.length > 1 ? `Listening to part ${heard.length + 1} of ${pieces.length}` : 'Listening');
      const sound = await media.prepare(job.projectId, source.id, 'audio', { type: 'mp3', ...(pieces.length > 1 && piece) });
      const found = await ask.model.listen!(work.task, sound);
      await this.charge(run, { usd: price(piece), exact: false });
      heard.push(found);
      startAfresh(state);
      await ctx.save(state);
    }
    const { words, language } = join(heard, pieces);
    await media.setTranscript(job.projectId, source.id, { assetId: source.id, language, provider: vendor.id, words });
    return { costUsd: pieces.reduce((sum, piece) => sum + (price(piece) ?? 0), 0), ...(!words.length && { message: 'No speech was found in it.' }) };
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Money

  /** Written down before anything else can go wrong. The number of the request in the id keeps a resumed job from being counted twice. */
  private async charge({ ctx: { job, state }, ask: { model } }: Run, { usd, exact }: { usd: number | null; exact: boolean }): Promise<number | undefined> {
    if (usd) await this.options.spend.record({ projectId: job.projectId, provider: model.provider, modelId: model.id, purpose: model.capability, usd, exact, jobId: job.id }, `${job.id}-${state.sent}`);
    state.settled = state.sent;
    return usd ?? undefined;
  }

  /** The person cancelled. What was sent is stopped at the vendor if that is still possible, and counted as paid if not. */
  private async callOff(run: Run): Promise<void> {
    const { ctx, ask, vendor, work } = run;
    const { state } = ctx;
    if (state.sent === state.settled) return;
    const running = isUnderWay(state);
    const stop = async () => work.stop(this.options.connections.open(vendor, AbortSignal.timeout(STOP_MS)));
    if (running && (await stop().catch(() => false))) startAfresh(state);
    else {
      await this.charge(run, { usd: quote({ ...ask, length: Math.min(ask.length, ask.model.pieceSeconds ?? Infinity) }).usd, exact: false });
      state.stopAsked = running;
    }
    await ctx.save(state);
  }

  private async sweep(jobId: string): Promise<void> {
    const { tempDir } = this.options;
    for (const name of await readdir(tempDir)) if (name.startsWith(`${jobId}-`)) await rm(joinPath(tempDir, name), { force: true });
  }
}

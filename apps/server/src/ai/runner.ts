/**
 * Carries out generations and transcriptions in the background. A run can be cut short at any point, by a restart, a
 * cancel or a vendor that is down, and the next one goes on from what is on disk. A request that was sent is never sent
 * again without a person asking for it.
 */
import { readdir, rm, stat } from 'node:fs/promises';
import { join as joinPath } from 'node:path';
import { KEEPS_SOUND, languageIn, lateness, wordsOfPart, type Asset, type AssetRole, type Capability, type Job, type Transcript, type TranscriptWord } from '@cutroom/core';
import { ServerError, type JobContext, type Services } from '../contracts';
import { toServerError } from '../errors';
import { fromUs, type Ffmpeg } from '../ffmpeg';
import { exists } from '../files';
import { quote, rightsOf } from './ask';
import { findModel, vendorOf } from './catalog';
import type { Connections } from './connections';
import { VendorError } from './http';
import { quietParts, readSamples } from './local/wav';
import { languageOf, type Ask, type Made, type Part, type Vendor } from './model';
import type { SpendLedger } from './spend';
import { cutUp, join } from './transcribe';
import { estimateWords, shorten, spokenText } from './words';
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
const PARTS: Record<Part['kind'], AssetRole> = { voice: 'voiceover', music: 'music', effects: 'sfx' };
/** Sounds that say the same as a recording, at the same moments. */
const IN_STEP = new Set<Capability>(['clean-voice', 'change-voice', 'split-sound']);
/** Samples and seconds that are enough to compare how loud two sounds are from moment to moment. */
const [ROUGH, LISTENED] = [8000, 300];
/** Seconds by which a result may be shorter or longer than what was sent before somebody should listen to it. */
const OTHER_LENGTH = 0.5;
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

const MAX_ABOUT = 48;
/** "Interview music", or what the service says about it when there are several of a kind. */
function partName(source: string, part: Part, parts: Part[]): string {
  const same = parts.filter((p) => p.kind === part.kind);
  const name = `${source.replace(/\.[^.]{1,5}$/, '')} ${part.kind}`;
  if (same.length === 1) return name;
  return part.about ? `${name}: ${shorten(part.about, MAX_ABOUT)}` : `${name} ${same.indexOf(part) + 1}`;
}

export class Runner {
  private readonly slots = new Map<string, Slots>();

  constructor(private readonly options: RunnerOptions) {
    const { jobs } = options.services;
    const onRestart = (_job: Job, state: WorkState) => (inDoubt(state) ? 'unknown' : 'resume');
    // How many may run at once is decided per vendor below, so that a queue at one does not hold up the others.
    jobs.register<WorkState>('generate', { concurrency: 100, onRestart, run: (ctx) => this.carryOut(ctx, (run) => this.make(run)) });
    jobs.register<WorkState>('split', { concurrency: 100, onRestart, run: (ctx) => this.carryOut(ctx, (run) => this.make(run)) });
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
      const cost = costUsd !== undefined && { costUsd };
      ctx.progress(null, 'Fetching the result');
      try {
        if ('parts' in made) return { ...cost, ...(await this.deliverParts(run, made.parts, costUsd)) };
        const asset = await this.deliver(run, made, costUsd);
        const { late, message } = IN_STEP.has(ask.model.capability) ? await this.compare(run, ask.inputs.audio!, [asset]) : { late: 0, message: '' };
        await this.caption(run, made, asset, late);
        return { ...cost, ...(message && { message }) };
      } catch (error) {
        const { code, message } = toServerError(error);
        if (!UNUSABLE.has(code)) throw error;
        if (('parts' in made || 'url' in made.media) && link < LINKS) continue;
        startAfresh(state);
        await ctx.save(state);
        throw new ServerError('vendor', `${vendor.name} finished this, but its file could not be used: ${message}`, `Try again to have it made once more.${costUsd ? ' That costs the same again.' : ''}`, 502);
      }
    }
  }

  /** Where a result comes from, as its library entry keeps it. */
  private origin({ ctx: { job }, ask: { model, prompt, params, inputs } }: Run, costUsd: number | undefined): NonNullable<Asset['ai']> {
    const sourceAssetIds = [inputs.image, inputs.endImage, inputs.video, inputs.audio, inputs.mask, ...inputs.references].flatMap((a) => a?.id ?? []);
    return { provider: model.provider, model: model.id, capability: model.capability, ...(prompt && { prompt }), params, ...(costUsd !== undefined && { costUsd }), jobId: job.id, ...(sourceAssetIds.length && { sourceAssetIds }) };
  }

  private async deliver(run: Run, { media: file, patch }: Made, costUsd: number | undefined): Promise<Asset> {
    const { job } = run.ctx;
    const { media } = this.options.services;
    const { files } = await media.asset(job.projectId, job.assetId!);
    if (!files.original && 'path' in file && !(await exists(file.path))) throw new ServerError('not_found', 'it is not on this computer any more.', undefined, 404);
    return media.fulfil(job.projectId, job.assetId!, file, { ...patch, ai: this.origin(run, costUsd) });
  }

  /** The parts of a recording get their places in the library only now. Which they are is kept, so that a job that goes on after a restart does not bring them twice. */
  private async deliverParts(run: Run, parts: Part[], costUsd: number | undefined): Promise<Pick<Job, 'assetIds' | 'message'>> {
    const { ctx: { job, state, save }, ask } = run;
    const { media } = this.options.services;
    const source = await media.asset(job.projectId, job.assetId!);
    const rights = rightsOf(ask, [source]);
    const ai = this.origin(run, costUsd && costUsd / parts.length);
    const ids = (state.parts ??= []);
    const sounds: Asset[] = [];
    for (const [i, part] of parts.entries()) {
      if (!ids[i]) {
        const { id } = await media.reserve(job.projectId, {
          kind: 'audio', name: partName(source.name, part, parts), role: PARTS[part.kind], binId: source.binId, ...(part.about && { description: part.about }), ...(rights && { rights }), ...(source.syntheticPerson && { syntheticPerson: true }), ai,
        });
        ids[i] = id;
        await save(state);
      }
      sounds.push(await media.fulfil(job.projectId, ids[i]!, { url: part.url }, { ai }));
    }
    const { late, message } = await this.compare(run, source, sounds);
    // With several voices nobody knows which of them says what.
    const [voice, second] = sounds.filter((_, i) => parts[i]!.kind === 'voice');
    if (voice && !second) await this.sameWords(job.projectId, source, voice, Number(ask.params.from ?? 0) - late);
    return { assetIds: sounds.map((s) => s.id), ...(message && { message }) };
  }

  /**
   * Whether a result says everything at the moments of its recording. Services put a little silence before a sound or lose some, and a few hundredths of a
   * second are enough for words that no longer fit the lips. How much it is stays with the files. All parts together are what the recording was.
   */
  private async compare({ ctx: { job }, ask }: Run, recording: Asset, made: Asset[]): Promise<{ late: number; message: string }> {
    const { services: { media }, ffmpeg } = this.options;
    const from = Number(ask.params.from ?? 0);
    const sent = (Number(ask.params.to ?? 0) || recording.duration) - from;
    const odd = made.find((m) => Math.abs(m.duration - sent) > OTHER_LENGTH);
    const message = odd ? `"${odd.name}" is ${Math.abs(odd.duration - sent).toFixed(1)} seconds ${odd.duration < sent ? 'shorter' : 'longer'} than what was sent. Listen whether it still fits the picture.` : '';
    const read = async (id: string, file: 'audio' | 'original', start = 0) => readSamples(ffmpeg, ['-ss', String(start), '-t', String(Math.min(LISTENED, sent)), ...fromUs(await media.file(job.projectId, id, file))], ROUGH);
    try {
      const sounds = await Promise.all(made.map((m) => read(m.id, 'original')));
      const whole = sounds.reduce((most, s) => (s.length > most.length ? s : most)).map((_, i) => sounds.reduce((sum, s) => sum + (s[i] ?? 0), 0));
      const late = lateness(await read(recording.id, 'audio', from), whole, ROUGH);
      if (late) for (const { id, ai } of made) await media.note(job.projectId, id, { ai: { ...ai!, late } });
      return { late, message };
    } catch {
      // The result is there and paid for. Without the comparison it lies where the service says it does.
      return { late: 0, message };
    }
  }

  /** Whatever is spoken in the result, with its times, so that captions need no transcription. */
  private async caption({ ctx: { job }, ask, vendor }: Run, made: Made, asset: Asset, late: number): Promise<void> {
    const { model, prompt, inputs, params } = ask;
    if (model.capability === 'voiceover' || (model.script && !inputs.audio)) {
      const words = made.words ?? (await this.timeWords(prompt, await this.options.services.media.file(job.projectId, asset.id, 'original')));
      return this.keepWords(job.projectId, { assetId: asset.id, language: made.language ?? languageOf(params) ?? languageIn(spokenText(prompt)) ?? 'und', provider: vendor.id, words });
    }
    const from = Number(params.from ?? 0);
    if (inputs.video && KEEPS_SOUND.has(model.capability) && asset.hasAudio) return this.sameWords(job.projectId, inputs.video, asset, from);
    // In lip-sync the start and end are about the footage, and the voice is used from its beginning.
    if (inputs.audio && ['avatar', 'lipsync', 'clean-voice', 'change-voice'].includes(model.capability)) await this.sameWords(job.projectId, inputs.audio, asset, inputs.video ? 0 : from - late);
  }

  /** What is known to be said in the one file is said in the other too, from this second on. */
  private async sameWords(projectId: string, source: Pick<Asset, 'id'>, { id, duration }: Pick<Asset, 'id' | 'duration'>, from: number): Promise<void> {
    const known = await this.options.services.media.transcript(projectId, source.id);
    if (known) await this.keepWords(projectId, { assetId: id, language: known.language, provider: known.provider, words: wordsOfPart(known.words, from, duration) });
  }

  private async keepWords(projectId: string, transcript: Transcript): Promise<void> {
    if (transcript.words.length) await this.options.services.media.setTranscript(projectId, transcript.assetId, transcript);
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

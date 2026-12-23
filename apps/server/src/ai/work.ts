/**
 * One generation from start to end: remembers on disk every request that was sent, so that nothing is ever sent twice by
 * itself, waits for vendors that take minutes, and prepares the files that go in.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Asset } from '@cutroom/core';
import { ServerError, type JobContext, type Media, type PreparedFile } from '../contracts';
import { fromUs, type Ffmpeg } from '../ffmpeg';
import { Unreachable, VendorError, outcomeUnknown, type VendorHttp } from './http';
import type { Ask, Heard, Pace, Send, Task } from './model';

interface Step {
  /** Number of the paid request behind it, counted over the whole job. Steps that cost nothing have none. */
  sent?: number;
  /** Missing while the request is on its way. Found missing after a restart, nobody knows how it ended. */
  value?: unknown;
}

export interface WorkState {
  ask: Omit<Ask, 'model'> & { modelId: string };
  requestKey: string;
  /** Paid requests sent so far. The number names the charge in the spend ledger. */
  sent: number;
  /** Up to which of them it is clear what they cost: written into the ledger, or certainly nothing. */
  settled: number;
  steps: Record<string, Step>;
  /** What was changed about the request. Shown with the job. */
  notes: string;
  /** Someone cancelled, and the vendor did not say whether it still could be stopped. */
  stopAsked?: boolean;
  /** Finished parts of a long transcription. */
  heard?: Heard[];
  /** Library entries of the parts of a recording, in the order of the service. */
  parts?: string[];
}

export const newState = ({ model, ...ask }: Ask, notes: string[] = []): WorkState => ({ ask: { ...ask, modelId: model.id }, requestKey: randomUUID(), sent: 0, settled: 0, steps: {}, notes: notes.join(' ') });

export const inDoubt = ({ steps }: WorkState): boolean => Object.values(steps).some((step) => !('value' in step));

/** Something was sent and may still turn into a result, so carrying on costs nothing more. */
export const isUnderWay = ({ steps }: WorkState): boolean => Object.values(steps).some((step) => step.sent);

/** Nothing is running at the vendor any more: the next try is a new request. */
export function startAfresh(state: WorkState): void {
  Object.assign(state, { steps: {}, requestKey: randomUUID(), settled: state.sent, stopAsked: false, parts: [] });
}

/** The server is shutting down. Work at a vendor carries on and is picked up at the next start. */
export const isClosing = (signal: AbortSignal): boolean => signal.aborted && (signal.reason as ServerError | undefined)?.code === 'closing';

export interface Tools {
  media: Media;
  ffmpeg: Ffmpeg;
  tempDir: string;
}

export interface Work {
  task: Task;
  /** Tells the vendor to stop. True when it confirmed that the job will not run. */
  stop(http: VendorHttp): Promise<boolean>;
}

const DEFAULT_PACE = { first: 3, factor: 1.4, slowest: 15, limit: 30 * 60 };

export function openWork(ask: Ask, ctx: JobContext<WorkState>, http: VendorHttp, { media, ffmpeg, tempDir }: Tools): Work {
  const { state, signal } = ctx;
  const { projectId } = ctx.job;
  const stops: ((http: VendorHttp) => Promise<boolean>)[] = [];
  let sentNow = false;

  const mark = (name: string, step: Step | null): Promise<void> => {
    if (step) state.steps[name] = step;
    else delete state.steps[name];
    return ctx.save(state);
  };

  async function once<T>(name: string, make: (send: Send) => Promise<T>): Promise<T> {
    const kept = state.steps[name];
    if (kept && 'value' in kept) return kept.value as T;
    let sent: number | undefined;
    let accepted = false;
    const send: Send = async (path, call) => {
      accepted = false;
      sentNow = true;
      sent = ++state.sent;
      await mark(name, { sent });
      try {
        const reply = await http.submit(path, { ...call, waiting: (message) => ctx.progress(null, message) });
        accepted = true;
        return reply;
      } catch (error) {
        // Turned down, or never arrived there.
        if (error instanceof VendorError || error instanceof Unreachable) state.settled = sent;
        throw error;
      }
    };
    try {
      const value = await make(send);
      await mark(name, { ...(sent && { sent }), value });
      return value;
    } catch (error) {
      const unanswered = !accepted && state.sent > state.settled;
      // Stays marked as sent, because that is all anybody knows.
      if (unanswered && (isClosing(signal) || (error as ServerError).code === 'unknown')) throw error;
      await mark(name, null);
      if (!accepted || error instanceof VendorError || signal.aborted) throw error;
      throw outcomeUnknown(http.site, `${http.site.name} took the request, but its answer could not be used (${(error as Error).message})`);
    }
  }

  async function poll<T>(look: () => Promise<T | null>, pace: Pace = {}): Promise<T> {
    const { first, factor, slowest, limit } = { ...DEFAULT_PACE, ...pace };
    // Counts the time spent waiting, not the time on the clock: a laptop that slept for an hour has not waited for one.
    let waited = 0;
    let pause = sentNow ? first : 0;
    while (waited <= limit) {
      await http.pause(pause * 1000);
      waited += pause;
      try {
        const found = await look();
        if (found !== null) return found;
      } catch (error) {
        if (!(error instanceof Unreachable)) throw error;
        ctx.progress(null, `${http.site.name} cannot be reached at the moment. The work goes on there, and this keeps trying.`);
      }
      pause = Math.min(slowest, Math.max(first, pause * factor));
    }
    throw new ServerError(
      'vendor',
      `${http.site.name} has been working on this for ${Math.round(waited / 60)} minutes and is still not done.`,
      'Press Try again to keep waiting for the same job. It is not sent or charged a second time.',
      502,
    );
  }

  const temp = (ext: string) => join(tempDir, `${ctx.job.id}-${randomBytes(4).toString('hex')}.${ext}`);

  const range = (): { from?: number; to?: number } => {
    const from = Number(ask.params.from ?? 0);
    const to = Number(ask.params.to ?? 0);
    return { ...(from > 0 && { from }), ...(to > 0 && { to }) };
  };

  function need(asset: Asset | undefined, what: string): Asset {
    if (!asset) throw new ServerError('invalid', `This needs ${what}.`, undefined, 422);
    return asset;
  }

  const task: Task = {
    ...ask,
    http,
    signal,
    ffmpeg,
    get requestKey() {
      return state.requestKey;
    },
    once,
    poll,
    temp,
    onStop: (stop) => void stops.push(stop),
    progress: (value, message) => ctx.progress(value, message),
    picture: (asset, { maxSide = 2048, maxBytes = 20e6, type = asset.hasAlpha ? 'png' : 'jpg' } = {}) => media.prepare(projectId, asset.id, 'image', { maxSide, maxBytes, type }),
    clip: ({ maxSide = 1920, fine } = {}) => media.prepare(projectId, need(ask.inputs.video, 'a video').id, 'video', { maxSide, ...(fine && { fine }), ...range() }),
    async sound() {
      const { id } = need(ask.inputs.audio, 'a sound file');
      // In lip-sync the start and end belong to the footage.
      const { from = 0, to } = ask.inputs.video ? {} : range();
      const path = temp('mp3');
      const source = await media.file(projectId, id, 'audio');
      await ffmpeg.run(['-ss', String(from), ...(to ? ['-t', String(to - from)] : []), ...fromUs(source), '-vn', '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', path], { signal });
      return described(ffmpeg, path, 'audio/mpeg');
    },
    async mask(like, change = 'white') {
      const drawn = await media.prepare(projectId, need(ask.inputs.mask, 'a mask picture').id, 'image', { type: 'png', maxSide: Math.max(like.width, like.height) });
      const path = temp('png');
      const fit = `scale=${like.width}:${like.height}:flags=neighbor,format=gray`;
      const filter =
        change === 'see-through'
          ? `[0:v]${fit},negate[keep];color=black:size=${like.width}x${like.height},format=rgba[empty];[empty][keep]alphamerge`
          : `[0:v]${fit}${change === 'black' ? ',negate' : ''}`;
      await ffmpeg.run([...fromUs(drawn.path), '-filter_complex', filter, '-frames:v', '1', path], { signal });
      return described(ffmpeg, path, 'image/png');
    },
  };

  return {
    task,
    async stop(calm) {
      if (!stops.length) return false;
      const answers = await Promise.allSettled(stops.map((stop) => stop(calm)));
      return answers.every((a) => a.status === 'fulfilled' && a.value);
    },
  };
}

interface Probe {
  format: { duration?: string; size?: string };
  streams: { width?: number; height?: number }[];
}

export async function described(ffmpeg: Ffmpeg, path: string, mime: string): Promise<PreparedFile> {
  const { format, streams } = await ffmpeg.probe<Probe>(['-show_entries', 'format=duration,size:stream=width,height', ...fromUs(path)]);
  const { width = 0, height = 0 } = streams[0] ?? {};
  return { path, mime, sizeBytes: Number(format.size ?? 0), width, height, duration: Number(format.duration ?? 0) };
}

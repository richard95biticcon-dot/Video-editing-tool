/** Makes one file. The only place that talks to the engine and to the export addresses of the server. */
import { exactFps, toXmeml, withAiNote, type Asset, type ExportAck, type ExportLeft, type Job, type Project, type Settings } from '@cutroom/core';
import type { ExportSink } from '@cutroom/engine';
import { api, ApiFailure, mediaUrl, offline, socketUrl } from '../lib/api';
import { fontsBeside } from '../state/fonts';
import type { Work } from '../state/tasks';
import { HAND, onlyFor, readOrder, type KeptOrder } from './order';
import { cuesOf, formatOf, onlyIn, planOf, stillFrame, stretchOf, toFile, type ExportSettings, type Quality } from './settings';

export interface Order extends KeptOrder {
  dataDir: string;
  ffmpeg: Settings['ffmpeg'];
}

export interface Made {
  fileName: string;
  sizeBytes: number;
  url: string;
  /** The export on the server. Left out when this window wrote the file, which then went to the downloads of the browser. */
  jobId?: string;
  width?: number;
  height?: number;
  seconds?: number;
  loudness?: { integrated: number; truePeak: number };
  /** Its cover lies beside it. */
  cover?: boolean;
  /** Seconds from the first frame to the last. */
  took?: number;
  /** What another program will not see. */
  lost?: string[];
}

/** Large, and only needed once something is exported. */
const loadEngine = () => import('@cutroom/engine');

/** Whether the server writes it, from what a window draws and mixes. The rest is made by this window alone, in a moment. */
export function byServer({ settings, ffmpeg }: Pick<Order, 'settings' | 'ffmpeg'>): boolean {
  const { server, alone } = formatOf(settings.format);
  return !!server && (!!ffmpeg || !alone);
}

export function makeFile(order: Order, work: Work): Promise<Made> {
  const { part } = formatOf(order.settings.format);
  if (part === 'captions') return captions(order);
  if (part === 'edit') return edit(order);
  return part === 'still' ? still(order, work) : sound(order, work);
}

// ---------------------------------------------------------------------------------------------------------------------
// Video, GIF and sound: drawn and mixed here, written by the server

/** Bits per second and pixel when the browser encodes the picture. */
const BROWSER_BITS: Record<Quality, number> = { draft: 0.2, standard: 0.45, high: 1 };
/** Share of the progress bar for the frames. Writing the file takes the rest. */
const FRAMES_SHARE = 0.97;
const WRITING = 'Writing the file';
const SHOW_MS = 200;
/** When the server goes away, the files it was sending break off as well. Which of the two is noticed first is chance. */
const NOTICED_MS = 500;

/** Asks the server for a file, and leaves everything there that a window needs to draw it. */
export async function leaveWithServer({ project, sequenceId, name, settings, ffmpeg }: Order): Promise<Job> {
  const { request } = planOf(project, sequenceId, name, settings, ffmpeg?.encoders);
  return (await api.startExport(project.id, { ...request, order: { project: onlyFor(project, sequenceId), sequenceId, name, settings } satisfies KeptOrder })).job;
}

/** What the drawing tells about a file. */
export type Drawn = Pick<Made, 'loudness' | 'took'>;

/** Draws and mixes what the server does not have yet, from the first frame or from where another window stopped. */
export async function draw({ job: { id }, request, kept, ...there }: ExportLeft, { signal: stop, progress }: Work, tell: (drawn: Drawn) => void): Promise<void> {
  const { project: original, sequenceId, settings } = readOrder(there.order);
  const { project, stretch, every } = planOf(original, sequenceId, '', settings);
  const [noPicture, noSound, noCover] = [kept < request.frames, request.hasAudio && !there.sound, request.cover && !there.cover];
  if (!noPicture && !noSound && !noCover) return progress(null, WRITING);
  const engine = await loadEngine();
  // First of all: as long as it is open, no other window begins with the same.
  const line = await FrameLine.open(id, kept, stop);
  const { signal } = line;
  const base = { project, sequenceId, mediaUrl, signal, ...stretch };
  const fontsDone = fontsBeside(project.assets);
  try {
    // The sound comes before the picture: it is quick, and a file that cannot be read shows up before minutes of drawing.
    if (noSound) {
      progress(null, 'Mixing the sound');
      const mix = await engine.renderMix({ ...base, ...onlyIn(settings) });
      tell({ loudness: engine.measureLoudness(mix) });
      await api.exportAudio(id, engine.encodeWav(mix, settings.quality === 'high' ? 24 : 16));
    }
    if (noCover) {
      const { coverPicture } = await import('../editor/cover/picture');
      // The same whatever stretch, size or frame rate the video gets.
      await api.exportCover(id, await coverPicture(original, sequenceId, original.sequences[sequenceId]!.cover!, { aiNote: settings.aiNote, signal }));
    }
    if (!noPicture) return progress(null, WRITING);
    const [before, all] = [kept * every, stretch.to - stretch.from];
    const started = performance.now();
    let index = 0;
    let shown = 0;
    progress((before / all) * FRAMES_SHARE, kept ? `Carrying on at frame ${before + 1} of ${all}` : 'Drawing the first frame');
    await engine.exportFrames({ ...base, from: stretch.from + before, width: request.width, height: request.height, transport: request.transport, bitrate: Math.round(request.width * request.height * exactFps(project.sequences[sequenceId]!.fps) ** 0.75 * BROWSER_BITS[settings.quality]), onProgress: (done, total) => {
      const now = performance.now();
      if (now - shown < SHOW_MS && done < total) return;
      shown = now;
      progress(((before + done) / all) * FRAMES_SHARE, done < total ? `${left(started, done, total)}Frame ${before + done} of ${all}` : WRITING);
    } }, { write: (chunk) => (index++ % every ? Promise.resolve() : line.write(chunk)) });
    await line.end();
    if (!kept) tell({ took: (performance.now() - started) / 1000 });
  } catch (error) {
    if (!signal.aborted) await new Promise((resolve) => setTimeout(resolve, NOTICED_MS));
    signal.throwIfAborted();
    throw error;
  } finally {
    fontsDone();
    line.close();
  }
}

/** The finished file, with what is known about it. */
export const madeBy = (job: Job, { width, height, frames, fps: [num, den], cover }: ExportLeft['request'], drawn: Drawn): Made => ({
  jobId: job.id, fileName: job.fileName!, sizeBytes: job.sizeBytes ?? 0, url: job.downloadUrl ?? '', seconds: (frames * den) / num,
  ...(width ? { width, height } : {}), ...drawn, ...(cover ? { cover } : {}),
});

/** "About 2 min left. " once that can be told. */
function left(started: number, done: number, total: number): string {
  const elapsed = (performance.now() - started) / 1000;
  if (elapsed < 2 || done < 10) return '';
  const seconds = (elapsed / done) * (total - done);
  return `About ${seconds < 55 ? `${Math.max(5, Math.ceil(seconds / 5) * 5)} s` : `${Math.round(seconds / 60)} min`} left. `;
}

/** Messages on their way without an answer. More would only fill up memory. */
const IN_FLIGHT = 3;

/** The socket that carries the frames. Every message is answered once it is written, which sets the pace. */
class FrameLine implements ExportSink {
  /** The server answers the call itself, too: from then on the line belongs to this window. */
  private unanswered = 1;
  private readonly over = new AbortController();
  private readonly waiting: (() => void)[] = [];

  private constructor(private readonly socket: WebSocket) {
    socket.onmessage = ({ data }) => {
      const { error } = JSON.parse(data as string) as ExportAck;
      if (error) this.fail(error.code === 'closing' ? offline() : new ApiFailure(error.code, error.message, error.hint, 0));
      this.unanswered--;
      this.wake();
    };
    socket.onclose = () => this.fail(offline());
  }

  /** `from` is the first frame that will come. */
  static async open(jobId: string, from: number, signal: AbortSignal): Promise<FrameLine> {
    const line = new FrameLine(new WebSocket(socketUrl(`/api/exports/${jobId}/frames?${new URLSearchParams({ from: String(from), hand: HAND })}`)));
    signal.addEventListener('abort', () => line.fail(signal.reason as Error), { once: true, signal: line.signal });
    try {
      await line.end();
      return line;
    } catch (error) {
      line.close();
      throw error;
    }
  }

  /** Aborted when the server does not take any more, with the reason. */
  get signal(): AbortSignal {
    return this.over.signal;
  }

  async write(chunk: Uint8Array): Promise<void> {
    this.signal.throwIfAborted();
    this.socket.send(chunk as Uint8Array<ArrayBuffer>);
    this.unanswered++;
    await this.until(() => this.unanswered < IN_FLIGHT);
  }

  /** Resolves when the server has written everything. */
  end(): Promise<void> {
    return this.until(() => this.unanswered === 0);
  }

  close(): void {
    this.fail(new Error('This export is over.'));
    this.socket.close(1000);
  }

  private fail(error: Error): void {
    this.over.abort(error);
    this.wake();
  }

  private wake(): void {
    for (const go of this.waiting.splice(0)) go();
  }

  private async until(met: () => boolean): Promise<void> {
    for (;;) {
      this.signal.throwIfAborted();
      if (met()) return;
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// What this window writes by itself

/** Hands a file to the browser, which puts it with the other downloads. */
export function save(file: Blob, fileName: string): Made {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  return { fileName, sizeBytes: file.size, url };
}

async function sound(order: Order, { signal, progress }: Work): Promise<Made> {
  const { project, stretch, request } = planOf(order.project, order.sequenceId, order.name, order.settings);
  const { renderMix, measureLoudness, encodeWav } = await loadEngine();
  progress(null, 'Mixing the sound');
  const mix = await renderMix({ project, sequenceId: order.sequenceId, mediaUrl, signal, ...stretch, ...onlyIn(order.settings) });
  const file = new Blob([encodeWav(mix, request.quality === 'high' ? 24 : 16)], { type: 'audio/wav' });
  return { ...save(file, `${order.name}.wav`), seconds: mix.duration, loudness: measureLoudness(mix) };
}

/** The frame at `settings.at`, or the last one when that lies behind the end. */
export async function stillOf(project: Project, sequenceId: string, { at, format, clear }: ExportSettings, size: { width: number; height: number }, signal: AbortSignal): Promise<Blob> {
  const { ext, clear: canBeClear } = formatOf(format);
  const seq = project.sequences[sequenceId]!;
  const { renderStills } = await loadEngine();
  const [picture] = await renderStills({ project, sequenceId, mediaUrl, frames: [stillFrame(seq, at)], ...size, type: ext === 'jpg' ? 'image/jpeg' : 'image/png', transparent: !!canBeClear && clear, signal });
  return picture!;
}

async function still({ project: original, sequenceId, name, settings }: Order, { signal }: Work): Promise<Made> {
  const { project, request: { width, height, madeWithAi } } = planOf(original, sequenceId, name, settings);
  let picture = await stillOf(project, sequenceId, settings, { width, height }, signal);
  if (madeWithAi) picture = new Blob([withAiNote(new Uint8Array(await picture.arrayBuffer()), madeWithAi)], { type: picture.type });
  return { ...save(picture, `${name}.${formatOf(settings.format).ext}`), width, height };
}

async function captions({ project, sequenceId, name, settings }: Order): Promise<Made> {
  const seq = project.sequences[sequenceId]!;
  const { ext } = formatOf(settings.format);
  return save(new Blob([toFile(cuesOf(project, seq, stretchOf(seq, settings.range)), settings.format)], { type: 'text/plain' }), `${name}.${ext}`);
}

/** Address of a media file on this computer, the way other editors want it. */
function addressOf(project: Project, dataDir: string, { id, linkedPath, files }: Asset): string {
  const copied = decodeURIComponent((files.original ?? '').split('?')[0]!.split('/').at(-1)!);
  const path = (linkedPath ?? `${dataDir}/projects/${project.id}/media/${id}/${copied}`).replace(/\\/g, '/').replace(/^\//, '');
  return `file://localhost/${path.split('/').map(encodeURIComponent).join('/')}`;
}

async function edit({ project, sequenceId, name, dataDir }: Order): Promise<Made> {
  const { xml, lost } = toXmeml(project, project.sequences[sequenceId]!, (asset) => addressOf(project, dataDir, asset));
  return { ...save(new Blob([xml], { type: 'application/xml' }), `${name}.xml`), lost };
}

/** What the edit file will leave out, to say so before it is made. */
export const lostIn = (project: Project, sequenceId: string): string[] => toXmeml(project, project.sequences[sequenceId]!, () => '').lost;

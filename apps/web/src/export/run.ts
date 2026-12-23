/** Makes one file. The only place that talks to the engine and to the export addresses of the server. */
import { exactFps, toXmeml, withAiNote, type Asset, type ExportAck, type ExportRequest, type Project, type Settings } from '@cutroom/core';
import type { ExportSink } from '@cutroom/engine';
import { api, ApiFailure, mediaUrl, offline, socketUrl } from '../lib/api';
import type { Work } from '../state/tasks';
import { cuesOf, formatOf, onlyIn, planOf, stillFrame, stretchOf, toFile, type ExportSettings, type Quality } from './settings';

export interface Order {
  /** As it was when the person asked for the file, so editing can go on. */
  project: Project;
  sequenceId: string;
  /** Without the ending. */
  name: string;
  settings: ExportSettings;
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

export function makeFile(order: Order, work: Work): Promise<Made> {
  const { part, server, alone } = formatOf(order.settings.format);
  if (part === 'captions') return captions(order);
  if (part === 'edit') return edit(order);
  if (part === 'still') return still(order, work);
  return server && (order.ffmpeg || !alone) ? onServer(order, work) : sound(order, work);
}

// ---------------------------------------------------------------------------------------------------------------------
// Video, GIF and sound: drawn and mixed here, written by the server

/** Bits per second and pixel when the browser encodes the picture. */
const BROWSER_BITS: Record<Quality, number> = { draft: 0.2, standard: 0.45, high: 1 };
/** Share of the progress bar for the frames. Writing the file takes the rest. */
const FRAMES_SHARE = 0.97;
const SHOW_MS = 200;

async function onServer(order: Order, { signal, progress }: Work): Promise<Made> {
  const { sequenceId, settings, ffmpeg } = order;
  const { project, stretch, every, request } = planOf(order.project, sequenceId, order.name, settings, ffmpeg?.encoders);
  const engine = await loadEngine();
  const base = { project, sequenceId, mediaUrl, signal, ...stretch };
  const hasPicture = formatOf(settings.format).part === 'video';

  // The sound comes first: it is quick, and a file that cannot be read shows up before minutes of drawing.
  let wav: Uint8Array<ArrayBuffer> | null = null;
  let loudness: Made['loudness'];
  if (request.hasAudio) {
    progress(null, 'Mixing the sound');
    const mix = await engine.renderMix({ ...base, ...onlyIn(settings) });
    loudness = engine.measureLoudness(mix);
    wav = engine.encodeWav(mix, settings.quality === 'high' ? 24 : 16);
  }
  const cover = request.cover ? await coverOf(order, signal) : null;

  const { job } = await api.startExport(project.id, request);
  // Otherwise the server would go on waiting for frames, or finish a file nobody wants any more. What went wrong stays in the list of this window.
  const cancel = () => void api.cancelJob(job.id).catch(() => {}).then(() => api.dismissJob(job.id)).catch(() => {});
  signal.addEventListener('abort', cancel, { once: true });
  try {
    signal.throwIfAborted();
    if (wav) await api.exportAudio(job.id, wav);
    wav = null;
    if (cover) await api.exportCover(job.id, cover);
    const started = performance.now();
    if (hasPicture) {
      progress(0, 'Drawing the first frame');
      const line = await FrameLine.open(job.id, signal);
      try {
        let index = 0;
        let shown = 0;
        await engine.exportFrames({ ...base, width: request.width, height: request.height, transport: request.transport, bitrate: Math.round(request.width * request.height * exactFps(project.sequences[sequenceId]!.fps) ** 0.75 * BROWSER_BITS[settings.quality]), onProgress: (done, total) => {
          const now = performance.now();
          if (now - shown < SHOW_MS && done < total) return;
          shown = now;
          progress((done / total) * FRAMES_SHARE, done < total ? `${left(started, done, total)}Frame ${done} of ${total}` : 'Writing the file');
        } }, { write: (chunk) => (index++ % every ? Promise.resolve() : line.write(chunk)) });
        await line.end();
      } finally {
        line.close();
      }
    } else progress(null, 'Writing the file');
    const took = (performance.now() - started) / 1000;
    const { job: done } = await api.finishExport(job.id);
    const seconds = (request.frames * request.fps[1]) / request.fps[0];
    return { jobId: job.id, fileName: done.fileName ?? order.name, sizeBytes: done.sizeBytes ?? 0, url: done.downloadUrl ?? '', seconds, ...(hasPicture ? { width: request.width, height: request.height, took } : {}), ...(loudness ? { loudness } : {}), ...(cover ? { cover: true } : {}) };
  } catch (error) {
    if (!signal.aborted) cancel();
    throw error;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

/** The same whatever stretch, size or frame rate the video gets. */
const coverOf = async ({ project, sequenceId, settings: { aiNote } }: Order, signal: AbortSignal): Promise<Blob> =>
  (await import('../editor/cover/picture')).coverPicture(project, sequenceId, project.sequences[sequenceId]!.cover!, { aiNote, signal });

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
  private unanswered = 0;
  private failure: Error | null = null;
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

  static open(jobId: string, signal: AbortSignal): Promise<FrameLine> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(socketUrl(`/api/exports/${jobId}/frames`));
      socket.binaryType = 'arraybuffer';
      const line = new FrameLine(socket);
      signal.addEventListener('abort', () => line.fail(signal.reason as Error), { once: true });
      socket.onopen = () => resolve(line);
      line.until(() => false).catch(reject);
    });
  }

  async write(chunk: Uint8Array): Promise<void> {
    if (this.failure) throw this.failure;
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
    this.failure ??= error;
    this.wake();
  }

  private wake(): void {
    for (const go of this.waiting.splice(0)) go();
  }

  private async until(met: () => boolean): Promise<void> {
    for (;;) {
      if (this.failure) throw this.failure;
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

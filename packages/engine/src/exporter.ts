/** Draws frames for good: stills, sheets of frames for people and AI to look at, and every frame of an export. */
import { clockTime, exactFps, fpsRational, heardMedia, makeClip, makeProject, makeSequence, makeTrack, mediaNeeds, type Asset, type MediaNeed, type Project, type Sequence } from '@cutroom/core';
import type { Compositor, ExportOptions, ExportSink, MediaUrl, StillOptions } from './contract';
import { createCompositor, cubeLut, loadFonts } from './gl/index';
import { Pictures } from './media/pictures';

type Bytes = Uint8Array<ArrayBuffer>;

/** Frames decoded ahead of the one being drawn. */
const AHEAD = 6;
/** Frames on their way back from the graphics card. More would only cost memory. */
const IN_FLIGHT = 3;
/** Up to this short side the small copies made for editing are sharp enough. */
const PROXY_SIDE = 540;
/** A frame that is lost this often to resets of the graphics card will not come any more. */
const ATTEMPTS = 5;
const RESET_MS = 15_000;

function sequenceOf(project: Project, sequenceId: string): Sequence {
  const seq = project.sequences[sequenceId];
  if (!seq) throw new Error('This sequence is no longer in the project. Open another one and try again.');
  return seq;
}

/** Colour tables used by a sequence and those nested in it. */
function lutsOf(project: Project, sequenceId: string, seen = new Set<string>()): Asset[] {
  if (seen.has(sequenceId)) return [];
  seen.add(sequenceId);
  const clips = (project.sequences[sequenceId]?.tracks ?? []).flatMap((track) => track.clips).filter((clip) => clip.enabled);
  return clips.flatMap((clip) => {
    const lut = clip.color.lut ? project.assets[clip.color.lut] : undefined;
    return [...(lut ? [lut] : []), ...(clip.sequenceId ? lutsOf(project, clip.sequenceId, seen) : [])];
  });
}

/** Files whose waveform is drawn: everything that is heard where there is a sound wave. */
function wavesOf(project: Project, sequenceId: string, seen = new Set<string>()): Asset[] {
  const seq = project.sequences[sequenceId];
  if (!seq || seen.has(sequenceId)) return [];
  seen.add(sequenceId);
  const clips = seq.tracks.flatMap((track) => track.clips).filter((clip) => clip.enabled);
  return [...(clips.some((clip) => clip.card?.template === 'wave') ? heardMedia(project, seq) : []), ...clips.flatMap((clip) => (clip.sequenceId ? wavesOf(project, clip.sequenceId, seen) : []))];
}

/** Rejects as soon as the signal says stop, whatever the job is still doing. */
async function orStop<T>(job: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return job;
  job.catch(() => {});
  signal.throwIfAborted();
  let stop = () => {};
  const stopped = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason as Error);
    signal.addEventListener('abort', stop);
  });
  try {
    return await Promise.race([job, stopped]);
  } finally {
    signal.removeEventListener('abort', stop);
  }
}

export interface RoomOptions {
  project: Project;
  sequenceId: string;
  mediaUrl: MediaUrl;
  width: number;
  height: number;
  quality: 'preview' | 'full';
  transparent?: boolean | undefined;
  without?: ReadonlySet<string> | undefined;
  signal?: AbortSignal | undefined;
}

/** Draws frames on a canvas and with decoders of its own, so nothing on screen is disturbed. What leaves it is complete. */
class Darkroom {
  private readonly seq: Sequence;
  private readonly canvas: OffscreenCanvas;
  private readonly compositor: Compositor;
  private readonly pictures: Pictures;
  /** Settles when the graphics card is back after a reset. Null while all is well. */
  private away: Promise<void> | null = null;

  constructor(private readonly options: RoomOptions) {
    const { project, sequenceId, mediaUrl, width, height, quality } = options;
    this.seq = sequenceOf(project, sequenceId);
    this.canvas = new OffscreenCanvas(width, height);
    this.compositor = createCompositor(this.canvas);
    this.pictures = new Pictures({ mediaUrl, quality, parseLut: cubeLut });
    this.canvas.addEventListener('webglcontextlost', () => {
      this.away = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('The graphics card stopped working. Close other programs that use it, reload the page and try again.')), RESET_MS);
        this.compositor.onRestored = () => {
          clearTimeout(timer);
          this.away = null;
          resolve();
        };
      });
      this.away.catch(() => {});
    });
  }

  /** Pixels of each frame in turn. Reading one back overlaps with drawing the next ones. */
  async *develop(frames: readonly number[], format: 'rgba' | 'nv12'): AsyncGenerator<Bytes> {
    const { project, sequenceId, signal } = this.options;
    await orStop(Promise.all([loadFonts(project, sequenceId), this.pictures.loadLuts(lutsOf(project, sequenceId), signal), this.pictures.loadWaves(wavesOf(project, sequenceId), signal)]), signal);
    const reading: Promise<Bytes>[] = [];
    let drawn = 0;
    let failures = 0;
    for (let done = 0; done < frames.length; ) {
      while (drawn < frames.length && reading.length < IN_FLIGHT) {
        await this.draw(frames[drawn]!, frames.slice(drawn + 1, drawn + 1 + AHEAD));
        const read = format === 'nv12' ? this.compositor.readNv12() : this.compositor.readRgba();
        read.catch(() => {});
        reading.push(read);
        drawn++;
      }
      let pixels: Bytes;
      try {
        pixels = await orStop(reading.shift()!, signal);
      } catch (error) {
        signal?.throwIfAborted();
        if (++failures >= ATTEMPTS) throw error;
        // The graphics card was reset, and what it was working on is gone. Those frames are drawn again, once the news
        // of the reset has had time to arrive.
        await Promise.allSettled(reading.splice(0));
        await new Promise((resolve) => setTimeout(resolve, 50 * failures));
        drawn = done;
        continue;
      }
      failures = 0;
      done++;
      yield pixels;
    }
  }

  dispose(): void {
    this.pictures.dispose();
    this.compositor.dispose();
  }

  /** Draws one frame from exactly the right pictures, and gets the pictures of the next ones going. */
  private async draw(frame: number, next: readonly number[]): Promise<void> {
    const { project, sequenceId, transparent = false, without, signal } = this.options;
    const needs = (f: number): MediaNeed[] => mediaNeeds(project, this.seq, f);
    await this.pictures.load(project, needs(frame), next.map(needs), signal);
    if (this.away) await orStop(this.away, signal);
    const lost = this.compositor.render(project, sequenceId, frame, this.pictures, { transparent, ...(without ? { without } : {}) }).missing[0];
    // In the first moments of a reset nothing can be drawn. Reading that frame back fails, and it gets another try.
    if (lost && !this.canvas.getContext('webgl2')?.isContextLost()) throw new Error(`Frame ${frame} is not complete, because the picture of "${project.assets[lost.assetId]?.name ?? 'a clip'}" is missing there. Import the file again, or replace the clip.`);
  }
}

/** For whoever wants to set the pace: nothing is drawn while nobody asks for the next frame. */
export const openDarkroom = (options: RoomOptions): Pick<Darkroom, 'develop' | 'dispose'> => new Darkroom(options);

// ---------------------------------------------------------------------------------------------------------------------
// Stills

export interface StillsOptions extends StillOptions {
  project: Project;
  sequenceId: string;
  mediaUrl: MediaUrl;
  frames: number[];
  signal?: AbortSignal;
}

const pixels = (size: number): number => Math.max(1, Math.round(size));

/** Every frame as an image, in turn. */
async function* images({ project, sequenceId, mediaUrl, frames, transparent, without, signal, ...size }: StillsOptions): AsyncGenerator<ImageData> {
  const seq = sequenceOf(project, sequenceId);
  const width = pixels(size.width);
  const height = pixels(size.height ?? (width * seq.height) / seq.width);
  const room = new Darkroom({ project, sequenceId, mediaUrl, width, height, quality: Math.min(width, height) <= PROXY_SIDE ? 'preview' : 'full', transparent, without, signal });
  try {
    for await (const { buffer } of room.develop(frames, 'rgba')) yield new ImageData(new Uint8ClampedArray(buffer), width, height);
  } finally {
    room.dispose();
  }
}

/** Finished pictures of single frames. */
export async function renderStills(options: StillsOptions): Promise<Blob[]> {
  const out: Blob[] = [];
  for await (const image of images(options)) {
    const canvas = new OffscreenCanvas(image.width, image.height);
    canvas.getContext('2d')!.putImageData(image, 0, 0);
    out.push(await canvas.convertToBlob({ type: options.type ?? 'image/png', quality: options.quality ?? 0.92 }));
  }
  return out;
}

/** Single frames as plain pixels, for measuring them. */
export async function renderPixels(options: StillsOptions): Promise<ImageData[]> {
  const out: ImageData[] = [];
  for await (const image of images(options)) out.push(image);
  return out;
}

export interface SheetOptions {
  project: Project;
  sequenceId: string;
  mediaUrl: MediaUrl;
  frames: number[];
  columns: number;
  cellWidth: number;
  signal?: AbortSignal;
}

/** Space between the cells of a sheet. */
const GAP = 4;

async function sheet({ columns, cellWidth, ...options }: SheetOptions, label: (index: number) => string): Promise<Blob> {
  const { project, sequenceId, frames } = options;
  if (!frames.length) throw new Error('There is nothing to show, because no moments were asked for. Name at least one.');
  const seq = sequenceOf(project, sequenceId);
  const across = Math.min(Math.max(1, columns), frames.length);
  const width = pixels(cellWidth);
  const height = pixels((width * seq.height) / seq.width);
  const size = Math.max(11, Math.round(Math.min(width, height) * 0.07));
  // Above each picture and never on it, where a logo or the first line of a title would be hidden from whoever judges the frame.
  const strip = frames.some((_, i) => label(i)) ? Math.ceil(size * 1.5) : 0;
  const canvas = new OffscreenCanvas(across * (width + GAP) + GAP, Math.ceil(frames.length / across) * (strip + height + GAP) + GAP);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `600 ${size}px ui-monospace, monospace`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  let i = 0;
  for await (const image of images({ ...options, width, height })) {
    const x = GAP + (i % across) * (width + GAP);
    const y = GAP + Math.floor(i / across) * (strip + height + GAP);
    ctx.putImageData(image, x, y + strip);
    ctx.fillText(label(i++), x + size / 2, y + strip / 2, width - size);
  }
  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
}

/** Frames of a sequence side by side, each with its time in seconds, which is what edits take. */
export async function contactSheet(options: SheetOptions): Promise<Blob> {
  const fps = exactFps(sequenceOf(options.project, options.sequenceId).fps);
  return sheet(options, (i) => `${(options.frames[i]! / fps).toFixed(2)} s`);
}

export interface AssetSheetOptions {
  asset: Asset;
  mediaUrl: MediaUrl;
  /** Seconds in the file. */
  times: number[];
  columns: number;
  cellWidth: number;
  signal?: AbortSignal;
}

/** Moments of one media file side by side, each marked with its time. A still has none, and stays as it is. */
export async function assetSheet({ asset, times, ...options }: AssetSheetOptions): Promise<Blob> {
  if (asset.kind !== 'video' && asset.kind !== 'image') throw new Error(`"${asset.name}" has no picture to look at. Choose a video or an image.`);
  // One frozen frame per moment, in a sequence made for the occasion.
  const clips = times.map((time, i) => makeClip(asset.kind === 'image' ? 'image' : 'video', { id: `moment${i}`, start: i, duration: 1, assetId: asset.id, sourceIn: Math.max(0, time), speed: 0, fit: 'contain' }));
  const seq = makeSequence({ width: asset.width || 1280, height: asset.height || 720, background: '#404040', tracks: [makeTrack('video', { clips })] });
  const project = makeProject(asset.name, 'edit', { assets: { [asset.id]: asset }, sequences: { [seq.id]: seq }, activeSequenceId: seq.id });
  return sheet({ ...options, project, sequenceId: seq.id, frames: times.map((_, i) => i) }, (i) => (asset.kind === 'image' ? '' : `${times[i]!.toFixed(2)} s (${clockTime(times[i]!)})`));
}

// ---------------------------------------------------------------------------------------------------------------------
// Export

/** H.264 levels as they are written in a codec string, with the blocks of 16 x 16 they allow per frame and per second. */
const LEVELS = [['1e', 1620, 40_500], ['1f', 3600, 108_000], ['28', 8192, 245_760], ['2a', 8704, 522_240], ['32', 22_080, 589_824], ['33', 36_864, 983_040], ['34', 36_864, 2_073_600], ['3c', 139_264, 4_177_920]] as const;
/** High, then what simpler encoders can do. */
const PROFILES = ['6400', '4d00', '42e0'];
const KEY_SECONDS = 2;
/** Frames waiting in the encoder. */
const QUEUE = 4;

async function encoderConfig(width: number, height: number, fps: number, bitrate: number): Promise<VideoEncoderConfig> {
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  const levels = LEVELS.filter(([, perFrame, perSecond]) => blocks <= perFrame && blocks * fps <= perSecond);
  if (typeof VideoEncoder !== 'undefined') {
    for (const profile of PROFILES) {
      for (const [level] of levels) {
        const config: VideoEncoderConfig = { codec: `avc1.${profile}${level}`, width, height, bitrate, framerate: fps, latencyMode: 'quality', avc: { format: 'annexb' } };
        if ((await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return config;
      }
    }
  }
  throw new Error(`This browser cannot encode H.264 video of ${width} x ${height} at ${Math.round(fps * 100) / 100} frames per second. Choose a smaller size, or let the server do the encoding.`);
}

/** Turns NV12 frames into an H.264 stream. */
class Encoder {
  private readonly encoder: VideoEncoder;
  private chunks: Bytes[] = [];
  private count = 0;
  private fail: (error: Error) => void = () => {};
  private readonly failed = new Promise<never>((_, reject) => (this.fail = reject));

  constructor(
    private readonly config: VideoEncoderConfig,
    private readonly rate: readonly [num: number, den: number],
  ) {
    this.failed.catch(() => {});
    this.encoder = new VideoEncoder({
      output: (chunk) => {
        const bytes = new Uint8Array(chunk.byteLength);
        chunk.copyTo(bytes);
        this.chunks.push(bytes);
      },
      error: ({ message }) => this.fail(new Error(`The browser stopped encoding the video (${message}). Start the export again, or let the server do the encoding.`)),
    });
    this.encoder.configure(config);
  }

  /** Takes the next frame, and returns what came out in the meantime: one chunk per frame, but some frames later. */
  async encode(pixels: Bytes): Promise<Bytes[]> {
    const [num, den] = this.rate;
    const at = (i: number) => Math.round((i * den * 1e6) / num);
    const { width: codedWidth, height: codedHeight } = this.config;
    const i = this.count++;
    while (this.encoder.encodeQueueSize >= QUEUE) await this.wait(new Promise<void>((resolve) => (this.encoder.ondequeue = () => resolve())));
    const colorSpace = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } as const;
    const frame = new VideoFrame(pixels, { format: 'NV12', codedWidth, codedHeight, timestamp: at(i), duration: at(i + 1) - at(i), colorSpace });
    try {
      this.encoder.encode(frame, { keyFrame: i % Math.round((KEY_SECONDS * num) / den) === 0 });
    } catch (error) {
      // After a failure, the reason the encoder gave says more than being told that it is closed.
      await Promise.race([this.failed, Promise.reject(error as Error)]);
    } finally {
      frame.close();
    }
    return this.chunks.splice(0);
  }

  /** The rest, which the encoder keeps until it knows that no more frames are coming. */
  async finish(): Promise<Bytes[]> {
    await this.wait(this.encoder.flush());
    return this.chunks.splice(0);
  }

  close(): void {
    if (this.encoder.state !== 'closed') this.encoder.close();
  }

  private wait(job: Promise<void>): Promise<void> {
    job.catch(() => {});
    return Promise.race([this.failed, job]);
  }
}

export interface FrameOptions extends ExportOptions {
  /** Leaves the background out. Unless told otherwise, RGBA frames do, because carrying alpha is what they are for. */
  transparent?: boolean;
}

/** Draws every frame between `from` and `to` and hands them to the sink in order. Throws, naming the media, rather than leave anything out. */
export async function exportFrames({ project, sequenceId, mediaUrl, width, height, from, to, transport, bitrate, signal, onProgress, transparent = transport === 'rgba' }: FrameOptions, sink: ExportSink): Promise<{ frames: number }> {
  signal?.throwIfAborted();
  if (transport !== 'rgba' && (width % 2 || height % 2)) throw new Error(`Video files need even sides, but the export is ${width} x ${height}. Pick a size with even numbers.`);
  const frames = Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
  const rate = fpsRational(sequenceOf(project, sequenceId).fps);
  const fps = rate[0] / rate[1];
  const encoder = transport === 'h264' ? new Encoder(await encoderConfig(width, height, fps, bitrate ?? Math.round(width * height * fps ** 0.75 * 0.45)), rate) : null;
  let written = 0;
  let writing = Promise.resolve();
  /** The next frame is drawn while one is being written. */
  const write = async (chunk: Bytes): Promise<void> => {
    await orStop(writing, signal);
    writing = sink.write(chunk).then(() => {
      written++;
      onProgress?.(written, frames.length);
    });
    writing.catch(() => {});
  };
  let room: Darkroom | null = null;
  try {
    room = new Darkroom({ project, sequenceId, mediaUrl, width, height, quality: 'full', transparent, signal });
    for await (const frame of room.develop(frames, transport === 'rgba' ? 'rgba' : 'nv12')) {
      for (const chunk of encoder ? await orStop(encoder.encode(frame), signal) : [frame]) await write(chunk);
    }
    for (const chunk of encoder ? await orStop(encoder.finish(), signal) : []) await write(chunk);
    await orStop(writing, signal);
  } finally {
    encoder?.close();
    room?.dispose();
  }
  if (written !== frames.length) throw new Error(`The browser encoded ${written} of ${frames.length} frames. Start the export again, or let the server do the encoding.`);
  return { frames: written };
}

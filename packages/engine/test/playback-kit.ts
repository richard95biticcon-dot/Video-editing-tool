/** What the playback suites share: the test clips as assets, and reading the frame number painted into a picture. */
import { makeAsset, makeClip, makeProject, makeSequence, makeTrack, type Asset, type Clip, type MediaFile, type Project, type Sequence, type Track } from '@cutroom/core';
import type { Picture } from '../src/contract';

export interface VideoFacts {
  width: number;
  height: number;
  fps: number;
  /** Number painted into the first frame. */
  first: number;
  /** Start time of every frame, as ffprobe reads it. */
  times: number[];
  duration: number;
  rotation?: number;
}

export interface Manifest {
  videos: Record<string, VideoFacts>;
  loudness: Record<string, { integrated: number; truePeak: number }>;
  talk: [number, number][];
}

export const media = (name: string): string => `/media/${name}`;
const list = await fetch(media('manifest.json'));
if (!list.ok) throw new Error('The test clips are missing. Make them first: node packages/engine/test/make-media.mjs');
export const manifest: Manifest = await list.json();
export const facts = (name: string): VideoFacts => manifest.videos[name]!;

export const mediaUrl = (asset: Asset, file: MediaFile): string | null => asset.files[file] ?? null;

export function videoAsset(name: string, fields: Partial<Asset> = {}): Asset {
  const f = manifest.videos[name];
  const turned = (f?.rotation ?? 0) % 180 !== 0;
  return makeAsset({ kind: 'video', name, width: (turned ? f?.height : f?.width) ?? 640, height: (turned ? f?.width : f?.height) ?? 360, fps: f?.fps ?? 30, duration: f?.duration ?? 10, files: { original: media(name) }, ...fields });
}

export const soundAsset = (name: string, duration: number, fields: Partial<Asset> = {}): Asset =>
  makeAsset({ kind: 'audio', name, duration, files: { original: media(name), audio: media(name) }, ...fields });

export const imageAsset = (name: string, width: number, height: number): Asset => makeAsset({ kind: 'image', name, width, height, files: { original: media(name) } });

let clips = 0;
export function clip(asset: Asset, start: number, duration: number, fields: Partial<Clip> = {}): Clip {
  return makeClip(asset.kind === 'lut' || asset.kind === 'font' ? 'video' : asset.kind, { id: `clp${++clips}`, start, duration, assetId: asset.id, ...fields });
}

export const videoTrack = (list: Clip[], fields: Partial<Track> = {}): Track => makeTrack('video', { clips: list, ...fields });
export const audioTrack = (list: Clip[], fields: Partial<Track> = {}): Track => makeTrack('audio', { clips: list, ...fields });

/** A project with one landscape sequence the size of the test clips. */
export function edit(assets: Asset[], tracks: Track[], fields: Partial<Sequence> = {}): { project: Project; seq: Sequence } {
  const seq = makeSequence({ width: 640, height: 360, tracks, ...fields });
  const project = makeProject('Test', 'edit', { assets: Object.fromEntries(assets.map((a) => [a.id, a])), sequences: { [seq.id]: seq }, activeSequenceId: seq.id });
  return { project, seq };
}

/** The number in a row of 16 blocks, or null when what is there is not a number. */
export function readBlocks(luma: (x: number, y: number) => number, width: number, height: number, row = 0): number | null {
  const y = Math.round(((row + 0.5) * height) / 9);
  const bits: number[] = Array.from({ length: 16 }, (_, i) => {
    const x = Math.round(((i + 0.5) * width) / 16);
    return (luma(x - 1, y) + luma(x + 1, y) + luma(x, y - 1) + luma(x, y + 1)) / 4 > 127 ? 1 : 0;
  });
  const n = bits.slice(2, 14).reduce((sum, bit) => sum * 2 + bit, 0);
  const ones = bits.slice(2, 14).filter(Boolean).length % 4;
  return bits[0] === 1 && bits[1] === 0 && bits[14]! * 2 + bits[15]! === ones ? n : null;
}

const canvas = new OffscreenCanvas(1, 1);
const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

/** Reads the number after turning the picture upright, the way the compositor would. */
export function numberIn(source: CanvasImageSource, width: number, height: number, { rotation = 0, row = 0 } = {}): number | null {
  if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
  const upright = rotation % 180 === 0;
  ctx.setTransform(1, 0, 0, 1, width / 2, height / 2);
  ctx.clearRect(-width / 2, -height / 2, width, height);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(source, ...(upright ? ([-width / 2, -height / 2, width, height] as const) : ([-height / 2, -width / 2, height, width] as const)));
  const { data } = ctx.getImageData(0, 0, width, height);
  return readBlocks((x, y) => data[(y * width + x) * 4 + 1]!, width, height, row);
}

export const numberOf = (p: Picture): number | null => numberIn(p.source as CanvasImageSource, p.width, p.height, { rotation: p.rotation });

/** The painted number of the frame that is on screen at a time in the file. */
export function expected(name: string, time: number): number {
  const { times, first } = facts(name);
  let index = 0;
  while (index + 1 < times.length && times[index + 1]! <= time) index++;
  return first + index;
}

export const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------------------------------------------------
// Watching the network

const nativeFetch = globalThis.fetch;

/** Every request for media, and a way to make the server slow or broken. */
export const network = {
  requests: [] as { url: string; range: string | null }[],
  /** Requests whose address contains this text wait until `release` is called. */
  held: null as string | null,
  /** Requests whose address contains this text are answered with this status. */
  broken: null as { text: string; status: number } | null,
  release: () => {},
  hold(text: string): void {
    network.held = text;
    const gate = new Promise<void>((resolve) => (network.release = resolve));
    network.gate = gate.then(() => void (network.held = null));
  },
  gate: Promise.resolve(),
};

globalThis.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  const range = new Headers(init?.headers).get('range');
  if (url.includes('/media/')) network.requests.push({ url, range });
  if (network.held && url.includes(network.held)) await network.gate;
  if (network.broken && url.includes(network.broken.text)) return new Response('', { status: network.broken.status });
  return nativeFetch(input, init);
};

// ---------------------------------------------------------------------------------------------------------------------
// Watching decoders and frames

const NativeDecoder = VideoDecoder;

/** Counts what is alive, and lets a test break a decoder the way a graphics driver does. */
export class WatchedDecoder extends NativeDecoder {
  static all = new Set<WatchedDecoder>();
  static frames = new Set<VideoFrame>();
  static most = 0;
  static made = 0;
  /** New decoders swallow their frames while this is above zero, counting down. */
  static mute = 0;

  private readonly fail: (error: DOMException) => void;

  constructor(init: VideoDecoderInit) {
    const silent = WatchedDecoder.mute > 0;
    super({
      error: init.error,
      output: (frame) => {
        if (silent) return frame.close();
        WatchedDecoder.frames.add(frame);
        init.output(frame);
      },
    });
    if (silent) WatchedDecoder.mute--;
    this.fail = init.error;
    WatchedDecoder.made++;
    WatchedDecoder.all.add(this);
    WatchedDecoder.most = Math.max(WatchedDecoder.most, WatchedDecoder.live());
  }

  static live(): number {
    for (const d of WatchedDecoder.all) if (d.state === 'closed') WatchedDecoder.all.delete(d);
    return WatchedDecoder.all.size;
  }

  /** Frames that came out and are still open. A closed frame has no format. */
  static open(): number {
    for (const f of WatchedDecoder.frames) if (f.format === null) WatchedDecoder.frames.delete(f);
    return WatchedDecoder.frames.size;
  }

  static breakAll(): number {
    const broken = [...WatchedDecoder.all].filter((d) => d.state !== 'closed');
    for (const d of broken) {
      d.close();
      queueMicrotask(() => d.fail(new DOMException('The decoder was lost.', 'EncodingError')));
    }
    return broken.length;
  }
}
globalThis.VideoDecoder = WatchedDecoder;

// ---------------------------------------------------------------------------------------------------------------------
// Measuring sound

export const RATE = 48_000;

/** Root mean square of a stretch given in seconds. */
export function rms(samples: Float32Array, from: number, to: number): number {
  let sum = 0;
  const [a, b] = [Math.round(from * RATE), Math.round(to * RATE)];
  for (let i = a; i < b; i++) sum += samples[i]! ** 2;
  return Math.sqrt(sum / (b - a));
}

export const inDb = (amplitude: number): number => 20 * Math.log10(Math.max(1e-9, amplitude));

/** Frequency of a single tone, from its zero crossings. */
export function pitch(samples: Float32Array, from: number, to: number): number {
  let first = NaN;
  let last = NaN;
  let count = -1;
  for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++) {
    const [a, b] = [samples[i]!, samples[i + 1]!];
    if (a >= 0 || b < 0) continue;
    last = i + a / (a - b);
    if (count++ < 0) first = last;
  }
  return (count * RATE) / (last - first);
}

/** The loudest thing above 6 kHz in a stretch. A click has plenty of it, a low tone has none. */
export function crackle(samples: Float32Array, from: number, to: number): number {
  let worst = 0;
  for (let i = Math.max(4, Math.round(from * RATE)); i < Math.min(samples.length - 4, Math.round(to * RATE)); i++) {
    const at = (k: number) => samples[i + k]!;
    worst = Math.max(worst, Math.abs(at(-4) - 8 * at(-3) + 28 * at(-2) - 56 * at(-1) + 70 * at(0) - 56 * at(1) + 28 * at(2) - 8 * at(3) + at(4)) / 256);
  }
  return worst;
}

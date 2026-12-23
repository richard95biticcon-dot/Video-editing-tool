/**
 * The seams of the engine. src/media decodes pictures and sound, src/gl draws them, src/audio mixes, and the player and
 * exporter drive all three. The app only uses what index.ts exports.
 */
import type { Asset, Box, Clip, ClipKind, MediaFile, Peaks, Project, SoundGroup } from '@cutroom/core';

/** Turns an asset file into a URL that supports range requests, or null when that file does not exist. */
export type MediaUrl = (asset: Asset, file: MediaFile) => string | null;

// ---------------------------------------------------------------------------------------------------------------------
// Pictures: made by src/media, drawn by src/gl

export interface Picture {
  /** Same key, same pixels: the compositor keeps the texture it already uploaded. */
  key: string;
  source: VideoFrame | ImageBitmap | OffscreenCanvas;
  /** Size to show it at, after rotation. */
  width: number;
  height: number;
  /** Clockwise turn still to be applied to the pixels. */
  rotation: 0 | 90 | 180 | 270;
  /** Grayscale picture carrying the alpha channel, from the same moment as `source`. */
  matte?: VideoFrame | ImageBitmap;
  /** True when colour is already multiplied by alpha. */
  premultiplied: boolean;
}

export interface Lut {
  size: number;
  /** RGB triplets 0..1, red changing fastest. */
  data: Float32Array;
}

export interface PictureSource {
  /** The picture for a clip at a time in its source, in seconds. Null while it is still being decoded. */
  picture(asset: Asset, clip: Clip, time: number): Picture | null;
  lut(asset: Asset): Lut | null;
  /** The waveform of a file, for graphics that show sound. Null while it is still being read. */
  peaks?(asset: Asset): Peaks | null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Drawing: src/gl

export interface DrawnLayer {
  clipId: string;
  trackId: string;
  kind: ClipKind;
  /** In canvas pixels, after cropping. */
  box: Box;
}

export interface RenderReport {
  /** Bottom to top. Nested sequences count as one layer. */
  layers: DrawnLayer[];
  /** Pictures that were not ready, so the frame is incomplete. An export must never write such a frame. */
  missing: { clipId: string; assetId: string }[];
}

export interface RenderOptions {
  /** Keep the background see-through, for PNG stills and ProRes 4444. */
  transparent?: boolean;
  /** Draw these clips without their grade and effects, for "before / after". */
  bypass?: ReadonlySet<string>;
  /** Show on these clips which colours are kept (`ColorGrade.keep`): everything else is dim and grey. */
  kept?: ReadonlySet<string>;
  /** Leave these clips out, to see what is under them. */
  without?: ReadonlySet<string>;
}

export interface Compositor {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  readonly width: number;
  readonly height: number;
  resize(width: number, height: number): void;
  render(project: Project, sequenceId: string, frame: number, pictures: PictureSource, options?: RenderOptions): RenderReport;
  /** Reads the frame just drawn without stalling the GPU. Top row first, straight alpha. */
  readRgba(into?: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>>;
  /** The same as limited-range BT.709 NV12: full-size Y rows, then half-size interleaved UV. Sides must be even. */
  readNv12(into?: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>>;
  /** Single pixels of the frame just drawn, spread evenly over it. RGBA, top row first. So few that reading them holds nothing up. */
  sample(width: number, height: number): Promise<Uint8Array<ArrayBuffer>>;
  /** Called when the GPU gave the context back and everything must be drawn again. */
  onRestored: (() => void) | null;
  dispose(): void;
}

// ---------------------------------------------------------------------------------------------------------------------
// Playing

export interface PlayerState {
  playing: boolean;
  /** Playing, but holding for pictures or sound that are still loading. */
  waiting: boolean;
  /** -8..8, normally 1. */
  rate: number;
  loop: boolean;
}

export interface PlayerEvents {
  /** The frame now on screen. Fires for every drawn frame while playing. */
  frame: number;
  state: PlayerState;
  /** Handles and hit areas moved. */
  layers: DrawnLayer[];
  /** Media this browser cannot decode; shown to the user once per asset. */
  problem: { assetId: string; message: string };
  /** The address of a film that cannot be played. Its section is drawn again. */
  lost: string;
}

export interface Levels {
  /** Peak amplitude 0..1 since the last call. */
  left: number;
  right: number;
  /** By the id of a track, and by that of every sound group (`busesOf`). */
  tracks: Record<string, number>;
}

/** Single pixels of a frame on screen, spread evenly over it. RGBA, top row first. */
export interface Sampled {
  frame: number;
  width: number;
  height: number;
  data: Uint8Array;
}

export interface StillOptions {
  width: number;
  height?: number;
  type?: 'image/png' | 'image/jpeg' | 'image/webp';
  quality?: number;
  transparent?: boolean;
  without?: ReadonlySet<string>;
}

/** A film of a section of the timeline, with one picture for each of its frames. */
export interface SectionFilm {
  from: number;
  /** Exclusive. */
  to: number;
  url: string;
}

export interface Player {
  /** Hands over the current project. Called on every change, so it must be cheap; an unchanged clip keeps its decoder. */
  load(project: Project, sequenceId: string): void;
  /**
   * Where to ask for films that show sections of a sequence as it is now. They take less work, so they are played in place of these sections; whatever
   * stands still is drawn as always. It is asked when playing begins, and meanwhile whenever changes have come to rest or it is handed over again.
   */
  setFilms(filmsOf: (project: Project, sequenceId: string) => readonly SectionFilm[]): void;
  readonly frame: number;
  readonly state: PlayerState;
  /** Of the picture, in device pixels. */
  readonly size: { width: number; height: number };
  play(options?: { from?: number; to?: number }): void;
  pause(): void;
  /** Newest request wins, so dragging the playhead stays responsive. */
  seek(frame: number): void;
  setRate(rate: number): void;
  setLoop(loop: boolean): void;
  /** Preview volume 0..1. Never part of the mix. */
  setVolume(volume: number): void;
  /** Size of the preview in device pixels. */
  resize(width: number, height: number): void;
  setBypass(clipIds: ReadonlySet<string>): void;
  /** Dims everything on these clips but the colours that are kept. */
  setKept(clipIds: ReadonlySet<string>): void;
  levels(): Levels;
  /** What is on screen right now, and where. While a film plays, "layers" says nothing of it. */
  onScreen(): DrawnLayer[];
  on<K extends keyof PlayerEvents>(event: K, listener: (value: PlayerEvents[K]) => void): () => void;
  /** Hands over pixels of what is on screen, this many times a second at most and always once it comes to rest. Playback does not notice. */
  watch(width: number, perSecond: number, listener: (sampled: Sampled) => void): () => void;
  /** Exact stills, drawn off screen without disturbing playback. */
  stills(frames: number[], options: StillOptions, sequenceId?: string): Promise<Blob[]>;
  dispose(): void;
}

// ---------------------------------------------------------------------------------------------------------------------
// Exporting

export interface ExportOptions {
  project: Project;
  sequenceId: string;
  mediaUrl: MediaUrl;
  width: number;
  height: number;
  /** Frames to write; end is exclusive. */
  from: number;
  to: number;
  transport: 'nv12' | 'rgba' | 'h264';
  /** Bits per second, for h264. */
  bitrate?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

export interface ExportSink {
  /** Resolves when there is room for more, which is what keeps memory flat. */
  write(chunk: Uint8Array): Promise<void>;
}

export interface MixOptions {
  project: Project;
  sequenceId: string;
  mediaUrl: MediaUrl;
  from: number;
  to: number;
  sampleRate?: number;
  /** Bring the mix to the sequence's target loudness and hold peaks under the ceiling. Default true. */
  master?: boolean;
  /** dBTP. -1 unless told otherwise. Packing sound as AAC or MP3 makes its peaks higher again, so that needs a lower one. */
  ceiling?: number;
  /** Just the voices, the music or the effects, exactly as loud as they are in the whole. The three add up to it. */
  only?: SoundGroup;
  signal?: AbortSignal;
}

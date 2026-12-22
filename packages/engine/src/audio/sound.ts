/** The sound of media files as samples: fetched in pieces, readable at any place once loaded there. */
import type { Asset } from '@cutroom/core';
import type { MediaUrl } from '../contract';
import { BLOCK, describeProblem, MediaError, PieceCache, RangeFile } from '../media/range';
import { readWavHeader, type WavLayout } from './wav';

/** Everything is mixed at this rate. */
export const RATE = 48_000;

export interface Stereo {
  left: Float32Array;
  right: Float32Array;
}

export const stereo = (length: number): Stereo => ({ left: new Float32Array(length), right: new Float32Array(length) });

/** Positions count samples from the start of the sound. Before its start and after its end there is silence. */
export interface Sound {
  /** Changes when the sound itself does, as that of a nested sequence can. */
  readonly version?: number;
  /** Fetches from..to. Null when all of it is here. */
  load(from: number, to: number): Promise<unknown> | null;
  /** Fills the first `count` samples of `out` with what plays from `from` on. */
  read(from: number, count: number, out: Stereo): void;
}

const SOUND_CACHE = 96 * 1024 * 1024;
const WORDS = BLOCK / 2;
const RETRY_AFTER_MS = 2_000;
/** Files may begin and end in the middle of a wave. Ramps this short take the click out and nothing else. */
const EASE_IN = 48;
const EASE_OUT = 96;

class WavSound implements Sound {
  constructor(
    private readonly file: RangeFile,
    private readonly layout: WavLayout,
  ) {}

  static async open(url: string, cache: PieceCache): Promise<WavSound> {
    const file = new RangeFile(url, cache);
    const size = await file.size();
    const layout = readWavHeader(await file.read(0, Math.min(size, 65_536)), size);
    if (layout?.sampleRate !== RATE) throw new MediaError('its sound copy is damaged. Import it again', true);
    return new WavSound(file, layout);
  }

  load(from: number, to: number): Promise<unknown> | null {
    const { length, channels, start } = this.layout;
    const [first, last] = [Math.max(0, from), Math.min(length, to)];
    if (last <= first) return null;
    return this.file.load(Math.floor((start + first * channels * 2) / BLOCK), Math.floor((start + last * channels * 2 - 1) / BLOCK));
  }

  read(from: number, count: number, out: Stereo): void {
    const { length, channels, start } = this.layout;
    const first = Math.min(count, Math.max(0, -from));
    const last = Math.max(first, Math.min(count, length - from));
    for (const side of [out.left, out.right]) {
      side.fill(0, 0, first);
      side.fill(0, last, count);
    }
    for (let channel = 0; channel < Math.min(2, channels); channel++) {
      const into = channel ? out.right : out.left;
      for (let i = first; i < last; ) {
        const word = start / 2 + (from + i) * channels + channel;
        const index = Math.floor(word / WORDS);
        const end = Math.min(last, i + Math.ceil(((index + 1) * WORDS - word) / channels));
        const bytes = this.file.cached(index);
        if (!bytes) {
          into.fill(0, i, end);
          i = end;
          continue;
        }
        const words = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 1);
        for (let w = word - index * WORDS; i < end; i++, w += channels) into[i] = words[w]! / 32768;
      }
    }
    if (channels === 1) out.right.set(out.left.subarray(first, last), first);
    for (let i = first; i < last && from + i < EASE_IN; i++) this.scale(out, i, (from + i) / EASE_IN);
    for (let i = Math.max(first, length - EASE_OUT - from); i < last; i++) this.scale(out, i, (length - from - i) / EASE_OUT);
  }

  private scale(out: Stereo, i: number, gain: number): void {
    out.left[i]! *= gain;
    out.right[i]! *= gain;
  }
}

/** The sound of one asset. While it cannot be read it is silent. */
class AssetSound implements Sound {
  private wav: WavSound | null = null;
  private opening: Promise<WavSound> | null = null;
  private failedAt = -Infinity;
  private error: MediaError | null = null;

  constructor(
    private readonly url: string,
    private readonly cache: PieceCache,
    /** May throw, which hands the problem to whoever is loading. */
    private readonly failed: (error: MediaError) => void,
    /** Sound that was missing can be read again. */
    private readonly recovered: () => void,
  ) {}

  load(from: number, to: number): Promise<unknown> | null {
    if (this.error && (this.error.permanent || performance.now() - this.failedAt < RETRY_AFTER_MS)) return null;
    if (this.wav) return this.guard(this.wav.load(from, to));
    this.opening ??= WavSound.open(this.url, this.cache)
      .then((wav) => (this.wav = wav))
      .finally(() => (this.opening = null));
    return this.guard(this.opening.then((wav) => wav.load(from, to)));
  }

  read(from: number, count: number, out: Stereo): void {
    if (this.wav) return this.wav.read(from, count, out);
    out.left.fill(0, 0, count);
    out.right.fill(0, 0, count);
  }

  private guard(job: Promise<unknown> | null): Promise<unknown> | null {
    return (
      job &&
      job.then(
        () => {
          if (this.error) this.recovered();
          this.error = null;
        },
        (reason: unknown) => {
          const error = reason instanceof MediaError ? reason : new MediaError('its sound could not be read');
          this.failed(error);
          this.error = error;
          this.failedAt = performance.now();
        },
      )
    );
  }
}

export interface SoundLibraryOptions {
  mediaUrl: MediaUrl;
  /** Throw when sound cannot be read, instead of leaving it out. */
  strict: boolean;
  onProblem?: (assetId: string, message: string) => void;
  /** Sound that could not be read before is there now, so mixes made without it are wrong. */
  onRecovered?: () => void;
}

/** Hands out the sound of assets. All of them share one memory limit. */
export class SoundLibrary {
  private readonly cache = new PieceCache(SOUND_CACHE);
  private readonly sounds = new Map<string, AssetSound>();
  private readonly reported = new Set<string>();

  constructor(private readonly options: SoundLibraryOptions) {}

  /** Null when the asset has no sound, or none that is ready to be played yet. */
  get(asset: Asset): Sound | null {
    if (!asset.hasAudio) return null;
    const url = this.options.mediaUrl(asset, 'audio');
    if (!url) {
      if (this.options.strict) throw new Error(describeProblem(asset, new MediaError(asset.error ?? 'its sound is still being prepared. Wait until the import has finished')));
      return null;
    }
    let sound = this.sounds.get(url);
    if (!sound) {
      const failed = (error: MediaError) => {
        if (this.options.strict) throw new Error(describeProblem(asset, error));
        if (this.reported.has(asset.id)) return;
        this.reported.add(asset.id);
        this.options.onProblem?.(asset.id, describeProblem(asset, error));
      };
      sound = new AssetSound(url, this.cache, failed, () => this.options.onRecovered?.());
      this.sounds.set(url, sound);
    }
    return sound;
  }
}

/** The sound of one clip on the timeline: the right part of its source at its speed, filtered, faded and panned. */
import { consumed, evenBy, exactFps, sampleKeyframes, SILENCE_DB, sourceSpan, type Clip, type SpokenLevel } from '@cutroom/core';
import { fromDb, toneChain } from './filters';
import { Drier } from './room';
import { RATE, stereo, type Sound, type Stereo } from './sound';
import { Resampled, Stretched, type Travel } from './stretch';

/** Sound is mixed in pieces of this many samples, which always begin at a multiple of it. */
export const QUANTUM = 512;
/** Levels are worked out every so many samples, with straight lines between. */
const GRID = 32;
export const POINTS = QUANTUM / GRID + 1;

export const amplitude = (db: number): number => (db <= SILENCE_DB ? 0 : fromDb(db));

/** What goes from left and right to left and right at every grid point, plus one more at the end. */
export class Gains {
  private readonly values = new Float32Array(POINTS * 4);

  set(point: number, level: number, pan: number): void {
    const x = Math.min(1, Math.abs(pan));
    const s = Math.sin((x * Math.PI) / 2);
    // The side that is turned down moves over to the other one instead of disappearing, at the same total power.
    const far = level * Math.cos((x * Math.PI) / 2);
    const moved = (level * s) / Math.SQRT2;
    const near = level * Math.sqrt(1 + s * s) - moved;
    const at = point * 4;
    this.values[at] = pan > 0 ? far : near;
    this.values[at + 1] = pan > 0 ? moved : 0;
    this.values[at + 2] = pan > 0 ? 0 : moved;
    this.values[at + 3] = pan > 0 ? near : far;
  }

  /** Adds a quantum of `from` to `to`. */
  mix(from: Stereo, to: Stereo): void {
    const { values } = this;
    for (let p = 0; p < POINTS - 1; p++) {
      const at = p * 4;
      let [ll, lr, rl, rr] = [values[at]!, values[at + 1]!, values[at + 2]!, values[at + 3]!];
      const [dll, dlr, drl, drr] = [(values[at + 4]! - ll) / GRID, (values[at + 5]! - lr) / GRID, (values[at + 6]! - rl) / GRID, (values[at + 7]! - rr) / GRID];
      for (let i = p * GRID; i < (p + 1) * GRID; i++) {
        const l = from.left[i]!;
        const r = from.right[i]!;
        to.left[i]! += l * ll + r * rl;
        to.right[i]! += l * lr + r * rr;
        ll += dll;
        lr += dlr;
        rl += drl;
        rr += drr;
      }
    }
  }
}

/** Where a clip's sound comes in or goes out, in samples on the timeline. */
export interface Edge {
  from: number;
  to: number;
  /** Equal power, for a blend long enough to hear. The hairline fades at cuts keep the sum of both sides at one instead. */
  slow: boolean;
  /** How much both sides of a slow blend are the same wave, 0 to 1. Those add up to more than two different sounds do. */
  same?: number;
}

function progress({ from, to, slow, same = 0 }: Edge, n: number): number {
  const x = Math.min(1, Math.max(0, (n - from) / (to - from)));
  if (!slow) return x * x * (3 - 2 * x);
  const [rise, fall] = [Math.sin((x * Math.PI) / 2), Math.cos((x * Math.PI) / 2)];
  return rise / Math.sqrt(1 + 2 * same * rise * fall);
}

const falling = (edge: Edge, n: number): number => progress({ ...edge, from: -edge.to, to: -edge.from }, -n);

export const frameToSample = (frame: number, fps: number): number => Math.round((frame * RATE) / exactFps(fps));

/** The part of the source a clip plays, running forward from the clip's first sample: reversed clips see it mirrored. */
class Excerpt implements Sound {
  constructor(
    private readonly source: Sound,
    private readonly origin: number,
    private readonly reversed: boolean,
    private readonly channels: Clip['audio']['channels'],
  ) {}

  load(from: number, to: number): Promise<unknown> | null {
    return this.reversed ? this.source.load(this.origin - to, this.origin - from) : this.source.load(this.origin + from, this.origin + to);
  }

  read(from: number, count: number, out: Stereo): void {
    const { origin, reversed, channels } = this;
    this.source.read(reversed ? origin - from - count : origin + from, count, out);
    const left = out.left.subarray(0, count);
    const right = out.right.subarray(0, count);
    if (reversed) {
      left.reverse();
      right.reverse();
    }
    if (channels === 'left') right.set(left);
    else if (channels === 'right') left.set(right);
    else if (channels === 'mono') {
      for (let i = 0; i < count; i++) left[i] = right[i] = (left[i]! + right[i]!) / 2;
    }
  }
}

/** Quanta before a place that still matter to the filters there. The narrow ones that take out hum need longest to find their feet. */
const RUN_UP = 24;
const RUN_UP_HUM = 140;
/** Settings that need the sound to be made anew. The others are applied on top of it. */
const TONE = ['channels', 'eqLow', 'eqMid', 'eqHigh', 'highpass', 'compress', 'deEss', 'deHum', 'humHz', 'deReverb', 'deNoise'] as const;
/** Slower than this, sound is a hum of repeated scraps, so it fades out towards a freeze. */
const SLOWEST = 0.04;

/** What was measured in the whole recording, as far as anybody did. */
export interface Measured {
  loudness: number | undefined;
  /** Its steady noise, `VoiceSound.noise`. */
  noise: readonly number[] | undefined;
  /** What evens out its passages, for a clip that is to be `even`. */
  levels?: readonly SpokenLevel[] | undefined;
}

export class Voice {
  /** Samples on the timeline between which it can be heard. */
  begin = 0;
  end = 0;

  private readonly start: number;
  /** Seconds in the source where the clip's first sample comes from. */
  private readonly origin: number;
  private readonly travel: Travel;
  private readonly excerpt: Excerpt;
  private readonly sound: Sound;
  private readonly tone: ReturnType<typeof toneChain>;
  private readonly piece = stereo(QUANTUM);
  private readonly gains = new Gains();
  private edgeIn!: Edge;
  private edgeOut!: Edge;
  /** The quantum that would carry on from the last one. */
  private next = NaN;
  private readonly version: number | undefined;

  constructor(
    private clip: Clip,
    readonly source: Sound,
    private readonly fps: number,
    readonly measured: Measured,
  ) {
    const { sourceIn, reversed, speed, ramp, audio } = clip;
    this.version = source.version;
    const perSample = exactFps(fps) / RATE;
    this.start = frameToSample(clip.start, fps);
    this.origin = sourceIn + (reversed ? sourceSpan(clip, fps) : 0);
    this.travel = (i) => consumed(clip, i * perSample, fps) * RATE;
    // Projects made before the settings existed do not have them.
    const part = (of: Sound) => new Excerpt(of, Math.round(this.origin * RATE), reversed, audio.channels ?? 'stereo');
    this.excerpt = part(source);
    const { deReverb = 0, deNoise = 0 } = audio;
    const { loudness, noise } = measured;
    const hiss = deNoise && noise?.length ? { noise, amount: deNoise } : undefined;
    const played = deReverb || hiss ? part(new Drier(source, deReverb, hiss)) : this.excerpt;
    this.sound = speed === 1 && !ramp?.length ? played : new (clip.preservePitch ? Stretched : Resampled)(played, this.travel);
    this.tone = toneChain(audio, loudness);
  }

  /** True when `clip` only differs in things that `set` can change. */
  fits(clip: Clip, source: Sound, fps: number, { loudness, noise, levels }: Measured): boolean {
    const [a, known] = [this.clip, this.measured];
    const same = (['start', 'duration', 'sourceIn', 'speed', 'reversed', 'ramp', 'preservePitch'] as const).every((k) => a[k] === clip[k]);
    const heard = loudness === known.loudness && noise === known.noise && levels === known.levels;
    return same && heard && source === this.source && source.version === this.version && fps === this.fps && TONE.every((k) => a.audio[k] === clip.audio[k]);
  }

  set(clip: Clip, edgeIn: Edge, edgeOut: Edge): void {
    this.clip = clip;
    this.edgeIn = edgeIn;
    this.edgeOut = edgeOut;
    // One grid step more on each side, because levels run in straight lines between grid points.
    this.begin = edgeIn.from - GRID;
    this.end = edgeOut.to + GRID;
  }

  /** Fetches what is needed to mix from..to, from a standing start. */
  load(from: number, to: number): Promise<unknown> | null {
    const [a, b] = [Math.max(from - this.runUp * QUANTUM, this.begin - QUANTUM), Math.min(to, this.end + QUANTUM)];
    return b > a ? this.sound.load(a - this.start, b - this.start) : null;
  }

  /** Fetches what `power` reads. */
  loadPlain(from: number, to: number): Promise<unknown> | null {
    const [a, b] = [Math.max(from, this.begin), Math.min(to, this.end)];
    return b > a ? this.excerpt.load(Math.floor(this.travel(a - this.start)) - RATE / 100, Math.ceil(this.travel(b - this.start)) + RATE / 100) : null;
  }

  /** Adds one quantum to `bus`. */
  mix(index: number, bus: Stereo): void {
    if (index !== this.next) {
      for (const filter of this.tone) filter.reset();
      for (let i = index - this.runUp; i < index; i++) this.render(i);
    }
    this.render(index);
    this.next = index + 1;
    const from = index * QUANTUM;
    for (let p = 0; p < POINTS; p++) {
      const n = from + p * GRID;
      this.gains.set(p, this.level(n), this.animated('audio.pan', this.clip.audio.pan, n));
    }
    this.gains.mix(this.piece, bus);
  }

  /** Mean power of the recording around a moment, before any filter or level. */
  power(n: number, count: number): number {
    const middle = this.travel(n + count / 2 - this.start);
    this.excerpt.read(Math.round(middle - count / 2), count, this.piece);
    let sum = 0;
    for (let i = 0; i < count; i++) sum += this.piece.left[i]! ** 2 + this.piece.right[i]! ** 2;
    return (sum / (2 * count)) * this.evening(n + count / 2 - this.start) ** 2;
  }

  /** Level at a sample of the timeline: volume, fades and edges together. */
  level(n: number): number {
    const { audio, duration } = this.clip;
    const edges = progress(this.edgeIn, n) * falling(this.edgeOut, n);
    if (!edges) return 0;
    const frame = this.frame(n);
    const fade = (length: number, into: number) => (length > 0 ? Math.sin((Math.min(1, Math.max(0, into / length)) * Math.PI) / 2) : 1);
    const pace = (this.travel(n + GRID - this.start) - this.travel(n - this.start)) / GRID;
    return edges * fade(audio.fadeIn, frame) * fade(audio.fadeOut, duration - frame) * amplitude(this.animated('audio.volume', audio.volume, n)) * Math.min(1, Math.max(0, pace / SLOWEST - 0.25));
  }

  private get runUp(): number {
    return this.clip.audio.deHum ? RUN_UP_HUM : this.tone.length ? RUN_UP : 0;
  }

  private frame(n: number): number {
    return ((n - this.start) * exactFps(this.fps)) / RATE;
  }

  private animated(path: string, value: number, n: number): number {
    const keys = this.clip.keyframes[path];
    return keys?.length ? sampleKeyframes(keys, this.frame(n), value) : value;
  }

  private render(index: number): void {
    const from = index * QUANTUM - this.start;
    this.sound.read(from, QUANTUM, this.piece);
    if (this.measured.levels?.length) this.even(from);
    for (const filter of this.tone) filter.run(this.piece, QUANTUM);
  }

  /** The factor that brings the passage at a sample of the clip to the usual loudness of its recording. */
  private evening(i: number): number {
    const { levels } = this.measured;
    return levels?.length ? fromDb(evenBy(levels, this.origin + ((this.clip.reversed ? -1 : 1) * this.travel(i)) / RATE)) : 1;
  }

  /** Before the filters: what evens out the words has to hear passages that are as loud as each other. */
  private even(from: number): void {
    const { left, right } = this.piece;
    let level = this.evening(from);
    for (let at = 0; at < QUANTUM; at += GRID) {
      const step = (this.evening(from + at + GRID) - level) / GRID;
      for (let i = at; i < at + GRID; i++) {
        left[i]! *= level;
        right[i]! *= level;
        level += step;
      }
    }
  }
}

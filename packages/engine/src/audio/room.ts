/**
 * Takes the steady noise and some of the echo of a room out of a recording. The noise was measured in its pauses. What rings on
 * after a sound dies away at a steady pace, so how much of it there is can be told, pitch by pitch, from what was heard a
 * moment before. That much is turned down.
 */
import { Fft, noisePower, VOICE_WINDOW } from '@cutroom/core';
import { RATE, stereo, type Sound, type Stereo } from './sound';

const SIZE = VOICE_WINDOW;
const HOP = SIZE / 4;
const BINS = SIZE / 2 + 1;
const window = Float64Array.from({ length: SIZE }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / SIZE));

/** Seconds until an ordinary room is quiet again (60 dB down). */
const RING = 0.7;
/** How much of what is said comes back from the walls with every hop, for a microphone at arm's length. */
const SHARE = 0.05;
/** Echo within this many hops of a sound (about 40 ms) belongs to it: it makes a voice fuller, and taking it away makes it thin. */
const EARLY = 7;
/** Hops after which the past no longer matters, with an echo in it and without. */
const RUN_UP = { room: 120, noise: 30 };
const DECAY = 10 ** ((-6 * HOP) / (RING * RATE));
const LATER = DECAY ** EARLY;
/** Noise goes up and down. What is less than this many times as strong as usual is still taken for it. */
const SWING = 3;

/** Steady noise as it was measured, and how much of it goes: 24 dB at 1. */
export interface Hiss {
  noise: readonly number[];
  amount: number;
}

/** A sound with less noise and less of its room. */
export class Drier implements Sound {
  private readonly fft = new Fft(SIZE);
  private readonly re = new Float64Array(SIZE);
  private readonly im = new Float64Array(SIZE);
  private readonly input = stereo(SIZE);
  /** Overlapping frames, added up. Its first hop is complete. */
  private readonly sum = [new Float64Array(SIZE), new Float64Array(SIZE)] as const;
  private readonly power = new Float64Array(BINS);
  private readonly clean = new Float64Array(BINS);
  private readonly echo = new Float64Array(BINS);
  private readonly past = Array.from({ length: EARLY }, () => new Float64Array(BINS));
  private readonly gain = new Float64Array(BINS);
  private readonly blocks = new Map<number, Stereo>();
  private next = NaN;
  /** The least that is left of a pitch that is nothing but echo, and how readily a pitch is taken for one. */
  private readonly floor: number;
  private readonly weight: number;
  /** The same for noise, with how strong it is at every pitch. */
  private readonly quiet: number;
  private readonly noise: Float64Array;
  private readonly runUp: number;

  constructor(
    private readonly source: Sound,
    /** How much of the room goes. */
    amount: number,
    hiss?: Hiss,
  ) {
    this.floor = 10 ** ((-18 * amount) / 20);
    this.weight = amount && 0.8 + 0.7 * amount;
    this.quiet = 10 ** ((-24 * (hiss?.amount ?? 0)) / 20);
    this.noise = noisePower(hiss?.noise ?? []).map((power) => SWING * power);
    this.runUp = amount ? RUN_UP.room : RUN_UP.noise;
  }

  get version(): number | undefined {
    return this.source.version;
  }

  load(from: number, to: number): Promise<unknown> | null {
    return this.source.load((Math.floor(from / HOP) - this.runUp) * HOP, to + SIZE);
  }

  read(from: number, count: number, out: Stereo): void {
    for (let i = 0; i < count; ) {
      const index = Math.floor((from + i) / HOP);
      const offset = from + i - index * HOP;
      const length = Math.min(count - i, HOP - offset);
      const { left, right } = this.block(index);
      out.left.set(left.subarray(offset, offset + length), i);
      out.right.set(right.subarray(offset, offset + length), i);
      i += length;
    }
  }

  private block(index: number): Stereo {
    const known = this.blocks.get(index);
    if (known) return known;
    if (index !== this.next) {
      for (const list of [...this.sum, ...this.past, this.power, this.clean, this.echo]) list.fill(0);
      for (let i = index - this.runUp; i < index; i++) this.frame(i);
    }
    const [left, right] = this.frame(index);
    const block = { left, right };
    this.next = index + 1;
    this.blocks.set(index, block);
    for (const old of this.blocks.keys()) {
      if (this.blocks.size <= 8) break;
      this.blocks.delete(old);
    }
    return block;
  }

  /** Adds the frame that begins at hop `index` and gives back that hop, which is complete now. */
  private frame(index: number): [Float32Array, Float32Array] {
    const { fft, re, im, input, sum } = this;
    this.source.read(index * HOP, SIZE, input);
    // Both sides at once: one is the real and the other the imaginary half.
    for (let i = 0; i < SIZE; i++) {
      re[i] = input.left[i]! * window[i]!;
      im[i] = input.right[i]! * window[i]!;
    }
    fft.run(re, im);
    this.judge();
    for (let i = 0; i < SIZE; i++) {
      const g = this.gain[i < BINS ? i : SIZE - i]!;
      re[i]! *= g;
      im[i]! *= g;
    }
    fft.back(re, im);
    return [re, im].map((part, side) => {
      const line = sum[side as 0 | 1];
      for (let i = 0; i < SIZE; i++) line[i]! += (part[i]! * window[i]!) / 2;
      const done = Float32Array.from(line.subarray(0, HOP));
      line.copyWithin(0, HOP);
      line.fill(0, SIZE - HOP);
      return done;
    }) as [Float32Array, Float32Array];
  }

  /** Works out how much of each pitch is noise or echo, and with that its level. */
  private judge(): void {
    const { re, im, power, clean, echo, past, gain, floor, weight, quiet, noise } = this;
    const late = past.shift()!;
    for (let b = 0; b < BINS; b++) {
      const k = (SIZE - b) % SIZE;
      const now = (re[b]! ** 2 + im[b]! ** 2 + re[k]! ** 2 + im[k]! ** 2) / 2;
      const ring = weight * LATER * late[b]!;
      const less = ring + noise[b]! + 1e-12;
      // How much more than that there is, judged with the moment before in mind, which keeps single pitches from chirping.
      const prior = 0.85 * (clean[b]! / less) + 0.15 * Math.max(0, now / less - 1);
      const g = Math.max((ring * floor + noise[b]! * quiet) / less, prior / (1 + prior));
      gain[b] = g;
      clean[b] = g * g * now;
      echo[b] = DECAY * ((1 - SHARE) * echo[b]! + SHARE * power[b]!);
      power[b] = 0.6 * power[b]! + 0.4 * now;
      late[b] = echo[b]!;
    }
    past.push(late);
  }
}

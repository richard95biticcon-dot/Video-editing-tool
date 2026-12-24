/**
 * Hears whether somebody could be speaking. A voice has a pitch for as long as a syllable lasts, and it goes up or down meanwhile. Wind, rain, traffic and a
 * slamming door have none, and that of an engine or a piano stays where it is.
 */
import { Fft } from '@cutroom/core';

/** Samples a second that are enough for the pitch of a voice and what rings above it, and how many of a recording at 48 kHz go into one of them. */
const RATE = 8000;
const EVERY = 6;
/** A look lasts 48 ms, in which the deepest voice swings three times, and there is one every hundredth of a second. */
const LENGTH = 384;
const SIZE = 512;
const HOP = RATE / 100;
/** One swing of a voice in samples, from 440 down to 70 Hz. */
const [SHORT, LONG] = [18, 114];
/** Places in the spectrum that are compared: 80 to 2500 Hz. */
const [FROM, TO] = [5, 160];
/** How much a look has to resemble itself one swing later. Of noise, whatever makes it, no five looks in a row do. */
const CLEAR = 0.31;
/** Decibels below the loudest looks from which on nothing counts any more, and the level of a room in which nothing happens. */
const DEPTH = 25;
const NOTHING = -70;
/** Looks in a row at about the same pitch. A syllable has at least so many, and a hum or an engine has more. */
const [FEW, MANY] = [5, 100];
/** Seconds that are looked at together, so that one sentence is found in an hour as well as in a short film. */
const PASSAGE = 30;
/** Semitones between two looks that are still the same syllable, and how far the pitch of one goes at least. */
const NEAR = 1.5;
const MOVES = 0.25;

const hann = (at: number, length: number): number => 0.5 - 0.5 * Math.cos((2 * Math.PI * at) / length);

/** Keeps what is below 3 kHz, so that every sixth sample is enough afterwards. */
const PASS = (() => {
  const half = 30;
  const taps = Float64Array.from({ length: 2 * half + 1 }, (_, i) => {
    const x = (Math.PI * (i - half)) / 8;
    return (x ? Math.sin(x) / x : 1) * hann(i + 1, 2 * half + 2);
  });
  const sum = taps.reduce((a, b) => a + b);
  return taps.map((t) => t / sum);
})();

const fft = new Fft(SIZE);
const SHAPE = Float64Array.from({ length: LENGTH }, (_, i) => hann(i + 0.5, LENGTH));
/** How much the shape of a look alone resembles itself at every distance. */
const OWN = (() => {
  const re = Float64Array.from({ length: LONG + 2 }, (_, by) => SHAPE.reduce((sum, v, i) => sum + v * (SHAPE[i + by] ?? 0), 0));
  return re.map((v) => v / re[0]!);
})();
/** What turns the sum of a spectrum into the power of the sound. */
const POWER = 2 / (SIZE * SHAPE.reduce((sum, v) => sum + v * v, 0));

const semitones = (a: number, b: number): number => Math.abs(12 * Math.log2(a / b));
/** The value that this part of all others does not exceed. */
const partWay = (values: readonly number[], part: number): number => [...values].sort((a, b) => a - b)[Math.floor(values.length * part)]!;

/** What was given to it, with a few samples of what came before. */
const joined = (before: Float32Array, length: number): Float32Array<ArrayBuffer> => {
  const all = new Float32Array(before.length + length);
  all.set(before);
  return all;
};

/** Listens to a recording from its beginning to its end. */
export class VoiceFinder {
  private held = new Float32Array(PASS.length - 1);
  private slow = new Float32Array(0);
  /** For every look how loud it is, and the length of a swing, 0 where there is no clear pitch. */
  private readonly loud: number[] = [];
  private readonly swing: number[] = [];
  private readonly re = new Float64Array(SIZE);
  private readonly im = new Float64Array(SIZE);

  /** The next samples at 48 kHz, left and right in turn. */
  hear(chunk: Int16Array): void {
    const frames = chunk.length / 2;
    const all = joined(this.held, frames);
    for (let i = 0, at = this.held.length; i < frames; i++, at++) all[at] = (chunk[2 * i]! + chunk[2 * i + 1]!) / 65_536;
    const made = Math.max(0, Math.ceil((all.length - PASS.length + 1) / EVERY));
    const slow = joined(this.slow, made);
    for (let i = 0; i < made; i++) {
      let sum = 0;
      for (let k = 0, at = i * EVERY; k < PASS.length; k++) sum += PASS[k]! * all[at + k]!;
      slow[this.slow.length + i] = sum;
    }
    this.held = all.slice(made * EVERY);
    let at = 0;
    for (; at + HOP + LENGTH <= slow.length; at += 2 * HOP) this.look(slow, at);
    this.slow = slow.slice(at);
  }

  /** Two looks at once, one in the real and one in the imaginary half: every transform is done with both. */
  private look(slow: Float32Array, at: number): void {
    const { re, im } = this;
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < LENGTH; i++) {
      re[i] = slow[at + i]! * SHAPE[i]!;
      im[i] = slow[at + HOP + i]! * SHAPE[i]!;
    }
    fft.run(re, im);
    let [one, other] = [0, 0];
    for (let k = 0; k <= SIZE / 2; k++) {
      const m = (SIZE - k) % SIZE;
      let [a, b] = [0, 0];
      if (k >= FROM && k <= TO) {
        a = ((re[k]! + re[m]!) ** 2 + (im[k]! - im[m]!) ** 2) / 4;
        b = ((im[k]! + im[m]!) ** 2 + (re[k]! - re[m]!) ** 2) / 4;
        one += a;
        other += b;
        // Weak pitches count nearly as much as strong ones, so that a hum or a rumble does not hide the rest.
        [a, b] = [Math.cbrt(a), Math.cbrt(b)];
      }
      re[k] = re[m] = a;
      im[k] = im[m] = b;
    }
    fft.run(re, im);
    this.loud.push(10 * Math.log10(one * POWER + 1e-12), 10 * Math.log10(other * POWER + 1e-12));
    this.swing.push(swingIn(re), swingIn(im));
  }

  /** The shares of its seconds in which something sounds like a syllable, 0 to 1: of all of them, and of the half minute that has most of it. */
  shares(): { all: number; most: number } {
    const { loud, swing } = this;
    if (!loud.length) return { all: 0, most: 0 };
    const least = Math.max(NOTHING, partWay(loud, 0.95) - DEPTH);
    const seconds: number[] = Array.from({ length: Math.ceil(loud.length / 100) }, () => 0);
    let syllable: number[] = [];
    const ends = (to: number): void => {
      const { length } = syllable;
      if (length >= FEW && length <= MANY && semitones(partWay(syllable, 0.9), partWay(syllable, 0.1)) > MOVES) seconds[Math.floor((to - length / 2) / 100)] = 1;
      syllable = [];
    };
    swing.forEach((now, i) => {
      const heard = now > 0 && loud[i]! > least;
      if (syllable.length && !(heard && semitones(now, syllable.at(-1)!) < NEAR)) ends(i);
      if (heard) syllable.push(now);
    });
    ends(swing.length);
    const share = (some: readonly number[]): number => Math.round((some.reduce((sum, one) => sum + one, 0) / some.length) * 1000) / 1000;
    return { all: share(seconds), most: Math.max(...Array.from({ length: Math.max(1, seconds.length - PASSAGE + 1) }, (_, at) => share(seconds.slice(at, at + PASSAGE)))) };
  }
}

/** How long one swing of the clearest pitch in a voice's range is, from how much a sound resembles itself at every distance. */
function swingIn(alike: Float64Array): number {
  const all = alike[0]!;
  if (all <= 0) return 0;
  const at = (by: number): number => alike[by]! / all / OWN[by]!;
  const isPeak = (by: number): boolean => at(by) >= at(by - 1) && at(by) >= at(by + 1);
  let [best, length] = [CLEAR, 0];
  for (let by = SHORT; by <= LONG; by++) if (at(by) > best && isPeak(by)) [best, length] = [at(by), by];
  if (!length) return 0;
  // A bird or a whistle repeats itself as well at every multiple of its own much shorter swing.
  for (let by = 3; by < SHORT; by++) if (at(by) > best * 0.9 && isPeak(by)) return 0;
  // The top of the curve lies somewhere between the samples.
  const [before, after] = [at(length - 1), at(length + 1)];
  return length + (before - after) / (2 * (before - 2 * best + after) || 1);
}

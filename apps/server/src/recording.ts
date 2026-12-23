/**
 * Listens to a recording of a voice as a sound engineer does before touching anything: what is there between the words, what
 * rings on after them, how sharp the S sounds get, and how far quiet and loud words are apart.
 */
import { Fft, heardAt, NOISE_BANDS, VOICE_WINDOW, type VoiceSound } from '@cutroom/core';
import { HIGH_PASS, SAMPLE_RATE, SHELF, samples, type Sound } from './sound';

/** Seconds that are listened to. More of the same voice measures the same. */
const ENOUGH = 1800;
const HOP = VOICE_WINDOW / 2;
const BINS = VOICE_WINDOW / 2 + 1;
/** Seconds between two looks at the sound. */
const STEP = HOP / SAMPLE_RATE;
const looks = (seconds: number): number => Math.round(seconds / STEP);

/** Looks without words that are needed to tell how the noise sounds: a third of a second. */
const FEW = looks(0.3);
/** A word has gone when the room has as well, and the next one begins with a breath. Seconds left out at both ends of a pause. */
const [AFTER, BEFORE] = [0.2, 0.05];

/** Every 16th sample is enough for the lowest pitches, and with this many of them two pitches a third of a Hertz apart can be told apart. */
const SLOW = 16;
const LONG = 8192;
const PER_HZ = (LONG * SLOW) / SAMPLE_RATE;
/** Mains current leaves its own tone and those at two, three, four times its pitch, which is off by this many Hertz at most. */
const TONES = 8;
const OFF = 0.4;
/** Decibels by which a tone has to stand out from what is between it and the next one. */
const STANDS_OUT = 10;

/** Decibels that stand for nothing at all. */
const NOTHING = -99;

const db = (power: number): number => 10 * Math.log10(power + 1e-20);
const sum = (list: ArrayLike<number>, from = 0, to = list.length): number => {
  let all = 0;
  for (let i = from; i < to; i++) all += list[i]!;
  return all;
};
const mean = (list: ArrayLike<number>, from = 0, to = list.length): number => sum(list, from, to) / Math.max(1, to - from);
/** The value that this share of the others stays under. */
function share(list: Iterable<number>, part: number): number {
  const sorted = Float64Array.from(list).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(part * sorted.length))]!;
}

type Filter = readonly [b0: number, b1: number, b2: number, a1: number, a2: number];

/** Butterworth, second order. */
function pass(hz: number, side: 'above' | 'below'): Filter {
  const w = (2 * Math.PI * hz) / SAMPLE_RATE;
  const [cos, alpha] = [Math.cos(w), Math.sin(w) / Math.SQRT2];
  const s = side === 'above' ? 1 : -1;
  const b = (1 + s * cos) / 2 / (1 + alpha);
  return [b, -2 * s * b, b, (-2 * cos) / (1 + alpha), (1 - alpha) / (1 + alpha)];
}

/** What a filter leaves of a pitch, in power. */
function leaves([b0, b1, b2, a1, a2]: Filter, bin: number): number {
  const w = (2 * Math.PI * bin) / VOICE_WINDOW;
  const size = (x: number, y: number, z: number) => (x + y * Math.cos(w) + z * Math.cos(2 * w)) ** 2 + (y * Math.sin(w) + z * Math.sin(2 * w)) ** 2;
  return size(b0, b1, b2) / size(1, a1, a2);
}

function filter([b0, b1, b2, a1, a2]: Filter): (x: number) => number {
  let [z1, z2] = [0, 0];
  return (x) => {
    const y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    return y;
  };
}

/** From here on hardly anything of a vowel is left, only S sounds. The filter that softens them listens in the same way. */
const SHARP = 4800;
const quickly = 1 - Math.exp(-1 / (0.001 * SAMPLE_RATE));
const slowly = 1 - Math.exp(-1 / (0.025 * SAMPLE_RATE));
const WEIGHTS = Float64Array.from({ length: BINS }, (_, b) => leaves(SHELF, b) * leaves(HIGH_PASS, b));
/** Pitches below any voice, up to 70 Hz, and those that carry the words, 300 Hz to 4 kHz. */
const DEEP_END = 2;
const [WORDS, WORDS_END] = [7, 86];

interface Looks {
  /** Loudness, LUFS. */
  loud: number[];
  /** Power of the pitches that carry the words, and of those below any voice. */
  words: number[];
  deep: number[];
  /** Highest level above `SHARP`, dB. */
  sharp: number[];
  /** Power in every band of noise, one look after the other. */
  bands: Float32Array;
  /** The lowest pitches only, with a 16th of the samples. */
  slow: Float32Array;
}

async function look(path: string, duration: number, signal?: AbortSignal): Promise<Looks> {
  const most = Math.floor(Math.min(duration, ENOUGH) / STEP);
  const found: Looks = { loud: [], words: [], deep: [], sharp: [], bands: new Float32Array(most * NOISE_BANDS.length), slow: new Float32Array(Math.ceil((most * HOP) / SLOW)) };
  const fft = new Fft(VOICE_WINDOW);
  const shape = Float64Array.from({ length: VOICE_WINDOW }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / VOICE_WINDOW));
  const [left, right, re, im] = Array.from({ length: 4 }, () => new Float64Array(VOICE_WINDOW)) as [Float64Array, Float64Array, Float64Array, Float64Array];
  const power = new Float64Array(BINS);
  const [sharpLeft, sharpRight, deep] = [filter(pass(SHARP, 'above')), filter(pass(SHARP, 'above')), filter(pass(800, 'below'))];
  let [filled, level, highest, count] = [0, 0, 0, 0];
  for await (const chunk of samples(path, signal)) {
    for (let i = 0; i < chunk.length; i += 2) {
      const [l, r] = [chunk[i]! / 32_768, chunk[i + 1]! / 32_768];
      const sharp = Math.max(Math.abs(sharpLeft(l)), Math.abs(sharpRight(r)));
      level += (sharp - level) * (sharp > level ? quickly : slowly);
      if (level > highest) highest = level;
      found.slow[Math.floor(count++ / SLOW)]! += deep((l + r) / 2) / SLOW;
      left[filled] = l;
      right[filled] = r;
      if (++filled < VOICE_WINDOW) continue;
      // Both ears at once: one is the real and the other the imaginary half.
      for (let k = 0; k < VOICE_WINDOW; k++) {
        re[k] = left[k]! * shape[k]!;
        im[k] = right[k]! * shape[k]!;
      }
      fft.run(re, im);
      for (let b = 0; b < BINS; b++) {
        const k = (VOICE_WINDOW - b) % VOICE_WINDOW;
        power[b] = (re[b]! ** 2 + im[b]! ** 2 + re[k]! ** 2 + im[k]! ** 2) / 2 / VOICE_WINDOW;
      }
      const at = found.loud.length;
      // Every pitch is there twice in a spectrum, but only half of them were counted.
      found.loud.push(-0.691 + db(power.reduce((all, p, b) => all + p * WEIGHTS[b]!, 0) / HOP));
      found.words.push(sum(power, WORDS, WORDS_END) / HOP);
      found.deep.push(sum(power, 0, DEEP_END) / HOP);
      found.sharp.push(20 * Math.log10(highest + 1e-9));
      NOISE_BANDS.forEach((from, b) => (found.bands[at * NOISE_BANDS.length + b] = mean(power, from, NOISE_BANDS[b + 1] ?? BINS)));
      highest = 0;
      left.copyWithin(0, HOP);
      right.copyWithin(0, HOP);
      filled = HOP;
      if (at + 1 >= most) return found;
    }
  }
  return found;
}

/** Looks in which nobody speaks. Without a pause long enough these are the quietest ones, if they are all equally quiet, as a noise is. */
function between({ words }: Looks, pauses: Sound['silences']): number[] {
  const quiet = pauses.flatMap(([from, to]) => words.flatMap((_, i) => (i >= looks(from) && i < looks(to) ? [i] : [])));
  if (quiet.length >= FEW) return quiet;
  const line = share(words, 0.08);
  return db(line) - db(share(words, 0.02)) < 4 ? words.flatMap((power, i) => (power <= line ? [i] : [])) : [];
}

/**
 * How much of the room is heard: what is left of a word a seventh of a second after it ended, dB. Many words end softly, so the
 * quicker ones tell of the room. Where they are gone at once, there is none, however softly the others end.
 */
function ringing({ words }: Looks, speaking: number[], noise: number): number {
  const spoken = share(speaking.map((i) => words[i]!), 0.6);
  const rests = (line: number, next: (last: number) => number) => {
    const found: number[] = [];
    let last = -1;
    words.forEach((power, i) => {
      if (power > line) last = i;
      else if (last >= 0 && i - last === looks(0.22)) {
        const rest = mean(words, last + looks(0.1), last + looks(0.2)) - noise;
        found.push(rest > noise / 2 ? db(rest / next(last)) : NOTHING);
      }
    });
    return found.length ? share(found, 0.27) : NOTHING;
  };
  const fades = rests(spoken / 16, (last) => mean(words, Math.max(0, last - looks(0.1)), last + 1));
  return fades < -30 ? NOTHING : rests(spoken / 2, () => spoken);
}

/** How strong every one of the lowest pitches is all the time: in most of the pauses, or, where there are none, in most pieces of the recording. Tones stand there with their power. */
function lowest({ slow }: Looks, pauses: Sound['silences']): Float64Array {
  const rate = SAMPLE_RATE / SLOW;
  const quiet = pauses.flatMap(([from, to]) => pieces(Math.round(from * rate), Math.min(slow.length, Math.round(to * rate)))).filter((p) => p.length >= 0.2 * rate);
  const fft = new Fft(LONG);
  const spectra = (quiet.length ? quiet : pieces(0, slow.length)).map(({ start, length }) => {
    const [re, im] = [new Float64Array(LONG), new Float64Array(LONG)];
    for (let i = 0; i < length; i++) re[i] = slow[start + i]! * (1 - Math.cos((2 * Math.PI * (i + 0.5)) / length));
    fft.run(re, im);
    return Float32Array.from({ length: Math.ceil((TONES + 1) * 60 * PER_HZ) }, (_, b) => (2 * (re[b]! ** 2 + im[b]! ** 2)) / length ** 2);
  });
  return Float64Array.from({ length: spectra[0]!.length }, (_, b) => share(spectra.map((s) => s[b]!), 0.25));
}

const pieces = (from: number, to: number): { start: number; length: number }[] =>
  Array.from({ length: Math.max(1, Math.ceil((to - from) / LONG)) }, (_, i) => ({ start: from + i * LONG, length: Math.min(LONG, to - from - i * LONG) }));

/** The tone of mains current with those above it, and how loud they are to an ear, in dB of full scale. `lowest` is the power of the first of them. */
function hum(low: Float64Array): { hz: number; level: number; lowest: number } | null {
  const near = (hz: number, by: number) => low.subarray(Math.round((hz - by) * PER_HZ), Math.round((hz + by) * PER_HZ) + 1);
  const [found] = [50, 60].map((mains) => {
    const tones = Array.from({ length: TONES }, (_, i) => i + 1).flatMap((n) => {
      const from = Math.round(n * (mains - OFF) * PER_HZ);
      const top = from + near(n * mains, n * OFF).reduce((best, power, i, all) => (power > all[best]! ? i : best), 0);
      const [a, b, c] = [db(low[top - 1]!), db(low[top]!), db(low[top + 1]!)];
      if (b < Math.max(a, c) || b - db(share([...near((n - 0.5) * mains, 8), ...near((n + 0.5) * mains, 8)], 0.5)) < STANDS_OUT) return [];
      return [{ n, hz: (top + (a - c) / (2 * (a - 2 * b + c))) / PER_HZ / n, power: low[top]!, loud: low[top]! * heardAt(n * mains) }];
    });
    // They belong together, so they tell the same pitch. A bass note or the ring of a room does not.
    const strongest = tones.reduce<(typeof tones)[number] | null>((a, b) => (a && a.loud > b.loud ? a : b), null);
    const own = tones.filter((t) => Math.abs(t.hz - strongest!.hz) < 0.1);
    const loud = sum(own.map((t) => t.loud));
    return { count: own.length, hz: sum(own.map((t) => t.hz * t.loud)) / loud, loud, lowest: own[0]?.n === 1 ? own[0].power : 0 };
  }).filter((f) => f.count >= 2).sort((a, b) => b.count - a.count || b.loud - a.loud);
  return found ? { hz: Math.round(found.hz * 100) / 100, level: db(found.loud), lowest: found.lowest } : null;
}

/** Null when nobody can be heard in it. */
export async function measureVoice(path: string, { duration, loudness, silences }: Pick<Sound, 'duration' | 'loudness' | 'silences'>, signal?: AbortSignal): Promise<VoiceSound | null> {
  if (loudness === null) return null;
  const found = await look(path, duration, signal);
  const { loud, words, deep, sharp, bands } = found;
  const speaking = loud.flatMap((level, i) => (level > loudness - 15 ? [i] : []));
  if (!speaking.length) return null;
  const pauses = silences.map(([from, to]): [number, number] => [from + AFTER, to - BEFORE]).filter(([from, to]) => to > from);
  const quiet = between(found, pauses);
  const near = (level: number) => Math.round(Math.max(NOTHING, level - loudness) * 10) / 10;

  const mains = quiet.length ? hum(lowest(found, pauses)) : null;
  const under = quiet.length ? share(quiet.map((i) => deep[i]!), 0.5) : 0;
  // What is left without the tone of the mains, which both ears hear.
  const rest = under - 2 * (mains?.lowest ?? 0);

  const span = looks(0.4);
  const level = loud.map((l) => 10 ** (l / 10));
  const silent = loud.map((_, i) => (silences.some(([from, to]) => i >= looks(from) && i < looks(to)) ? 1 : 0));
  const spoken = level.flatMap((_, i) => (i + span <= level.length && sum(silent, i, i + span) < span / 2 ? [db(mean(level, i, i + span))] : [])).filter((l) => l > loudness - 20);
  return {
    noise: quiet.length ? NOISE_BANDS.map((_, b) => Math.round(Math.max(-120, db(share(quiet.map((i) => bands[i * NOISE_BANDS.length + b]!), 0.5))))) : [],
    rumble: rest > under / 4 ? near(db(rest)) : NOTHING,
    ...(mains && { hum: { hz: mains.hz, level: near(mains.level) } }),
    sharp: near(share(speaking.map((i) => sharp[i]!), 0.97)),
    room: Math.round(ringing(found, speaking, quiet.length ? share(quiet.map((i) => words[i]!), 0.5) : 0) * 10) / 10,
    quiet: near(share(spoken, 0.1)),
    loud: near(share(spoken, 0.9)),
  };
}

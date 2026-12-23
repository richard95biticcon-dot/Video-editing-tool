/**
 * Finds out how two recordings of the same event lie on each other, by their sound. First roughly, by how loud they are from
 * moment to moment, which costs little even for hours. Then exactly, by the sound itself in a few places.
 */
import { Fft } from './fft';
import { byteToPeak, peakToByte, type Peaks } from './peaks';

/** Steps the loudness of both recordings is compared in, together. Longer recordings get longer steps. */
const MOST_STEPS = 2 ** 20;
/** Seconds that two recordings have to share before a likeness means anything. */
const LEAST_SHARED = 3;
/** Seconds: slower changes than this say more about the microphone than about what happened. */
const SLOW = 0.75;

/** Loudness from moment to moment, freed from the level of the recording and from slow changes. */
function contour({ data }: Peaks, group: number, slow: number): Float64Array {
  const level = Float64Array.from({ length: Math.floor(data.length / group) }, (_, i) => {
    let sum = 0;
    for (let k = i * group; k < (i + 1) * group; k++) sum += 40 * Math.log10(Math.max(8, data[k]!) / 255);
    return sum / group;
  });
  const sums = new Float64Array(level.length + 1);
  level.forEach((v, i) => (sums[i + 1] = sums[i]! + v));
  return level.map((v, i) => {
    const [a, b] = [Math.max(0, i - slow), Math.min(level.length, i + slow + 1)];
    return Math.max(-20, Math.min(20, v - (sums[b]! - sums[a]!) / (b - a)));
  });
}

export interface Guess {
  /** Seconds between the start of the first recording and that of the second. */
  offset: number;
  /** How far the likeness stands out from what chance gives. */
  strength: number;
}

const powerOfTwo = (n: number): number => 2 ** Math.ceil(Math.log2(Math.max(2, n)));

/** The most likely places, best first. The right one is nearly always among them, but only a look at the sound itself tells which. */
export function guessOffsets(a: Peaks, b: Peaks, count = 5): Guess[] {
  const group = Math.max(1, Math.ceil((a.data.length + b.data.length) / MOST_STEPS));
  const step = (a.bucket * group) / a.sampleRate;
  const [x, y] = [contour(a, group, Math.round(SLOW / step)), contour(b, group, Math.round(SLOW / step))];
  const size = powerOfTwo(x.length + y.length);
  const fft = new Fft(size);
  const [re, im] = [new Float64Array(size), new Float64Array(size)];
  re.set(x);
  im.set(y);
  fft.run(re, im);
  multiply(re, im, () => 1);
  fft.back(re, im);
  const energy = (of: Float64Array) => {
    const out = new Float64Array(of.length + 1);
    of.forEach((v, i) => (out[i + 1] = out[i]! + v * v));
    return out;
  };
  const [ex, ey] = [energy(x), energy(y)];
  const least = Math.min(LEAST_SHARED / step, x.length / 2, y.length / 2);
  const strength = new Float64Array(x.length + y.length + 1);
  for (let shift = -y.length; shift <= x.length; shift++) {
    const [from, to] = [Math.max(0, shift), Math.min(x.length, y.length + shift)];
    if (to - from < least) continue;
    const both = (ex[to]! - ex[from]!) * (ey[to - shift]! - ey[from - shift]!);
    strength[shift + y.length] = both > 0 ? (re[(shift + size) % size]! / Math.sqrt(both)) * Math.sqrt(to - from) : 0;
  }
  const found: Guess[] = [];
  const apart = Math.round(0.4 / step);
  for (let n = 0; n < count; n++) {
    let best = 0;
    for (let i = 0; i < strength.length; i++) if (strength[i]! > strength[best]!) best = i;
    if (strength[best]! <= 0) break;
    found.push({ offset: (best - y.length) * step, strength: strength[best]! });
    strength.fill(0, Math.max(0, best - apart), best + apart + 1);
  }
  return found;
}

/**
 * Takes the spectrum of a + ib and leaves that of a against b in its place. `weigh` gets the size of every pitch and answers
 * what to multiply it by.
 */
function multiply(re: Float64Array, im: Float64Array, weigh: (size: number, k: number) => number): void {
  const size = re.length;
  for (let k = 0; k <= size / 2; k++) {
    const n = (size - k) % size;
    const [ar, ai] = [(re[k]! + re[n]!) / 2, (im[k]! - im[n]!) / 2];
    const [br, bi] = [(im[k]! + im[n]!) / 2, (re[n]! - re[k]!) / 2];
    const [cr, ci] = [ar * br + ai * bi, ai * br - ar * bi];
    const w = weigh(Math.hypot(cr, ci), k);
    re[k] = re[n] = cr * w;
    im[k] = ci * w;
    im[n] = -ci * w;
  }
  im[0] = 0;
}

/** Hz. Below is hum and rumble, above there is little that two microphones have in common. */
const [LOWEST, HIGHEST] = [150, 5000];
/** Mean square of a stretch without anything in it (-90 dB). Two of those are alike without meaning anything. */
const EMPTY = 1e-9;

/**
 * How many samples `b` comes later than `a` (negative: earlier), looked for up to `reach` samples away. Every pitch counts the
 * same, so a room, another microphone or a hum does not matter. By chance alone the strength reaches 4 to 5.
 */
export function delayOf(a: Float32Array, b: Float32Array, rate: number, reach: number): { delay: number; strength: number } {
  const length = Math.min(a.length, b.length);
  const power = (of: Float32Array) => of.reduce((sum, x) => sum + x * x, 0) / of.length;
  if (!length || power(a) < EMPTY || power(b) < EMPTY) return { delay: 0, strength: 0 };
  const size = powerOfTwo(length);
  const fft = new Fft(size);
  const [re, im] = [new Float64Array(size), new Float64Array(size)];
  for (let i = 0; i < length; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length);
    re[i] = a[i]! * w;
    im[i] = b[i]! * w;
  }
  fft.run(re, im);
  const [low, high] = [(LOWEST * size) / rate, (HIGHEST * size) / rate];
  multiply(re, im, (sum, k) => (k < low || k > high || sum < 1e-18 ? 0 : 1 / sum));
  fft.back(re, im);
  // Sound that comes later in b lies at a negative place here.
  const at = (delay: number) => re[(size - delay) % size]!;
  let best = -reach;
  for (let d = -reach; d <= reach; d++) if (at((d + size) % size) > at((best + size) % size)) best = d;
  const near = (d: number) => at((d + size) % size);
  const around = Math.round(rate * 0.003);
  let [sum, count] = [0, 0];
  for (let d = -reach; d <= reach; d++) {
    if (Math.abs(d - best) <= around) continue;
    sum += near(d) ** 2;
    count++;
  }
  const chance = Math.sqrt(sum / Math.max(1, count));
  const [before, top, after] = [near(best - 1), near(best), near(best + 1)];
  const bend = before - 2 * top + after;
  return { delay: best + (bend < 0 ? (0.5 * (before - after)) / bend : 0), strength: chance > 0 ? top / chance : 0 };
}

// ---------------------------------------------------------------------------------------------------------------------
// Both steps together

/** A recording that is read only where it is needed. */
export interface Recording {
  peaks: Peaks;
  /** Samples per second of what `read` gives. */
  rate: number;
  /** One channel, from this second on. */
  read: (from: number, seconds: number) => Promise<Float32Array>;
}

export interface Match {
  /** Seconds between the start of the first recording and that of the second. */
  offset: number;
  /** Seconds of the first recording that go by during one second of the second. No two devices run quite alike. */
  pace: number;
  /** In how many places the sound of both was compared and said the same. */
  places: number;
  /** How far the best of them stood out from chance. */
  strength: number;
}

/** Seconds that are compared at a time, and how far the guess may be off. */
const [LOOK, REACH] = [8, 0.5];
const PLACES = 6;
/** Wrong places reach 7 at most, right ones 9 and more. Two that agree are proof, and so is a single one that is far beyond chance. */
const [SURE, ALONE] = [8, 12];
/** Seconds that two places may contradict each other by, and how far apart two clocks can run at most. */
const [SLACK, DRIFT] = [0.003, 5e-4];
/** Seconds between the first and the last place from which on they tell how fast the clocks run. */
const TELLS_PACE = 60;

const secondsOf = ({ data, bucket, sampleRate }: Peaks): number => (data.length * bucket) / sampleRate;

/** Where in from..to of the first recording both have something to hear, `look` seconds long. */
function clearest(a: Peaks, b: Peaks, offset: number, from: number, to: number, look: number): number {
  const power = ({ data, bucket, sampleRate }: Peaks, start: number) => {
    const [first, last] = [Math.round((start * sampleRate) / bucket), Math.round(((start + look) * sampleRate) / bucket)];
    let sum = 0;
    for (let i = Math.max(0, first); i < Math.min(data.length, last); i++) sum += byteToPeak(data[i]!) ** 2;
    return sum;
  };
  const starts = Array.from({ length: Math.floor(Math.max(0, to - from - look) / 0.5) + 1 }, (_, i) => from + i * 0.5);
  const [pa, pb] = [starts.map((s) => power(a, s)), starts.map((s) => power(b, s - offset))];
  const [most, other] = [Math.max(1e-9, ...pa), Math.max(1e-9, ...pb)];
  const worth = starts.map((_, i) => Math.min(pa[i]! / most, pb[i]! / other));
  return starts[worth.indexOf(Math.max(...worth))]!;
}

interface Place {
  /** Seconds in the second recording. */
  at: number;
  offset: number;
  strength: number;
}

/** Compares the sound itself around a guess. Null when it was wrong. */
async function confirm(a: Recording, b: Recording, guess: number): Promise<Match | null> {
  const [from, to] = [Math.max(0, guess), Math.min(secondsOf(a.peaks), secondsOf(b.peaks) + guess)];
  const look = Math.min(LOOK, to - from);
  if (look < 1) return null;
  const count = Math.min(PLACES, Math.max(1, Math.floor((to - from) / look)));
  const part = (to - from) / count;
  const found: Place[] = [];
  // From the middle outwards, because the middle is the most likely to be part of both.
  const order = Array.from({ length: count }, (_, i) => i).sort((x, y) => Math.abs(x - (count - 1) / 2) - Math.abs(y - (count - 1) / 2));
  for (const [tried, i] of order.entries()) {
    if (tried === 3 && !found.length) return null;
    const start = clearest(a.peaks, b.peaks, guess, from + i * part, from + (i + 1) * part, look);
    const [x, y] = await Promise.all([a.read(start, look), b.read(start - guess, look)]);
    const { delay, strength } = delayOf(x, y, a.rate, Math.round(REACH * a.rate));
    if (strength >= SURE) found.push({ at: start - guess + look / 2, offset: guess - delay / a.rate, strength });
  }
  const agree = (one: Place) => found.filter((p) => Math.abs(p.offset - one.offset) <= SLACK + DRIFT * Math.abs(p.at - one.at));
  const same = found.map(agree).reduce((most, next) => (next.length > most.length ? next : most), []);
  const strength = Math.max(0, ...same.map((p) => p.strength));
  if (same.length < 2 && strength < ALONE) return null;
  return { ...line(same), places: same.length, strength };
}

/** The offset at the start of the second recording and the pace, from what the places say. */
function line(places: Place[]): { offset: number; pace: number } {
  const mean = (of: (p: Place) => number) => places.reduce((sum, p) => sum + of(p), 0) / places.length;
  const [at, offset] = [mean((p) => p.at), mean((p) => p.offset)];
  const times = places.map((p) => p.at);
  if (Math.max(...times) - Math.min(...times) < TELLS_PACE) return { offset, pace: 1 };
  const slope = mean((p) => (p.at - at) * (p.offset - offset)) / mean((p) => (p.at - at) ** 2);
  return { offset: offset - slope * at, pace: 1 + slope };
}

/** How the second recording lies on the first. Null when they are not of the same event, or when that cannot be said for sure. */
export async function matchRecordings(a: Recording, b: Recording): Promise<Match | null> {
  for (const { offset } of guessOffsets(a.peaks, b.peaks)) {
    const match = await confirm(a, b, offset);
    if (match) return match;
  }
  return null;
}

/** Seconds: the steps in which a result is compared with its recording, how far off it is looked for, and what nobody would notice. */
const [FINE, FAR, NOTICED] = [0.005, 0.6, 0.01];
/** How alike the loudness of both has to be, and how much more so than without any shift. */
const [ALIKE, CLEARLY] = [0.5, 0.02];

/**
 * Seconds by which everything comes later in `made` than in the recording it was made from (negative: sooner). It goes by how loud both are from moment
 * to moment, so it holds as well when another voice says the words. Zero when nothing can be told, or when nobody would notice.
 */
export function lateness(recording: Float32Array, made: Float32Array, rate: number): number {
  const bucket = Math.round(rate * FINE);
  const [x, y] = [recording, made].map((sound) => {
    const data = Uint8Array.from({ length: Math.floor(sound.length / bucket) }, (_, i) => peakToByte(sound.subarray(i * bucket, (i + 1) * bucket).reduce((most, v) => Math.max(most, Math.abs(v)), 0)));
    return contour({ data, bucket, sampleRate: rate }, 1, Math.round(SLOW / FINE));
  }) as [Float64Array, Float64Array];
  const likeness = (shift: number): number => {
    let [both, a, b] = [0, 0, 0];
    for (let i = Math.max(0, -shift); i < Math.min(x.length, y.length - shift); i++) {
      const [v, w] = [x[i]!, y[i + shift]!];
      both += v * w;
      a += v * v;
      b += w * w;
    }
    return a && b ? both / Math.sqrt(a * b) : 0;
  };
  const reach = Math.round(FAR / FINE);
  let [best, found] = [likeness(0) + CLEARLY, 0];
  for (let shift = -reach; shift <= reach; shift++) {
    const alike = likeness(shift);
    if (alike > best) [best, found] = [alike, shift];
  }
  return best >= ALIKE && Math.abs(found) * FINE >= NOTICED && Math.abs(found) < reach ? (found * bucket) / rate : 0;
}

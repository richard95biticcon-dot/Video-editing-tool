/** Loudness as broadcasters and platforms measure it (ITU-R BS.1770-4), and bringing a mix to a target with safe peaks. */
import { Biquad, fromDb } from './filters';
import { RATE, stereo, type Stereo } from './sound';

const db = (amplitude: number): number => 20 * Math.log10(amplitude);

/** The two filters that make a meter hear like an ear, for any sample rate. */
function earFilters(rate: number): Biquad[] {
  const shelf = (() => {
    const k = Math.tan((Math.PI * 1681.974450955533) / rate);
    const q = 0.7071752369554196;
    const vh = 10 ** (3.999843853973347 / 20);
    const vb = vh ** 0.4996667741545416;
    const a0 = 1 + k / q + k * k;
    return new Biquad([(vh + (vb * k) / q + k * k) / a0, (2 * (k * k - vh)) / a0, (vh - (vb * k) / q + k * k) / a0, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0]);
  })();
  const k = Math.tan((Math.PI * 38.13547087602444) / rate);
  const q = 0.5003270373238773;
  const a0 = 1 + k / q + k * k;
  return [shelf, new Biquad([1, -2, 1, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0])];
}

const lufs = (power: number): number => -0.691 + 10 * Math.log10(power);

/** Mean power, as an ear weighs it, of 0.4 seconds from every tenth of a second on. */
function blocksOf({ left, right }: Stereo, rate: number, shape?: Levelling): number[] {
  const step = Math.round(rate / 10);
  const filters = earFilters(rate);
  const power: number[] = [];
  const piece = stereo(step);
  for (let at = 0; at < left.length; at += step) {
    const length = Math.min(step, left.length - at);
    piece.left.fill(0).set(left.subarray(at, at + length));
    piece.right.fill(0).set(right.subarray(at, at + length));
    shape?.(piece, at, length);
    for (const filter of filters) filter.run(piece, step);
    let sum = 0;
    for (let i = 0; i < step; i++) sum += piece.left[i]! ** 2 + piece.right[i]! ** 2;
    // A last piece that is not full only counts when there is nothing else to go by.
    if (length === step || left.length < 4 * step) power.push(sum / length);
  }
  const blocks: number[] = [];
  for (let i = 0; i + 4 <= power.length; i++) blocks.push((power[i]! + power[i + 1]! + power[i + 2]! + power[i + 3]!) / 4);
  if (!blocks.length && power.length) blocks.push(power.reduce((a, b) => a + b) / power.length);
  return blocks;
}

/** Loudness of the whole, without its pauses. -Infinity for silence. */
function together(blocks: number[]): number {
  const loudness = (list: number[]): number => (list.length ? lufs(list.reduce((a, b) => a + b) / list.length) : -Infinity);
  const above = (list: number[], limit: number): number[] => list.filter((p) => lufs(p) > limit);
  const audible = above(blocks, -70);
  return loudness(above(audible, loudness(audible) - 10));
}

/** Integrated loudness in LUFS, -Infinity for silence. `shape` may still change each piece before it is measured. */
export const integratedLoudness = (sound: Stereo, rate: number, shape?: Levelling): number => together(blocksOf(sound, rate, shape));

const PHASES = 4;
const REACH = 12;
/** Three filters that work out what lies a quarter, half and three quarters of the way between two samples. */
const between = Array.from({ length: PHASES - 1 }, (_, p) => {
  const taps = Float32Array.from({ length: 2 * REACH }, (_, i) => {
    const x = i - REACH + 1 - (p + 1) / PHASES;
    return (Math.sin(Math.PI * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos((Math.PI * x) / (REACH + 0.5)));
  });
  const sum = taps.reduce((a, b) => a + b);
  return taps.map((t) => t / sum);
});

/** Highest level the wave reaches at or right after sample `i`, between the samples too. */
function truePeakAt(side: Float32Array, i: number): number {
  let peak = Math.abs(side[i]!);
  for (const taps of between) {
    let sum = 0;
    for (let t = 0; t < 2 * REACH; t++) sum += (side[i + t - REACH + 1] ?? 0) * taps[t]!;
    peak = Math.max(peak, Math.abs(sum));
  }
  return peak;
}

/** Peaks are kept, and levels changed, in steps of this many samples. */
const CELL = 16;

/** The true peak of every cell. Cells that stay clearly under `floor` are left at zero, which saves most of the work. */
function peaksAbove({ left, right }: Stereo, floor: number): Float32Array {
  const cells = Math.ceil(left.length / CELL);
  const rough = Float32Array.from({ length: cells }, (_, c) => {
    let max = 0;
    for (let i = c * CELL; i < Math.min(left.length, (c + 1) * CELL); i++) max = Math.max(max, Math.abs(left[i]!), Math.abs(right[i]!));
    return max;
  });
  return rough.map((level, c) => {
    // Between two samples the wave can rise well above both of them.
    if (Math.max(rough[c - 1] ?? 0, level, rough[c + 1] ?? 0) < floor / 2) return 0;
    let max = 0;
    for (let i = c * CELL; i < Math.min(left.length, (c + 1) * CELL); i++) max = Math.max(max, truePeakAt(left, i), truePeakAt(right, i));
    return max;
  });
}

/** In LUFS and dBTP. `loudest` is the loudest 0.4 seconds, which is what a short sound is judged by. */
export function measureLoudness(buffer: AudioBuffer): { integrated: number; loudest: number; truePeak: number } {
  const left = buffer.getChannelData(0);
  const mono = buffer.numberOfChannels === 1;
  const sound = { left, right: mono ? left : buffer.getChannelData(1) };
  let loudest = 0;
  for (const side of [sound.left, sound.right]) for (const x of side) loudest = Math.max(loudest, Math.abs(x));
  const peak = peaksAbove(sound, loudest).reduce((a, b) => Math.max(a, b), 0);
  const blocks = blocksOf(sound, buffer.sampleRate);
  // Loudness adds up the channels, so a mono file must not count twice.
  const twice = mono ? 10 * Math.log10(2) : 0;
  return { integrated: together(blocks) - twice, loudest: lufs(blocks.reduce((a, b) => Math.max(a, b), 0)) - twice, truePeak: db(peak) };
}

/** dBTP. What platforms ask for, so that the players' own converters do not crackle. */
const CEILING = -1;
/** Mixes quieter than this are room noise, and noise is not worth raising by more than this. */
const SILENT = -50;
const MOST_GAIN = 24;
/** Cells of warning before a peak (4 ms), and how much of the way back up the level goes per cell (150 ms). */
const AHEAD = 12;
const RELEASE = CELL / (0.15 * RATE);

/** Level at every cell boundary so that nothing passes the highest amplitude: it eases down before a peak and comes back slowly. */
function limiterCurve(peaks: Float32Array, gain: number, highest: number): Float32Array {
  const points = peaks.length + 1;
  const most = (p: number) => Math.min(1, highest / Math.max(1e-9, gain * Math.max(peaks[p - 1] ?? 0, peaks[p] ?? 0)));
  const held = new Float32Array(points);
  let level = 1;
  for (let p = 0; p < points; p++) {
    let needed = 1;
    for (let k = p; k <= Math.min(points - 1, p + AHEAD); k++) needed = Math.min(needed, most(k));
    level = Math.min(needed, level + (1 - level) * RELEASE);
    held[p] = level;
  }
  // An average over the warning time turns the steps into slopes that reach each level just in time.
  const curve = new Float32Array(points);
  let sum = held[0]! * (AHEAD + 1);
  for (let p = 0; p < points; p++) {
    sum += held[p]! - held[Math.max(0, p - AHEAD - 1)]!;
    curve[p] = sum / (AHEAD + 1);
  }
  return curve;
}

/** Changes the level of a piece of sound that begins at sample `at`. */
export type Levelling = (piece: Stereo, at: number, length: number) => void;

/** How to bring a finished mix to its target loudness: with one steady gain, holding the true peaks under a ceiling in dBTP. */
export function levelling(sound: Stereo, rate: number, target: number, ceiling = CEILING): Levelling {
  const now = integratedLoudness(sound, rate);
  // The measured peaks are a little lower than the real ones between two samples.
  const top = fromDb(ceiling - 0.05);
  let boost = now < SILENT ? 0 : Math.min(MOST_GAIN, target - now);
  const highest = boost + 3;
  const peaks = peaksAbove(sound, top / fromDb(highest));
  let curve = limiterCurve(peaks, fromDb(boost), top);
  const shape = (piece: Stereo, at: number, length: number) => {
    const gain = fromDb(boost);
    for (let i = 0; i < length; i++) {
      const x = (at + i) / CELL;
      const p = Math.floor(x);
      const level = gain * (curve[p]! + (curve[p + 1]! - curve[p]!) * (x - p));
      piece.left[i]! *= level;
      piece.right[i]! *= level;
    }
  };
  // Holding peaks down takes some loudness away again. Up to 3 dB of that is made up for.
  for (let round = 0; round < 3 && boost && curve.some((level) => level < 1); round++) {
    const short = target - integratedLoudness(sound, rate, shape);
    if (short < 0.05) break;
    boost = Math.min(highest, boost + short);
    curve = limiterCurve(peaks, fromDb(boost), top);
  }
  return shape;
}

/** Brings a finished mix to its target loudness, in place. */
export const master = (sound: Stereo, rate: number, target: number, ceiling?: number): void => levelling(sound, rate, target, ceiling)(sound, 0, sound.left.length);

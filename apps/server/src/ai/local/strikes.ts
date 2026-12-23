/** What sounds made in code are put together from: knocks, bells, and noise as two ears hear it. */
import { Filter, TAU, fall, mono, rise, samples, stereo, type Random, type Track } from './synth';

export interface Sound {
  seconds: number;
  length: number;
  /** Factor for frequencies: 1 is neutral, below it is duller, above it is brighter. */
  tone: number;
  rng: Random;
}

export const noise = (rng: Random): number => rng() * 2 - 1;

/** One short knock: noise in a narrow band, with an optional tone under it. */
export const knock = (rng: Random, hz: number, time: number, { q = 1.5, thump = 0, thumpHz = 200, seconds = time * 8 } = {}): Track => {
  const filter = new Filter(hz, q);
  return mono(samples(seconds), (_, t) => {
    const strike = rise(t, 0.0004) * (filter.run(noise(rng)).band * fall(t, time) * 1.6);
    return strike + thump * rise(t, 0.001) * Math.sin(TAU * thumpHz * t) * fall(t, time * 3);
  });
};

export const bell = (length: number, hz: number, time: number, partials: [ratio: number, gain: number, time: number][]): Track =>
  mono(length, (_, t) => rise(t, 0.0015) * partials.reduce((sum, [ratio, gain, share]) => (hz * ratio < 20_000 ? sum + gain * Math.sin(TAU * hz * ratio * t) * fall(t, time * share) : sum), 0));

export const BRASS: [number, number, number][] = [[1, 1, 1], [2, 0.42, 0.7], [2.76, 0.3, 0.45], [4.1, 0.18, 0.3], [5.4, 0.2, 0.22], [8.9, 0.1, 0.1]];
export const WOOD: [number, number, number][] = [[1, 1, 1], [2, 0.2, 0.6], [3.98, 0.3, 0.18], [9.2, 0.08, 0.06]];

/** Seconds of its end that lie over its beginning when a background goes round. What swells has to stand where it stood then. */
const OVERLAP = 1;
export const roundOf = (seconds: number): number => Math.max(seconds / 2, seconds - OVERLAP);

/** Noise as two ears hear it: partly the same on both sides. */
export function ears({ length, rng }: Sound): Track {
  const out = stereo(length);
  for (let i = 0; i < length; i++) {
    const both = noise(rng) * 0.6;
    out.left[i] = both + noise(rng) * 0.8;
    out.right[i] = both + noise(rng) * 0.8;
  }
  return out;
}

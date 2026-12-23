import { NOISE_BANDS } from '@cutroom/core';
import { expect, test } from 'vitest';
import { Drier } from './room';
import { RATE, stereo, type Sound, type Stereo } from './sound';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** The same numbers every time. */
function noise(): () => number {
  let state = 1;
  return () => ((state = (state * 48_271) % 2_147_483_647) / 2_147_483_647) * 2 - 1;
}

/** A word of a fifth of a second every 0.8 seconds, in a room that rings on after it. */
function talk(seconds: number, ring: number): Float32Array {
  const next = noise();
  return Float32Array.from({ length: at(seconds) }, (_, i) => {
    const t = (i / RATE) % 0.8;
    return next() * 0.3 * (t < 0.2 ? 1 : 0.4 * 10 ** ((-3 * (t - 0.2)) / ring));
  });
}

const recording = (samples: Float32Array): Sound => ({
  load: () => null,
  read: (from, count, out) => {
    for (let i = 0; i < count; i++) out.left[i] = out.right[i] = samples[from + i] ?? 0;
  },
});

function play(sound: Sound, from: number, seconds: number): Stereo {
  const out = stereo(at(seconds));
  for (let i = 0; i < out.left.length; i += 512) sound.read(at(from) + i, Math.min(512, out.left.length - i), { left: out.left.subarray(i), right: out.right.subarray(i) });
  return out;
}

/** Level in dB between two moments of every word. */
function level(samples: Float32Array, from: number, to: number): number {
  let [sum, count] = [0, 0];
  for (let i = at(0.8); i < samples.length; i++) {
    const t = (i / RATE) % 0.8;
    if (t < from || t >= to) continue;
    sum += samples[i]! ** 2;
    count++;
  }
  return 10 * Math.log10(sum / count);
}

test.each([0.4, 0.7])('what rings on in a room of %s seconds goes down, the words stay', (ring) => {
  const wet = talk(4, ring);
  const quieter = (amount: number, from: number, to: number) => level(play(new Drier(recording(wet), amount), 0, 4).left, from, to) - level(wet, from, to);
  expect(quieter(0.3, 0.35, 0.7)).toBeLessThan(-3.5);
  expect(quieter(0.7, 0.35, 0.7)).toBeLessThan(-7);
  expect(Math.abs(quieter(0.7, 0.02, 0.2))).toBeLessThan(2);
});

test('nothing moves in time, and both sides stay apart', () => {
  const tone: Sound = { load: () => null, read: (from, count, out) => {
    for (let i = 0; i < count; i++) {
      out.left[i] = 0.3 * Math.sin((2 * Math.PI * 440 * (from + i)) / RATE);
      out.right[i] = 0;
    }
  } };
  const { left, right } = play(new Drier(tone, 0.5), 2, 0.5);
  const before = play(tone, 2, 0.5).left;
  const [same, size] = left.reduce(([a, b], x, i) => [a + x * before[i]!, b + before[i]! ** 2], [0, 0]);
  expect(same / size).toBeGreaterThan(0.75);
  expect(Math.max(...right.map(Math.abs))).toBeLessThan(1e-6);
});

/** White noise of this RMS level in dB, and how it is measured. */
function hiss(db: number, length: number): { samples: Float32Array; noise: number[] } {
  const next = noise();
  return { samples: Float32Array.from({ length }, () => next() * Math.sqrt(3) * 10 ** (db / 20)), noise: NOISE_BANDS.map(() => db) };
}

test.each([[0.3, 0], [0.7, 0], [0.7, 0.5]])('noise that was measured goes down by 24 dB times %d, and the words stay, with the room at %d', (amount, room) => {
  const dry = talk(4, 0.05);
  const { samples, noise: heard } = hiss(-50, dry.length);
  const noisy = dry.map((x, i) => x + samples[i]!);
  const { left } = play(new Drier(recording(noisy), room, { noise: heard, amount }), 0, 4);
  const by = (from: number, to: number) => level(left, from, to) - level(noisy, from, to);
  expect(Math.abs(by(0.45, 0.75) + 24 * amount)).toBeLessThan(1.5);
  expect(Math.abs(by(0.02, 0.18))).toBeLessThan(room ? 1.5 : 0.3);
  // Nothing chirps: single moments do not stick out more than they did.
  const peaks = (x: Float32Array) => Math.max(...x.subarray(at(1.3), at(1.55)).map(Math.abs)) / 10 ** (level(x, 0.5, 0.75) / 20);
  expect(peaks(left)).toBeLessThan(peaks(noisy) * 1.3);
});

test('without noise nothing changes', () => {
  const dry = talk(1, 0.3);
  const { left } = play(new Drier(recording(dry), 0, { noise: hiss(-120, 1).noise, amount: 1 }), 0, 1);
  expect(Math.max(...left.map((x, i) => Math.abs(x - dry[i]!)))).toBeLessThan(1e-4);
});

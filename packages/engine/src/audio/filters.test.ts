import { defaultClipAudio, type ClipAudio } from '@cutroom/core';
import { expect, test } from 'vitest';
import { fromDb, toneChain } from './filters';
import { RATE, stereo } from './sound';

const inDb = (amplitude: number): number => 20 * Math.log10(amplitude);

/** Level in dB of a tone that went through the filters, compared with before. Only the last half second counts, when they have settled. */
function change(settings: Partial<ClipAudio>, hz: number, db = -20, loudness = -20, seconds = 1): number {
  const length = seconds * RATE;
  const sound = stereo(length);
  for (let i = 0; i < length; i++) sound.left[i] = sound.right[i] = fromDb(db) * Math.sin((2 * Math.PI * hz * i) / RATE);
  for (const filter of toneChain({ ...defaultClipAudio(), ...settings }, loudness)) filter.run(sound, length);
  const rms = Math.sqrt(sound.left.subarray(length - RATE / 2).reduce((sum, x) => sum + x * x, 0) / (RATE / 2));
  return inDb(rms * Math.SQRT2) - db;
}

test('a clip without settings has no filters', () => {
  expect(toneChain(defaultClipAudio())).toEqual([]);
});

test('the three bands change what they are named after', () => {
  expect(change({ eqLow: 6 }, 30)).toBeCloseTo(6, 0);
  expect(change({ eqLow: 6 }, 120)).toBeCloseTo(3, 1);
  expect(change({ eqLow: 6 }, 1000)).toBeCloseTo(0, 1);
  expect(change({ eqMid: -8 }, 1800)).toBeCloseTo(-8, 1);
  expect(change({ eqMid: -8 }, 100)).toBeCloseTo(0, 1);
  expect(change({ eqMid: -8 }, 15_000)).toBeCloseTo(0, 0);
  expect(change({ eqHigh: 5 }, 18_000)).toBeCloseTo(5, 0);
  expect(change({ eqHigh: 5 }, 7000)).toBeCloseTo(2.5, 1);
  expect(change({ eqHigh: 5 }, 500)).toBeCloseTo(0, 1);
});

test('the rumble filter takes away what is under its frequency', () => {
  expect(change({ highpass: 100 }, 100)).toBeCloseTo(-3, 1);
  expect(change({ highpass: 100 }, 25)).toBeCloseTo(-24, 0);
  expect(change({ highpass: 100 }, 1000)).toBeCloseTo(0, 1);
});

test('hum is taken out with everything above it, and what lies between stays', () => {
  const hum = (hz: number, settings: Partial<ClipAudio> = {}) => change({ deHum: 1, ...settings }, hz, -30, -20, 4);
  for (const hz of [50, 100, 150, 400]) expect(hum(hz)).toBeLessThan(-35);
  // Mains current is never exactly on its pitch.
  expect(hum(50.05)).toBeLessThan(-20);
  for (const hz of [75, 125, 220, 1000]) expect(Math.abs(hum(hz))).toBeLessThan(0.2);
  expect(hum(60, { humHz: 60 })).toBeLessThan(-35);
  expect(Math.abs(hum(50, { humHz: 60 }))).toBeLessThan(0.2);
  expect(hum(50, { deHum: 0.5 })).toBeCloseTo(-20, 0);
});

test('sharp S sounds are softened, by the measure of the recording', () => {
  for (const loudness of [-30, -16]) {
    const s = (deEss: number, over: number, hz = 7500) => change({ deEss }, hz, loudness + over, loudness);
    expect(s(0.5, 0)).toBeLessThan(-6);
    expect(s(1, 0)).toBeLessThan(s(0.5, 0) - 3);
    // A soft one stays, and so does a loud vowel.
    expect(s(0.5, -25)).toBeCloseTo(0, 4);
    expect(Math.abs(s(1, 6, 800))).toBeLessThan(0.05);
  }
});

test('the compressor brings loud and quiet words together and keeps the overall level', () => {
  for (const loudness of [-30, -20, -14]) {
    const loud = change({ compress: 1 }, 300, loudness + 12, loudness);
    const quiet = change({ compress: 1 }, 300, loudness - 6, loudness);
    expect(quiet - loud).toBeGreaterThan(8);
    expect(Math.abs(change({ compress: 1 }, 300, loudness + 4, loudness))).toBeLessThan(3.5);
    // Half the amount does about half the work.
    const gentle = change({ compress: 0.3 }, 300, loudness - 6, loudness) - change({ compress: 0.3 }, 300, loudness + 12, loudness);
    expect(gentle).toBeGreaterThan(2);
    expect(gentle).toBeLessThan(quiet - loud - 3);
  }
});

test('filters start afresh after a jump', () => {
  const chain = toneChain({ ...defaultClipAudio(), eqLow: 4, compress: 0.5, deEss: 1, deHum: 1 });
  const run = () => {
    const sound = stereo(256);
    sound.left.fill(0.5, 100);
    for (const filter of chain) filter.run(sound, 256);
    return [...sound.left];
  };
  const first = run();
  for (const filter of chain) filter.reset();
  expect(run()).toEqual(first);
});

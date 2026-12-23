import { expect, test } from 'vitest';
import { fromDb } from './filters';
import { integratedLoudness, master } from './loudness';
import { RATE, stereo, type Stereo } from './sound';

const seconds = (length: number, sample: (t: number, i: number) => [left: number, right: number]): Stereo => {
  const sound = stereo(length * RATE);
  for (let i = 0; i < sound.left.length; i++) [sound.left[i], sound.right[i]] = sample(i / RATE, i);
  return sound;
};
const tone = (db: number, hz = 997) => (t: number): [number, number] => {
  const x = fromDb(db) * Math.sin(2 * Math.PI * hz * t);
  return [x, x];
};
const highest = ({ left, right }: Stereo): number => Math.max(...[left, right].map((side) => side.reduce((most, x) => Math.max(most, Math.abs(x)), 0)));

test('the reference tone of the standard reads what the standard says', () => {
  expect(integratedLoudness(seconds(5, tone(0)), RATE)).toBeCloseTo(0, 1);
  expect(integratedLoudness(seconds(5, tone(-23)), RATE)).toBeCloseTo(-23, 1);
  // One ear alone is 3 dB less, and very low sound counts for less.
  expect(integratedLoudness(seconds(5, (t) => [tone(-20)(t)[0], 0]), RATE)).toBeCloseTo(-23, 1);
  expect(integratedLoudness(seconds(5, tone(-20, 40)), RATE)).toBeLessThan(-24);
});

test('pauses do not count', () => {
  const talk = seconds(12, (t) => (t % 4 < 2 ? tone(-20)(t) : [0, 0]));
  expect(integratedLoudness(talk, RATE)).toBeGreaterThan(-21);
  expect(integratedLoudness(seconds(3, () => [0, 0]), RATE)).toBe(-Infinity);
});

test('a quiet mix is raised to the target, a loud one lowered', () => {
  for (const [level, target] of [[-34, -14], [-6, -16]] as const) {
    const sound = seconds(6, tone(level));
    master(sound, RATE, target);
    expect(integratedLoudness(sound, RATE)).toBeCloseTo(target, 1);
  }
});

test('peaks are held down without distorting what is around them', () => {
  // Quiet tone with a loud blow every second.
  const sound = seconds(8, (t) => {
    const [x] = tone(-24)(t);
    const blow = t % 1 < 0.03 ? 0.8 * Math.sin(2 * Math.PI * 200 * t) : 0;
    return [x + blow, x + blow];
  });
  const lower = { left: sound.left.slice(), right: sound.right.slice() };
  master(sound, RATE, -14);
  expect(highest(sound)).toBeLessThanOrEqual(fromDb(-1));
  expect(highest(sound)).toBeGreaterThan(fromDb(-1.5));
  expect(Math.abs(integratedLoudness(sound, RATE) + 14)).toBeLessThan(1.5);
  // For sound that is packed afterwards. It is hardly quieter by that, even here.
  master(lower, RATE, -14, -2.5);
  expect(highest(lower)).toBeLessThanOrEqual(fromDb(-2.5));
  expect(Math.abs(integratedLoudness(lower, RATE) - integratedLoudness(sound, RATE))).toBeLessThan(1);
});

test('room noise is not blown up, and silence stays silent', () => {
  const noise = seconds(3, (_, i) => [((i * 7919) % 997) / 997 * 0.001, 0]);
  const before = highest(noise);
  master(noise, RATE, -14);
  expect(highest(noise)).toBeCloseTo(before, 6);
  const silence = seconds(2, () => [0, 0]);
  master(silence, RATE, -14);
  expect(highest(silence)).toBe(0);
});

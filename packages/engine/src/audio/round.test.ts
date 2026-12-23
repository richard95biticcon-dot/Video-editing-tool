import { makeAsset, makeClip, makeProject, makeSequence, makeTrack, type Clip, type Project } from '@cutroom/core';
import { expect, test } from 'vitest';
import { Mixer } from './mixer';
import { Rounds } from './round';
import { RATE, stereo, type Sound, type SoundLibrary, type Stereo } from './sound';

const SECONDS = 2;
const LENGTH = SECONDS * RATE;

/** A file of so many samples that is silent before and after, and refuses to be read where nobody loaded it. */
function file(sample: (i: number) => number) {
  const here = new Uint8Array(LENGTH);
  const sound: Sound = {
    load(from, to) {
      const [a, b] = [Math.max(0, from), Math.min(LENGTH, to)];
      if (b <= a || here.subarray(a, b).every(Boolean)) return null;
      here.fill(1, a, b);
      return Promise.resolve();
    },
    read(from, count, out) {
      for (let i = 0; i < count; i++) {
        const at = from + i;
        const inside = at >= 0 && at < LENGTH;
        if (inside && !here[at]) throw new Error(`${at} was never loaded`);
        out.left[i] = inside ? sample(at) : 0;
        out.right[i] = inside ? -sample(at) : 0;
      }
    },
  };
  return { sound, here };
}

const asset = makeAsset({ id: 'rain', kind: 'audio', name: 'rain.wav', duration: SECONDS });
const clip = (fields: Partial<Clip>): Clip => makeClip('audio', { id: 'c', start: 0, duration: 300, assetId: 'rain', ...fields });
/** Tells the place in the file it was read from. */
const place = (i: number) => (i + 1) / LENGTH;
/** Noise that is the same at every run. */
const noise = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * 0.4;
};

function played(source: Sound, fields: Partial<Clip>, from: number, count: number): Stereo {
  const sound = new Rounds().of(clip(fields), asset, source);
  sound.load(from, from + count);
  const out = stereo(count);
  sound.read(from, count, out);
  return out;
}

const loudness = (side: Float32Array, from: number, to: number): number => Math.sqrt(side.subarray(from, to).reduce((sum, v) => sum + v * v, 0) / (to - from));

test('a sound begins again exactly when it is over', () => {
  const { left, right } = played(file(place).sound, { loop: 0 }, -500, 3 * LENGTH);
  expect([left[499], left[500], left[500 + LENGTH - 1], left[500 + LENGTH], left[500 + 2 * LENGTH]]).toEqual([0, place(0), 1, place(0), place(0)].map(Math.fround));
  expect(right[500 + LENGTH + 77]).toBe(Math.fround(-place(77)));
});

test('the end of one round goes under the beginning of the next, and nothing gets louder or softer there', () => {
  const blend = 0.5 * RATE;
  const round = LENGTH - blend;
  const { left } = played(file(noise).sound, { loop: 0.5 }, 0, 3 * round);
  // The first round begins as it is, and then the file goes on as it is up to where the next one begins.
  for (const i of [0, 1, 100, round - 1]) expect(left[i]).toBe(Math.fround(noise(i)));
  const middle = round + blend / 2;
  expect(left[middle]).toBeCloseTo((noise(blend / 2) + noise(round + blend / 2)) * Math.SQRT1_2, 5);
  expect(left[round + blend + 5]).toBe(Math.fround(noise(blend + 5)));
  const plain = loudness(left, 0, round);
  for (let at = round; at < round + blend; at += blend / 8) expect(20 * Math.log10(loudness(left, at, at + blend / 8) / plain)).toBeCloseTo(0, 0);
});

test('a blend is at most half the file, so that every part of it is still heard', () => {
  const { left } = played(file(place).sound, { loop: 60 }, 0, LENGTH);
  expect(left[LENGTH / 2 - 1]).toBe(Math.fround(place(LENGTH / 2 - 1)));
  expect(left[LENGTH / 2]).toBeCloseTo(place(LENGTH / 2), 4);
});

test('only what is heard is fetched, and it is fetched once', () => {
  const { sound: source, here } = file(place);
  const sound = new Rounds().of(clip({ loop: 0.5 }), asset, source);
  const round = 1.5 * RATE;
  expect(sound.load(round + 1000, round + 2000)).not.toBeNull();
  expect(here.reduce((sum, v) => sum + v, 0)).toBe(2000);
  expect(sound.load(round + 1000, round + 2000)).toBeNull();
  sound.load(0, 100 * LENGTH);
  expect(here.every(Boolean)).toBe(true);
});

const project = (only: Clip): Project => {
  const seq = makeSequence({ id: 's', fps: 30, tracks: [makeTrack('audio', { id: 't', clips: [only] })] });
  return makeProject('Test', 'edit', { assets: { rain: asset }, sequences: { s: seq }, activeSequenceId: 's' });
};

function mix(source: Sound, fields: Partial<Clip>, seconds = 10): Float32Array {
  const mixer = new Mixer({ get: () => source } as unknown as SoundLibrary);
  mixer.update(project(clip(fields)), 's');
  mixer.load(0, seconds * RATE);
  const out = stereo(seconds * RATE);
  mixer.read(0, out.left.length, out);
  return out.left;
}

test('in the mix it goes on to the end of its clip, also from the middle, backwards and at another speed', () => {
  const once = mix(file(noise).sound, {});
  expect(loudness(once, 3 * RATE, 9 * RATE)).toBe(0);
  const at = 7.7 * RATE;
  const round = 1.5 * RATE;
  const from = 0.4 * RATE;
  const inside = (i: number) => noise((from + i) % round);
  expect(mix(file(noise).sound, { loop: 0.5, sourceIn: 0.4 })[at]).toBeCloseTo(inside(at), 5);
  // Ten seconds that end where the clip begins, read from their end.
  expect(mix(file(noise).sound, { loop: 0.5, sourceIn: 0.4, reversed: true })[at]).toBeCloseTo(inside(10 * RATE - 1 - at), 5);
  const plain = loudness(once, RATE / 2, RATE);
  for (const speed of [0.7, 1.6]) {
    const quick = mix(file(noise).sound, { loop: 0.5, speed });
    for (let s = 0; s < 9.5; s += 0.5) expect(loudness(quick, s * RATE, (s + 0.5) * RATE) / plain).toBeGreaterThan(0.6);
  }
});

test('the sound of a clip stays the same one until something about it changes', () => {
  const mixer = new Mixer({ get: () => source } as unknown as SoundLibrary);
  const source = file(noise).sound;
  const p = project(clip({ loop: 0.5 }));
  const seq = p.sequences.s!;
  const [track] = seq.tracks;
  const changes = (fields: Partial<Clip>) => mixer.update({ ...p, sequences: { s: { ...seq, tracks: [{ ...track!, clips: [{ ...track!.clips[0]!, ...fields }] }] } } }, 's');
  expect([changes({}), changes({ name: 'Rain' }), changes({ loop: 0.6 }), changes({ loop: 0 })]).toEqual([true, false, true, true]);
});

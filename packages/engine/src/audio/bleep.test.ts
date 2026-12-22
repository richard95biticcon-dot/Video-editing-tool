import { makeAsset, makeClip, makeProject, makeSequence, makeTrack, type Asset, type BleepedWord, type Clip, type Project } from '@cutroom/core';
import { expect, test } from 'vitest';
import { Mixer } from './mixer';
import { RATE, stereo, type Sound, type SoundLibrary, type Stereo } from './sound';

/** A voice that never stops, as a hum of 220 Hz. */
const voice: Sound = {
  load: () => null,
  read: (from, count, out) => {
    for (let i = 0; i < count; i++) out.left[i] = out.right[i] = 0.3 * Math.sin((2 * Math.PI * 220 * (from + i)) / RATE);
  },
};
const library = { get: () => voice } as unknown as SoundLibrary;
const asset: Asset = makeAsset({ id: 'talk', kind: 'video', name: 'talk.mp4', duration: 60, hasAudio: true, loudness: -18 });
const FPS = 30;

/** One clip on the timeline, and a word that is said from 5.2 to 5.6 s of the file. */
function project(clip: Partial<Clip>, words: Partial<BleepedWord>[] = [{}], bleep: Partial<NonNullable<Project['bleep']>> = {}): Project {
  const seq = makeSequence({ id: 's', fps: FPS, tracks: [makeTrack('video', { role: 'main', clips: [makeClip('video', { id: 'c', start: 30, duration: 90, assetId: 'talk', sourceIn: 4, ...clip })] })] });
  return makeProject('Test', 'edit', {
    assets: { talk: asset }, sequences: { s: seq }, activeSequenceId: 's',
    bleep: { on: true, sound: 'tone', mask: 'letters', words: words.map((w) => ({ assetId: 'talk', start: 5.2, end: 5.6, text: 'word', ...w })), ...bleep },
  });
}

function mix(p: Project, seconds = 5, mixer = new Mixer(library)): Stereo {
  mixer.update(p, 's');
  const out = stereo(seconds * RATE);
  mixer.read(0, out.left.length, out);
  return out;
}

/** How much of a pitch there is, by its amplitude. */
function pitch(side: Float32Array, hz: number, from: number, to: number): number {
  let [re, im] = [0, 0];
  const [a, b] = [Math.round(from * RATE), Math.round(to * RATE)];
  for (let i = a; i < b; i++) {
    re += side[i]! * Math.cos((2 * Math.PI * hz * i) / RATE);
    im += side[i]! * Math.sin((2 * Math.PI * hz * i) / RATE);
  }
  return (2 * Math.hypot(re, im)) / (b - a);
}

// The clip begins at 1 s of the timeline.
test.each<[string, Partial<Clip>, [number, number], number]>([
  ['as it is', {}, [2.2, 2.6], 1000],
  ['moved', { start: 45 }, [2.7, 3.1], 1000],
  ['trimmed', { sourceIn: 5.4 }, [1, 1.2], 1000],
  ['twice as fast', { speed: 2, preservePitch: false }, [1.6, 1.8], 2000],
  ['slower, at the same pitch', { speed: 0.5, duration: 120 }, [3.4, 4.2], 1000],
  ['backwards', { reversed: true }, [2.4, 2.8], 1000],
])('the word is covered where it is said: %s', (_, clip, [from, to], hz) => {
  const { left } = mix(project(clip));
  const beeps = Array.from({ length: 980 }, (_, i) => i / 200).filter((at) => pitch(left, hz, at, at + 0.01) > 0.05).map((at) => at + 0.005);
  expect(Math.abs(beeps[0]! - from)).toBeLessThan(0.036);
  expect(Math.abs(beeps.at(-1)! - to)).toBeLessThan(0.036);
  // Without a gap in between. Slowing sound down moves it by up to 35 ms.
  expect(beeps.length).toBeGreaterThan((to - from - 0.03) * 200);
});

test('nothing of the word is left under the tone, and the tone is about as loud as the voice', () => {
  const { left } = mix(project({}));
  expect(pitch(left, 220, 2.21, 2.59)).toBeLessThan(0.003);
  // 2 dB under -18.
  expect(pitch(left, 1000, 2.21, 2.59)).toBeCloseTo(0.1, 2);
  expect(pitch(left, 220, 2.61, 2.9)).toBeCloseTo(0.3, 2);
  expect(pitch(left, 1000, 2.61, 2.9)).toBeLessThan(0.003);
});

test('silence is an alternative, and neither of them clicks', () => {
  const silent = mix(project({}, undefined, { sound: 'silence' })).left;
  expect(Math.max(...silent.subarray(2.21 * RATE, 2.59 * RATE).map(Math.abs))).toBe(0);
  const step = (side: Float32Array) => side.subarray(1.5 * RATE, 3 * RATE).reduce((most, x, i, all) => (i ? Math.max(most, Math.abs(x - all[i - 1]!)) : 0), 0);
  // A sine of 220 Hz at 0.3 moves by 0.0086 from sample to sample, the tone by 0.013.
  expect(step(silent)).toBeLessThan(0.012);
  expect(step(mix(project({})).left)).toBeLessThan(0.02);
});

test('words in a row are one tone, and words of other files are left alone', () => {
  const { left } = mix(project({}, [{}, { start: 5.61, end: 5.9 }, { assetId: 'other', start: 4.2, end: 4.8 }]));
  expect(pitch(left, 220, 2.58, 2.63)).toBeLessThan(0.01);
  expect(pitch(left, 220, 1.2, 1.8)).toBeCloseTo(0.3, 2);
});

test('playback is only disturbed when something about the sound changes', () => {
  const mixer = new Mixer(library);
  const p = project({});
  expect(mixer.update(p, 's')).toBe(true);
  expect(mixer.update({ ...p, bleep: { ...p.bleep!, mask: 'stars', words: [...p.bleep!.words] } }, 's')).toBe(false);
  expect(mixer.update({ ...p, bleep: { ...p.bleep!, words: [...p.bleep!.words, { assetId: 'other', start: 1, end: 2, text: 'x' }] } }, 's')).toBe(false);
  expect(mixer.update({ ...p, bleep: { ...p.bleep!, sound: 'silence' } }, 's')).toBe(true);
  expect(mixer.update({ ...p, bleep: { ...p.bleep!, on: false } }, 's')).toBe(true);
});

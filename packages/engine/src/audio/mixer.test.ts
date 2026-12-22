import { makeAsset, makeClip, makeProject, makeSequence, makeTrack, type Asset, type Clip, type Project, type Sequence, type Track } from '@cutroom/core';
import { expect, test } from 'vitest';
import { Mixer } from './mixer';
import { RATE, stereo, type Sound, type SoundLibrary, type Stereo } from './sound';

/** A library where every asset is a tone that goes on for ever, higher for every asset. */
function library(): SoundLibrary {
  const sounds = new Map<string, Sound>();
  return {
    get(asset: Asset): Sound | null {
      if (!asset.hasAudio) return null;
      let sound = sounds.get(asset.id);
      if (!sound) {
        const hz = 200 + sounds.size * 130;
        sound = {
          load: () => null,
          read: (from: number, count: number, out: Stereo) => {
            for (let i = 0; i < count; i++) {
              out.left[i] = 0.2 * Math.sin((2 * Math.PI * hz * (from + i)) / RATE);
              out.right[i] = 0.1 * Math.cos((2 * Math.PI * hz * (from + i)) / RATE);
            }
          },
        };
        sounds.set(asset.id, sound);
      }
      return sound;
    },
  } as unknown as SoundLibrary;
}

const assets = ['a', 'b', 'c'].map((id) => makeAsset({ id, kind: 'audio', name: `${id}.wav`, duration: 60 }));
const [a, b] = assets as [Asset, Asset, Asset];
const clip = (asset: Asset, id: string, start: number, duration: number, fields: Partial<Clip> = {}): Clip => makeClip('audio', { id, start, duration, assetId: asset.id, ...fields });

function project(...sequences: Sequence[]): Project {
  return makeProject('Test', 'edit', { assets: Object.fromEntries(assets.map((x) => [x.id, x])), sequences: Object.fromEntries(sequences.map((s) => [s.id, s])), activeSequenceId: sequences[0]!.id });
}

function mix(p: Project, id: string, from: number, seconds: number, mixer = new Mixer(library())): Stereo {
  mixer.update(p, id);
  const out = stereo(Math.round(seconds * RATE));
  mixer.read(Math.round(from * RATE), out.left.length, out);
  return out;
}

const difference = (x: Stereo, y: Stereo, from = 0, to = x.left.length): number => {
  let most = 0;
  for (let i = from; i < to; i++) most = Math.max(most, Math.abs(x.left[i]! - y.left[i]!), Math.abs(x.right[i]! - y.right[i]!));
  return most;
};

const tracks = (shift: number): Track[] => [
  makeTrack('audio', { id: `one${shift}`, clips: [clip(a, 'x', shift, 30, { sourceIn: 1 }), clip(b, 'y', shift + 30, 30, { sourceIn: 2, speed: 1.5 })] }),
  makeTrack('audio', { id: `two${shift}`, volume: -6, pan: 0.3, clips: [clip(b, 'z', shift + 10, 40, { sourceIn: 0.5, reversed: true })] }),
];

test('a nested sequence sounds like its contents', () => {
  const inner = makeSequence({ id: 'inner', tracks: tracks(0) });
  const outer = makeSequence({ id: 'outer', tracks: [makeTrack('video', { clips: [makeClip('sequence', { id: 'n', start: 20, duration: 60, sequenceId: 'inner' })] })] });
  const flat = makeSequence({ id: 'flat', tracks: tracks(20) });
  const p = project(outer, inner, flat);
  const [nested, direct] = [mix(p, 'outer', 0, 3), mix(p, 'flat', 0, 3)];
  // The clip that holds the sequence fades in for 2 ms as well, and grains of a stretched clip start at another place.
  const [start, stretched] = [(20 / 30) * RATE, Math.round((49.9 / 30) * RATE)];
  expect(difference(nested, direct, start + 100, stretched)).toBeLessThan(1e-4);
  expect(difference(nested, stereo(nested.left.length), 0, start - 100)).toBe(0);
});

test('a sequence inside itself is silent instead of endless', () => {
  const loop = makeSequence({ id: 'loop', tracks: [makeTrack('video', { clips: [makeClip('sequence', { id: 'n', start: 0, duration: 60, sequenceId: 'loop' })] }), makeTrack('audio', { clips: [clip(a, 'x', 0, 60)] })] });
  const plain = makeSequence({ id: 'plain', tracks: [makeTrack('audio', { clips: [clip(a, 'x', 0, 60)] })] });
  const p = project(loop, plain);
  expect(difference(mix(p, 'loop', 0, 1), mix(p, 'plain', 0, 1))).toBe(0);
});

test('only changes that can be heard count as changes', () => {
  const seq = makeSequence({ id: 's', tracks: tracks(0) });
  const p = project(seq);
  const mixer = new Mixer(library());
  expect(mixer.update(p, 's')).toBe(true);
  expect(mixer.update({ ...p, name: 'Other' }, 's')).toBe(false);
  const with_ = (change: (c: Clip) => Clip): Project => ({ ...p, sequences: { s: { ...seq, tracks: seq.tracks.map((t, i) => (i ? t : { ...t, clips: t.clips.map((c, j) => (j ? c : change(c))) })) } } });
  expect(mixer.update(with_((c) => ({ ...c, opacity: 0.5, name: 'Renamed' })), 's')).toBe(false);
  expect(mixer.update(with_((c) => ({ ...c, audio: { ...c.audio, volume: -3 } })), 's')).toBe(true);
  expect(mixer.update(with_((c) => ({ ...c, sourceIn: 1.5 })), 's')).toBe(true);
  expect(mixer.update(p, 's')).toBe(true);
});

test('mixing from the middle gives the same sound as mixing from the start', () => {
  const seq = makeSequence({ id: 's', tracks: [makeTrack('audio', { clips: [clip(a, 'x', 0, 90, { audio: { ...clip(a, 'q', 0, 1).audio, eqLow: 6, compress: 0.6, fadeIn: 20 } })] })] });
  const p = project(seq);
  const whole = mix(p, 's', 0, 3);
  const late = mix(p, 's', 1.234, 1);
  const from = Math.round(1.234 * RATE);
  expect(difference({ left: whole.left.subarray(from), right: whole.right.subarray(from) }, late, 0, RATE)).toBeLessThan(2e-3);
});

import { NOISE_BANDS, makeAsset, makeClip, makeProject, makeSequence, makeTrack, makeTransition, SOUND_GROUPS, type Asset, type Clip, type Project, type Sequence, type Track, type Transition } from '@cutroom/core';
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

test('a blend between two places of a song that are the same wave gets neither louder nor softer', () => {
  // The first tone swings 200 times a second, so three swings later it is the same wave.
  const cut = (fields: Partial<Transition>) => mix(project(makeSequence({ id: 'cut', tracks: [makeTrack('audio', { clips: [clip(a, 'x', 0, 30, { sourceIn: 1 }), clip(a, 'y', 30, 30, { sourceIn: 2 + 3 / 200, transitionIn: makeTransition('dissolve', 6, { align: 'end', ...fields }) })] })] })), 'cut', 0.5, 1);
  const whole = mix(project(makeSequence({ id: 'whole', tracks: [makeTrack('audio', { clips: [clip(a, 'x', 0, 60, { sourceIn: 1 })] })] })), 'whole', 0.5, 1);
  expect(difference(cut({ same: 1 }), whole)).toBeLessThan(1e-4);
  expect(difference(cut({}), whole)).toBeGreaterThan(0.07);
});

test('a smooth cut does not bring back the sound of what was cut out', () => {
  const cut = (type: string | null) => mix(project(makeSequence({ id: 'cut', tracks: [makeTrack('video', { clips: [clip(a, 'x', 0, 30, { sourceIn: 1 }), clip(a, 'y', 30, 30, { sourceIn: 4, ...(type && { transitionIn: makeTransition(type, 12) }) })] })] })), 'cut', 0, 2);
  expect(difference(cut('smooth'), cut(null))).toBe(0);
  expect(difference(cut('dissolve'), cut(null))).toBeGreaterThan(0.01);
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

test.each([
  ['tone', { eqLow: 6, compress: 0.6 }], ['repair', { deEss: 0.8, deHum: 1, humHz: 50, highpass: 80 }], ['room', { deReverb: 0.7 }],
])('mixing from the middle gives the same sound as mixing from the start: %s', (_, settings) => {
  const seq = makeSequence({ id: 's', tracks: [makeTrack('audio', { clips: [clip(a, 'x', 0, 90, { audio: { ...clip(a, 'q', 0, 1).audio, ...settings, fadeIn: 20 } })] })] });
  const p = project(seq);
  const whole = mix(p, 's', 0, 3);
  const late = mix(p, 's', 1.234, 1);
  const from = Math.round(1.234 * RATE);
  expect(difference({ left: whole.left.subarray(from), right: whole.right.subarray(from) }, late, 0, RATE)).toBeLessThan(2e-3);
});

test('noise only goes once it was measured, and then the same from the middle as from the start', () => {
  const seq = makeSequence({ id: 's', tracks: [makeTrack('audio', { clips: [clip(a, 'x', 0, 90, { audio: { ...clip(a, 'q', 0, 1).audio, deNoise: 0.5 } })] })] });
  const plain = project(seq);
  const quiet = { rumble: -99, sharp: -99, room: -99, quiet: 0, loud: 0 };
  const heard = (db: number): Project => ({ ...plain, assets: { ...plain.assets, a: { ...a, voice: { noise: NOISE_BANDS.map(() => db), ...quiet } } } });
  const mixer = new Mixer(library());
  const loud = ({ left }: Stereo) => Math.max(...left.subarray(RATE / 2, RATE).map(Math.abs));
  expect(loud(mix(plain, 's', 0, 1.2, mixer))).toBeCloseTo(0.2, 3);
  // A steady tone that is as strong as the noise cannot be told from it.
  const asNoise = heard(0);
  expect(mixer.update(asNoise, 's')).toBe(true);
  expect(loud(mix(asNoise, 's', 0, 1.2, mixer))).toBeCloseTo(0.2 * 10 ** (-12 / 20), 2);
  expect(mixer.update(asNoise, 's')).toBe(false);
  expect(loud(mix(heard(-60), 's', 0, 1.2, mixer))).toBeCloseTo(0.2, 2);
  const [whole, late] = [mix(asNoise, 's', 0, 3), mix(asNoise, 's', 1.234, 1)];
  const from = Math.round(1.234 * RATE);
  expect(difference({ left: whole.left.subarray(from), right: whole.right.subarray(from) }, late, 0, RATE)).toBeLessThan(2e-3);
});

test('a clip that is even plays the passages of its recording equally loud, wherever they are heard', () => {
  // Loud from second 2 to 4, and the level goes there in a tenth of a second.
  const heard = { ...a, levels: [{ from: 0, to: 1.9, by: 0 }, { from: 2, to: 4, by: -6 }, { from: 4.1, to: 9, by: 3 }] };
  const play = (fields: Partial<Clip>, even = true, from = 0, seconds = 3) => {
    const p = project(makeSequence({ id: 's', tracks: [makeTrack('audio', { clips: [clip(a, 'x', 0, 180, { ...fields, audio: { ...clip(a, 'q', 0, 1).audio, ...fields.audio, ...(even && { even }) } })] })] }));
    return mix({ ...p, assets: { ...p.assets, a: heard } }, 's', from, seconds);
  };
  /** The peak of a tenth of a second, in decibels next to the recording. */
  const at = ({ left }: Stereo, second: number) => 20 * Math.log10(Math.max(...left.subarray(second * RATE, (second + 0.1) * RATE).map(Math.abs)) / 0.2);
  const near = (...levels: number[]) => levels.map((db) => expect.closeTo(db, 1));
  const plain = play({ sourceIn: 1 });
  expect([0.5, 1.5, 2.5].map((s) => at(plain, s))).toEqual(near(0, -6, -6));
  expect([0.5, 1.5, 2.5].map((s) => at(play({ sourceIn: 1 }, false), s))).toEqual(near(0, 0, 0));
  // Faster, backwards, and from the middle: it is the moment of the recording that counts.
  expect([0.5, 1, 2].map((s) => at(play({ speed: 2 }), s))).toEqual(near(0, -6, 3));
  expect([0.5, 1.5, 2.5].map((s) => at(play({ reversed: true, duration: 90 }), s))).toEqual(near(-6, 0, 0));
  expect([0.5, 1.5].map((s) => at(play({ sourceIn: 1 }, true, 2), s))).toEqual(near(-6, 3));
  // No step to be heard on the way.
  const steps = plain.left.map((v, i) => Math.abs(v - (plain.left[i - 1] ?? 0)));
  expect(Math.max(...steps.subarray(RATE / 2))).toBeLessThan(0.2 * ((2 * Math.PI * 200) / RATE) * 1.01);
});

test('voice, music and effects add up to the whole, and music makes way for a voice that is left out', () => {
  const heard = library();
  const spoken = (asset: Asset, role: 'voiceover' | 'music' | 'sfx') => ({ ...asset, role });
  const parts = (shift: number): Track[] => [
    makeTrack('audio', { id: `voice${shift}`, role: 'voice', clips: [clip(a, `v${shift}`, 30 + shift, 30)] }),
    makeTrack('audio', { id: `music${shift}`, role: 'music', duck: { enabled: true, amount: 14, attack: 0.1, release: 0.2 }, clips: [clip(b, `m${shift}`, shift, 90)] }),
    makeTrack('audio', { id: `fx${shift}`, role: 'sfx', clips: [clip(assets[2]!, `s${shift}`, 10 + shift, 20)] }),
  ];
  const inner = makeSequence({ id: 'inner', tracks: parts(0) });
  const outer = makeSequence({ id: 'outer', tracks: [makeTrack('video', { role: 'main', clips: [makeClip('sequence', { id: 'n', start: 0, duration: 90, sequenceId: 'inner' })] }), makeTrack('audio', { id: 'under', role: 'music', duck: { enabled: true, amount: 10, attack: 0.1, release: 0.2 }, clips: [clip(b, 'u', 0, 90, { sourceIn: 3 })] })] });
  const p = project(outer, inner);
  p.assets = { a: spoken(a, 'voiceover'), b: spoken(b, 'music'), c: spoken(assets[2]!, 'sfx') };
  for (const id of ['inner', 'outer']) {
    const whole = mix(p, id, 0, 3, new Mixer(heard));
    const [voice, music, effects] = SOUND_GROUPS.map((only) => mix(p, id, 0, 3, new Mixer(heard, [], only))) as [Stereo, Stereo, Stereo];
    const sum = { left: whole.left.map((_, i) => voice.left[i]! + music.left[i]! + effects.left[i]!), right: whole.right.map((_, i) => voice.right[i]! + music.right[i]! + effects.right[i]!) };
    expect(difference(whole, sum)).toBeLessThan(1e-6);
    const loud = (x: Stereo, from: number, to: number) => Math.max(...x.left.subarray(from * RATE, to * RATE).map(Math.abs));
    expect(loud(voice, 0, 0.9)).toBe(0);
    expect(loud(voice, 1.2, 1.8)).toBeGreaterThan(0.15);
    expect(loud(music, 1.2, 1.8)).toBeLessThan(loud(music, 0.1, 0.7) / 2.5);
    expect(loud(effects, 1.2, 1.8)).toBe(0);
  }
});

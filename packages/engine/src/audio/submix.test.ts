import { makeAsset, makeBus, makeClip, makeProject, makeSequence, makeTrack, NOISE_BANDS, SOUND_GROUPS, type Asset, type Bus, type Clip, type Project, type Sequence, type SoundGroup, type Track } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { Mixer } from './mixer';
import { RATE, stereo, type Sound, type SoundLibrary, type Stereo } from './sound';

/** Tones that swell and fade, higher for every file, so that a compressor has something to do. */
function library(): SoundLibrary {
  const sounds = new Map<string, Sound>();
  return {
    get({ id }: Asset): Sound {
      if (!sounds.has(id)) {
        const hz = 180 + sounds.size * 210;
        sounds.set(id, {
          load: () => null,
          read: (from, count, out) => {
            for (let i = 0; i < count; i++) {
              const t = (from + i) / RATE;
              const swell = 0.12 + 0.1 * Math.sin(2 * Math.PI * 1.7 * t);
              out.left[i] = swell * Math.sin(2 * Math.PI * hz * t);
              out.right[i] = 0.6 * swell * Math.cos(2 * Math.PI * hz * t);
            }
          },
        });
      }
      return sounds.get(id)!;
    },
  } as unknown as SoundLibrary;
}

const quiet = { rumble: -99, sharp: -99, room: -99, quiet: 0, loud: 0 };
const files = Object.fromEntries((['voiceover', 'music', 'sfx'] as const).map((role) => [role, makeAsset({ id: role, kind: 'audio', name: `${role}.wav`, duration: 60, role, loudness: -20, voice: { noise: NOISE_BANDS.map(() => -30), ...quiet } })])) as Record<'voiceover' | 'music' | 'sfx', Asset>;
const clip = (role: keyof typeof files, id: string, start: number, duration: number, audio: Partial<Clip['audio']> = {}): Clip => {
  const made = makeClip('audio', { id, start, duration, assetId: role });
  return { ...made, audio: { ...made.audio, ...audio } };
};
const duck = { enabled: true, amount: 12, attack: 0.1, release: 0.2 };

/** Somebody speaks from second 1 to 2, over music that makes way, and one track holds a voice and an effect one after the other. */
const talk = (fields: Partial<Sequence> = {}, bus?: string): Sequence => makeSequence({
  id: 'talk', ...fields, tracks: [
    makeTrack('audio', { id: 'mixed', ...(bus && { bus }), clips: [clip('sfx', 'x', 0, 24), clip('voiceover', 'v', 30, 30)] }),
    makeTrack('audio', { id: 'music', role: 'music', duck, volume: -3, ...(bus && { bus }), clips: [clip('music', 'm', 0, 90)] }),
  ],
});

const project = (...sequences: Sequence[]): Project => makeProject('Test', 'edit', { assets: files, sequences: Object.fromEntries(sequences.map((s) => [s.id, s])), activeSequenceId: sequences[0]!.id });

function mix(p: Project, { id = p.activeSequenceId, from = 0, seconds = 3, only, mixer = new Mixer(library(), [], only) }: { id?: string; from?: number; seconds?: number; only?: SoundGroup; mixer?: Mixer } = {}): Stereo {
  mixer.update(p, id);
  const out = stereo(Math.round(seconds * RATE));
  mixer.read(Math.round(from * RATE), out.left.length, out);
  return out;
}

const difference = (x: Stereo, y: Stereo, from = 0): number => {
  let most = 0;
  for (let i = 0; i < y.left.length; i++) most = Math.max(most, Math.abs(x.left[i + from]! - y.left[i]!), Math.abs(x.right[i + from]! - y.right[i]!));
  return most;
};
const loudness = ({ left }: Stereo, from: number, to: number): number => 10 * Math.log10(left.subarray(from * RATE, to * RATE).reduce((sum, x) => sum + x * x, 0) / ((to - from) * RATE));
const buses = (id: string, fields: Partial<Bus>): Pick<Sequence, 'buses'> => ({ buses: [makeBus({ id, name: id, ...fields })] });

describe('sound groups', () => {
  it('that do nothing change not one sample, and show how loud they are', () => {
    const plain = mix(project(talk()));
    expect(difference(plain, mix(project(talk({ buses: [makeBus({ id: 'own', name: 'Own' }), makeBus({ id: 'voice', name: 'Voice' })] }, 'own'))))).toBe(0);
    const mixer = new Mixer(library());
    mixer.update(project(talk()), 'talk');
    const { peaks } = mixer.quantum(Math.round((1.3 * RATE) / 512));
    expect(peaks.get('voice')).toBe(peaks.get('mixed'));
    expect(peaks.get('music')).toBeGreaterThan(0);
  });

  it('set the level and the balance of everything in them', () => {
    const track = (volume: number, pan: number, bus?: string) => makeTrack('audio', { id: `t${volume}`, role: 'music', volume, pan, ...(bus && { bus }), clips: [clip('music', 'm', 0, 90), clip('sfx', 's', 90, 9)] });
    const whole = mix(project(makeSequence({ id: 's', masterVolume: -2, tracks: [track(-9, 0.5)] })));
    const mixer = new Mixer(library());
    expect(difference(whole, mix(project(makeSequence({ id: 's', masterVolume: -2, tracks: [track(-3, 0)], ...buses('music', { volume: -6, pan: 0.5 }) })), { mixer }))).toBeLessThan(1e-6);
    const { left, right, peaks } = mixer.quantum(50);
    expect(peaks.get('music')).toBeCloseTo(Math.max(...left.map(Math.abs), ...right.map(Math.abs)), 5);
    expect(peaks.get('t-3')! / peaks.get('music')!, 'the track is shown before its group').toBeGreaterThan(1.5);
    const silent = (fields: Partial<Bus>) => loudness(mix(project(makeSequence({ id: 's', tracks: [track(0, 0)], ...buses('music', fields) }))), 0, 1);
    expect([silent({ volume: -60 }), silent({ muted: true })]).toEqual([-Infinity, -Infinity]);
  });

  it.each([['tone', { eqLow: 6, eqHigh: -4, highpass: 70 }], ['evened out', { compress: 0.7, deEss: 0.6 }], ['without hum', { deHum: 1, humHz: 60 }]])('sound the same from the middle as from the start: %s', (_, fields) => {
    const p = project(talk(buses('all', fields), 'all'));
    const whole = mix(p);
    expect(difference(whole, mix(project(talk())))).toBeGreaterThan(0.01);
    expect(difference(whole, mix(p, { from: 1.234, seconds: 1 }), Math.round(1.234 * RATE))).toBeLessThan(2e-3);
  });

  it('treat the sum: two sounds in one group are not the same as each on its own', () => {
    const settings = { compress: 0.8 };
    const together = mix(project(talk(buses('all', settings), 'all')));
    const alone = mix(project(talk({ buses: [makeBus({ id: 'voice', name: 'Voice', ...settings }), makeBus({ id: 'music', name: 'Music', ...settings })] })));
    expect(difference(together, alone)).toBeGreaterThan(0.01);
  });

  it('keep music as far under a voice as it was told to be, however much they even out', () => {
    const under = (fields: Partial<Bus>) => {
      const music = mix(project(talk(buses('music', fields))), { only: 'music' });
      const plain = mix(project({ ...talk(buses('music', fields)), tracks: talk().tracks.map((t) => ({ ...t, duck: { ...duck, enabled: false } })) }), { only: 'music' });
      return loudness(plain, 1.2, 1.8) - loudness(music, 1.2, 1.8);
    };
    expect(under({})).toBeCloseTo(12, 1);
    expect(under({ compress: 0.8, eqLow: 5 })).toBeCloseTo(12, 1);
  });

  it('still add up to the whole when only voices, music or effects are mixed, on their own and nested', () => {
    const settings = { compress: 0.8, deEss: 0.7, eqMid: 4, volume: -2, pan: -0.3 };
    const inner = talk(buses('all', settings), 'all');
    const outer = makeSequence({ id: 'outer', ...buses('voice', settings), tracks: [makeTrack('video', { id: 'main', role: 'main', clips: [makeClip('sequence', { id: 'n', start: 10, duration: 80, sequenceId: 'talk' })] }), makeTrack('audio', { id: 'over', role: 'voice', clips: [clip('voiceover', 'w', 20, 50)] })] });
    const p = project(outer, inner);
    for (const id of ['talk', 'outer']) {
      const whole = mix(p, { id });
      const parts = SOUND_GROUPS.map((only) => mix(p, { id, only }));
      const sum = { left: whole.left.map((_, i) => parts.reduce((x, part) => x + part.left[i]!, 0)), right: whole.right.map((_, i) => parts.reduce((x, part) => x + part.right[i]!, 0)) };
      expect(difference(whole, sum)).toBeLessThan(1e-5);
    }
  });

  it('take noise and echo out of each recording in them', () => {
    const own = (audio: Partial<Clip['audio']>, fields: Partial<Bus> = {}) => project(makeSequence({ id: 's', tracks: [makeTrack('audio', { role: 'voice', clips: [clip('voiceover', 'v', 0, 90, audio)] })], ...buses('voice', fields) }));
    const byClip = mix(own({ deNoise: 0.6, deReverb: 0.4 }));
    expect(difference(byClip, mix(own({})))).toBeGreaterThan(0.01);
    expect(difference(byClip, mix(own({ deNoise: 0.2 }, { deNoise: 0.4, deReverb: 0.4 })))).toBeLessThan(1e-6);
  });

  it('ring on after their last sound, and then are silent', () => {
    const short = project(makeSequence({ id: 's', tracks: [makeTrack('audio', { role: 'sfx', clips: [clip('sfx', 'x', 0, 30)] })], ...buses('effects', { deHum: 1, humHz: 60 }) }));
    const out = mix(short, { seconds: 4 });
    expect(loudness(out, 1.01, 1.1)).toBeGreaterThan(-90);
    expect(loudness(out, 3, 4)).toBe(-Infinity);
  });

  it('count as changed only when that can be heard', () => {
    const mixer = new Mixer(library());
    const set = (fields: Partial<Bus>) => mixer.update(project({ ...talk(buses('music', fields)), tracks }), 'talk');
    const { tracks }: { tracks: Track[] } = talk();
    expect(set({ eqLow: 2 })).toBe(true);
    expect(set({ eqLow: 2, name: 'Songs' })).toBe(false);
    expect(set({ eqLow: 2, volume: -1 })).toBe(true);
    expect(set({ eqLow: 2, volume: -1, muted: true })).toBe(true);
  });
});

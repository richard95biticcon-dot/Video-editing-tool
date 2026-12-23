import { describe, expect, it } from 'vitest';
import { describeClip } from '../describe';
import { undo } from '../history';
import { makeAsset, makeClip, makeSequence, makeTrack } from '../defaults';
import { changedSince, NOISE_BANDS, noiseLevel, noisePower, otherwiseSet, studioFindings, studioSettings, VOICE_LEVEL, voicesAmong } from '../studioVoice';
import type { Asset, Clip, VoiceSound } from '../types';
import { Editor } from './testing';

/** White noise of this many dB of full scale in both ears. */
const hiss = (db: number): number[] => NOISE_BANDS.map(() => db);
const CLEAN: VoiceSound = { noise: hiss(-95), rumble: -99, sharp: -11, room: -99, quiet: -5, loud: -1 };
/** Recorded with a phone in a kitchen, 11 dB too quiet. */
const PHONE: VoiceSound = { noise: hiss(-62), rumble: -25, hum: { hz: 50.02, level: -50 }, sharp: 0, room: -17, quiet: -13, loud: 1 };

describe('what a recording needs', () => {
  const of = (more: Partial<VoiceSound>, loudness = -20) => studioSettings({ ...CLEAN, ...more }, loudness);

  it('a clean one only gets the level of a voice', () => {
    expect(of({})).toEqual({ highpass: 0, deHum: 0, humHz: 50, deNoise: 0, deReverb: 0, deEss: 0, compress: 0, volume: 4 });
    expect(of({ noise: [] })).toEqual(of({}));
  });

  it('everything at once', () => {
    expect(studioSettings(PHONE, -27)).toEqual({ highpass: 80, deHum: 0.6, humHz: 50.02, deNoise: 0.7, deReverb: 0.5, deEss: 0.45, compress: 0.7, volume: 11 });
  });

  it('a fault gets as much as it is large, and no more than a voice stands', () => {
    const rising = (key: 'deNoise' | 'deEss' | 'deReverb' | 'compress', list: Partial<VoiceSound>[]) => {
      const set = list.map((more) => of(more)[key]);
      expect(set).toEqual([...set].sort((a, b) => a - b));
      expect(set[0]).toBe(0);
      expect(set.at(-1)).toBe(0.7);
      expect(new Set(set).size).toBeGreaterThan(3);
    };
    rising('deNoise', [-80, -75, -70, -65, -40].map((db) => ({ noise: hiss(db) })));
    rising('deEss', [-8, -4, -1, 2, 8].map((sharp) => ({ sharp })));
    rising('deReverb', [-30, -20, -18, -16, -8].map((room) => ({ room })));
    rising('compress', [4, 7, 9, 11, 18].map((apart) => ({ quiet: -apart, loud: 0 })));
    expect([-45, -30, -10].map((rumble) => of({ rumble }).highpass)).toEqual([0, 80, 100]);
    expect([-70, -60, -30].map((level) => of({ hum: { hz: 60, level } }).deHum)).toEqual([0, 0.35, 1]);
  });

  it('the level is brought to that of a voice, as far as a clip can be turned up', () => {
    for (const loudness of [-24, -16, -9]) expect(of({}, loudness).volume + loudness).toBeCloseTo(VOICE_LEVEL, 5);
    expect(of({}, -35).volume).toBe(12);
  });

  it('noise is weighed as an ear does, and a hum is not counted twice', () => {
    // Between 2 and 3 dB less than its level, because of the lowest and the highest pitches, and both ears hear it.
    expect(noiseLevel({ ...CLEAN, noise: hiss(-60) }, -20)).toBeCloseTo(-40, 0);
    const deep = NOISE_BANDS.map((bin) => (bin < 5 ? -30 : -95));
    expect(noiseLevel({ ...CLEAN, noise: deep }, -20)).toBeGreaterThan(-50);
    expect(noiseLevel({ ...CLEAN, noise: deep, hum: { hz: 50, level: -40 } }, -20)).toBeLessThan(-70);
  });

  it('what was heard is said in words', () => {
    expect(studioFindings(PHONE, -27)).toEqual({
      deNoise: '35 dB under the voice', deHum: 'a tone at 50 Hz', highpass: 'steps, wind or traffic', deReverb: 'words ring on', deEss: 'as loud as the voice', compress: 'words 14 dB apart', volume: 'was -27.0 LUFS',
    });
    expect(studioFindings(CLEAN, -20)).toMatchObject({ deNoise: 'none', deHum: 'none', highpass: 'none', deReverb: 'none', deEss: '11 dB under the voice' });
  });

  it('every pitch belongs to one band', () => {
    expect(NOISE_BANDS.every((from, i) => from > (NOISE_BANDS[i - 1] ?? -1))).toBe(true);
    const power = noisePower(NOISE_BANDS.map((_, i) => i));
    expect(power).toHaveLength(513);
    expect(NOISE_BANDS.map((from) => Math.round(10 * Math.log10(power[from]! / 1024)))).toEqual(NOISE_BANDS.map((_, i) => i));
  });
});

describe('the switch', () => {
  function recorded(voice: VoiceSound | undefined = PHONE): { e: Editor; id: string } {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 20 });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, loudness: -27, ...(voice && { voice }) } } };
    return { e, id: clipId };
  }
  const tone = ({ audio: { studio: _studio, ...audio } }: Clip) => audio;

  it('sets what was measured, says what, and is one step of undo', () => {
    const { e, id } = recorded();
    const before = e.clip(id).audio;
    const { set } = e.run<{ set: Record<string, Record<string, string>> }>('studio_voice', { clipIds: [id] });
    expect(e.clip(id).audio).toMatchObject({ highpass: 80, deHum: 0.6, humHz: 50.02, deNoise: 0.7, deReverb: 0.5, deEss: 0.45, compress: 0.7, volume: 11, studio: { assetId: 'ast_wide' } });
    expect(e.lastNotes).toEqual(['Set for this voice: noise, hum, rumble, room, S sounds, evenness and volume.']);
    expect(set['wide.mp4']).toMatchObject({ Noise: '70%, because: 35 dB under the voice', Rumble: '80 Hz, because: steps, wind or traffic', Volume: '+11 dB, because: was -27.0 LUFS' });
    expect(undo(e.project, e.history)!.project.sequences[e.seq.id]!.tracks.flatMap((t) => t.clips).find((c) => c.id === id)!.audio).toEqual(before);
  });

  it('puts back what was there before', () => {
    const { e, id } = recorded();
    e.run('set_audio', { clipIds: [id], volume: -3, compress: 0.2, eqMid: 2, highpass: 100, humHz: 60 });
    const before = tone(e.clip(id));
    e.run('studio_voice', { clipIds: [id] });
    e.run('studio_voice', { clipIds: [id] });
    e.run('studio_voice', { clipIds: [id], on: false });
    expect(tone(e.clip(id))).toEqual({ ...before, deNoise: 0 });
    expect(e.clip(id).audio.studio).toBeUndefined();
    e.run('studio_voice', { clipIds: [id], on: false });
    expect(e.lastNotes).toEqual(['Studio voice was not on.']);
  });

  it('what was changed by hand since stays', () => {
    const { e, id } = recorded();
    e.run('studio_voice', { clipIds: [id] });
    expect(changedSince(e.clip(id))).toEqual([]);
    e.run('set_audio', { clipIds: [id], deEss: 0.2, volume: 5, eqLow: -2, pan: 0.5 });
    expect(changedSince(e.clip(id))).toEqual(['deEss', 'volume']);
    e.run('studio_voice', { clipIds: [id], on: false });
    expect(e.clip(id).audio).toMatchObject({ deEss: 0.2, volume: 5, eqLow: -2, pan: 0.5, compress: 0, deNoise: 0, deHum: 0, highpass: 0 });
    expect(e.lastNotes).toEqual(['Studio voice is off. You changed S sounds and volume since, so they stay as they are.']);
  });

  it('a volume that moves keeps its shape, there and back', () => {
    const { e, id } = recorded();
    e.run('set_keyframes', { clipId: id, path: 'audio.volume', keys: [{ t: 0, v: -60 }, { t: 1, v: -2 }, { t: 5, v: -12 }] });
    const levels = () => e.clip(id).keyframes['audio.volume']!.map((k) => k.v);
    e.run('studio_voice', { clipIds: [id] });
    expect(levels()).toEqual([-60, 11, 1]);
    e.run('studio_voice', { clipIds: [id], on: false });
    expect(levels()).toEqual([-60, -2, -12]);
  });

  it('leaves music alone when it is among the clips', () => {
    const { e, id } = recorded();
    const music = e.run('add_clip', { assetId: 'ast_music', at: 0, role: 'music' }).clipId;
    expect(e.run<{ changed: string[] }>('studio_voice', { clipIds: [music, id] }).changed).toEqual([id]);
    expect(e.lastNotes[1]).toBe('1 of the clips is no recording of a voice and stayed as before.');
    expect(e.clip(music).audio.studio).toBeUndefined();
    expect(() => e.run('studio_voice', { clipIds: [music] })).toThrow('is not a recording of a voice');
  });

  it('says so when nobody has listened yet, and when there is no voice', () => {
    const { e, id } = recorded(undefined);
    e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, voice: undefined } } };
    expect(() => e.run('studio_voice', { clipIds: [id] })).toThrow('Nobody has listened to the voice in "wide.mp4" yet.');
    const { clipId } = e.run('add_clip', { assetId: 'ast_still', at: 30 });
    expect(() => e.run('studio_voice', { clipIds: [clipId] })).toThrow('is not a recording of a voice');
  });

  it('tells whoever reads the clip that it is on, and noise alone waits for somebody to listen', () => {
    const { e, id } = recorded();
    e.run('studio_voice', { clipIds: [id] });
    expect(describeClip(e.clip(id), 30).audio).toMatchObject({ studio: true, deNoise: 0.7 });
    const { clipId } = e.run('add_clip', { assetId: 'ast_tall', at: 30 });
    e.run('set_audio', { clipIds: [clipId], deNoise: 0.5 });
    expect(e.lastNotes[0]).toMatch(/^Nobody has listened to "tall.mp4" yet/);
    e.run('set_audio', { clipIds: [id], deNoise: 0.5 });
    expect(e.lastNotes).toEqual([]);
  });

  it('every clip by its own recording', () => {
    const { e, id } = recorded();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_voice: { ...e.project.assets.ast_voice!, loudness: -18, voice: CLEAN } } };
    const { clipId } = e.run('add_clip', { assetId: 'ast_voice', at: 2 });
    e.run('studio_voice', { clipIds: [id, clipId] });
    expect(e.clip(clipId).audio).toMatchObject({ deNoise: 0, deEss: 0, compress: 0, volume: 2 });
    expect(e.clip(id).audio.volume).toBe(11);
  });
});

describe('which clips it is for', () => {
  const file = (id: string, fields: Partial<Asset> & { name: string }): Asset => makeAsset({ id, kind: 'audio', duration: 60, hasAudio: true, ...fields });
  const assets = Object.fromEntries([
    file('talk', { kind: 'video', name: 'interview.mp4' }), file('memo', { name: 'memo 3.m4a' }), file('song', { name: 'song.mp3', role: 'music' }), file('hit', { name: 'whoosh.wav' }),
    file('mute', { kind: 'video', name: 'mute.mp4', hasAudio: false }), file('drone', { kind: 'video', name: 'drone.mp4', role: 'broll' }),
  ].map((a) => [a.id, a]));
  const on = { ...makeClip('audio', { id: '', start: 0, duration: 1 }).audio, studio: { assetId: 'talk', set: {}, before: {} } } as Clip['audio'];
  const clip = (kind: Clip['kind'], id: string, assetId: string | undefined, start: number, fields: Partial<Clip> = {}) => makeClip(kind, { id, assetId, start, duration: 30, ...fields });
  const seq = makeSequence({ tracks: [
    makeTrack('video', { role: 'main', clips: [clip('video', 'one', 'talk', 0), clip('video', 'two', 'talk', 30), clip('video', 'three', 'talk', 60, { audio: on }), clip('video', 'still', 'mute', 90)] }),
    makeTrack('video', { role: 'broll', clips: [clip('video', 'above', 'drone', 0)] }),
    makeTrack('video', { role: 'overlay', clips: [clip('text', 'title', undefined, 0)] }),
    makeTrack('audio', { role: 'voice', clips: [clip('audio', 'memo', 'memo', 0), clip('audio', 'quiet', 'talk', 60, { audio: { ...on, muted: true } })] }),
    makeTrack('audio', { role: 'voice', locked: true, clips: [clip('audio', 'fixed', 'talk', 0)] }),
    makeTrack('audio', { role: 'music', clips: [clip('audio', 'song', 'song', 0), clip('audio', 'unnamed', 'memo', 30)] }),
    makeTrack('audio', { role: 'sfx', clips: [clip('audio', 'hit', 'hit', 0)] }),
  ] });
  const voices = (...ids: string[]) => voicesAmong(assets, seq, ids);

  it('whatever may be somebody speaking, and not music, effects and what is silent', () => {
    expect(voices(...seq.tracks.flatMap((t) => t.clips.map((c) => c.id))).map((v) => v.clip.id)).toEqual(['one', 'two', 'three', 'above', 'memo', 'quiet', 'fixed']);
    expect(voices('title', 'song', 'hit', 'still', 'gone')).toEqual([]);
  });

  it('the other pieces of a recording that would sound different', () => {
    expect(otherwiseSet(seq, voices('three'), true)).toEqual(['one', 'two']);
    expect(otherwiseSet(seq, voices('one'), false)).toEqual(['three']);
    expect(otherwiseSet(seq, voices('one', 'two', 'three'), true)).toEqual([]);
  });
});

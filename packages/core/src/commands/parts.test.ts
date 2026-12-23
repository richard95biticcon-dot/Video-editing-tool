import { beforeEach, describe, expect, it } from 'vitest';
import { soundsOf, takesOf } from '../alternates';
import { makeAsset } from '../defaults';
import { redo, undo } from '../history';
import { isBleeped } from '../bleep';
import { clipEnd } from '../timeline';
import { wordsOfPart } from '../transcripts';
import type { Asset, AssetRole, Clip, Transcript } from '../types';
import { Editor } from './testing';

const words = 'We open the shop at nine and damn it is cold today so come in and have a look'.split(' ').map((text, i) => ({ text, start: i / 2 + 0.05, end: i / 2 + 0.45 }));
const spoken: Transcript = { assetId: 'talk', language: 'en', provider: 'x', words };
const talk = makeAsset({ id: 'talk', kind: 'video', name: 'Talk.mov', duration: 20, width: 1920, height: 1080, fps: 30, status: 'ready', hasAudio: true, hasTranscript: true });
/** A part of the recording, made from these seconds of it. */
const part = (id: string, role: AssetRole, from: number, to: number, fields: Partial<Asset> = {}): Asset => makeAsset({
  id, kind: 'audio', name: `Talk ${id}`, role, duration: to - from, status: 'ready', hasAudio: true, ...fields, ai: { provider: 'fal', model: 'x', capability: 'split-sound', params: { from, to }, sourceAssetIds: ['talk'] },
});

let e: Editor;
let clipId: string;
beforeEach(() => {
  e = new Editor({ transcripts: { talk: spoken, voice: { ...spoken, assetId: 'voice', words: wordsOfPart(words, 2, 6) } } });
  add(talk, part('voice', 'voiceover', 2, 8, { hasTranscript: true }), part('music', 'music', 2, 8), part('effects', 'sfx', 2, 8));
  ({ clipId } = e.run('add_clip', { assetId: 'talk', at: 1, from: 2, to: 8 }));
});
const add = (...files: Asset[]) => { e.project = { ...e.project, assets: { ...e.project.assets, ...Object.fromEntries(files.map((f) => [f.id, f])) } }; };
const lay = (clip = clipId, assetIds = ['voice', 'music', 'effects']) => e.run<{ clipIds: string[]; parts: { assetId: string; track: string }[] }>('lay_parts', { clipId: clip, assetIds });
const all = (): Clip[] => e.seq.tracks.flatMap((t) => t.clips);
const playing = (assetId: string): Clip[] => all().filter((c) => c.assetId === assetId);
const places = () => all().map((c) => [c.assetId, c.start, clipEnd(c), Math.round(c.sourceIn * 100) / 100]);

describe('the parts of a recording', () => {
  it('take the place of its sound, each on a track of its own and in step with the picture', () => {
    const { clipIds, parts } = lay();
    expect(parts.map((p) => [p.assetId, p.track])).toEqual([['voice', 'Voice'], ['music', 'Music 2'], ['effects', 'SFX']]);
    expect(places()).toEqual([['talk', 30, 210, 2], ['voice', 30, 210, 0], ['music', 30, 210, 0], ['effects', 30, 210, 0]]);
    expect(e.clip(clipId).audio.muted).toBe(true);
    expect(clipIds.every((id) => !e.clip(id).audio.muted && e.clip(id).linkId === e.clip(clipId).linkId)).toBe(true);
    // The music of the recording is as loud as it was, and does not go down for every word.
    expect(e.seq.tracks.filter((t) => t.role === 'music').map((t) => [t.clips.length, t.duck.enabled])).toEqual([[0, true], [1, false]]);
    expect(soundsOf(e.seq, e.project.assets, e.clip(clipId)).map(({ clip }) => clip.assetId)).toEqual(['voice', 'music', 'effects']);
  });

  it('are one step to take back', () => {
    const before = places();
    lay();
    const after = places();
    const back = undo(e.project, e.history)!;
    e.project = back.project;
    expect(places()).toEqual(before);
    e.project = redo(back.project, back.history)!.project;
    expect(places()).toEqual(after);
  });

  it('go along when the picture is moved, trimmed, cut and deleted', () => {
    lay();
    e.run('move_clips', { clipIds: [clipId], by: 1 });
    e.run('trim_clip', { clipId, startBy: 1 });
    expect(places()).toEqual([['talk', 90, 240, 3], ['voice', 90, 240, 1], ['music', 90, 240, 1], ['effects', 90, 240, 1]]);
    e.run('split_clip', { at: 5, clipIds: [clipId] });
    expect(places().filter(([, start]) => start === 150)).toEqual([['talk', 150, 240, 5], ['voice', 150, 240, 3], ['music', 150, 240, 3], ['effects', 150, 240, 3]]);
    e.run('delete_clips', { clipIds: [clipId] });
    expect(places()).toHaveLength(4);
  });

  it('are found at the same moment when all of the file was taken apart', () => {
    add(part('voice', 'voiceover', 0, 20), part('music', 'music', 0, 20));
    lay(clipId, ['voice', 'music']);
    expect(places()).toEqual([['talk', 30, 210, 2], ['voice', 30, 210, 2], ['music', 30, 210, 2]]);
  });

  it('begin earlier or later in their files when the service gave them back that much late or early', () => {
    const shifted = (late: number, id: string): Asset => ({ ...part(id, 'sfx', 2, 8), duration: 6 + late, ai: { ...part(id, 'sfx', 2, 8).ai!, late } });
    add(shifted(0.12, 'late'), shifted(-0.05, 'soon'));
    lay(clipId, ['late', 'soon']);
    // Two frames are missing at the beginning of the one that lost some. The rest of it is where it belongs.
    expect(places().slice(1)).toEqual([['late', 30, 210, 0.12], ['soon', 32, 210, 0.02]]);
  });

  it('stay in step when the clip has become longer in the meantime, and are missing where they have nothing', () => {
    e.run('trim_clip', { clipId, startBy: -1, endBy: 1 });
    lay();
    expect(places()).toEqual([['talk', 0, 240, 1], ['voice', 30, 210, 0], ['music', 30, 210, 0], ['effects', 30, 210, 0]]);
  });

  it('keep the original with the voice, which finds back to the same moment', () => {
    const [sound] = lay().clipIds;
    expect(takesOf(e.clip(sound!), e.project.assets).map((t) => t.assetId)).toEqual(['talk', 'voice']);
    expect(e.clip(e.track('sfx').clips[0]!.id).takes).toBeUndefined();
    e.run('trim_clip', { clipId, startBy: 1 });
    e.run('next_take', { clipIds: [sound!] });
    expect(e.clip(sound!)).toMatchObject({ assetId: 'talk', sourceIn: 3 });
  });

  it('are as loud as the sound was, without the repairs that were meant for the voice', () => {
    e.run('set_audio', { clipIds: [clipId], volume: -6, pan: 0.5, fadeOut: 0.5, deEss: 0.4, compress: 0.5 });
    e.run('set_keyframes', { clipId, path: 'audio.volume', keys: [{ t: 0, v: -6 }, { t: 1, v: -12 }] });
    const [voice, music] = lay().clipIds.map((id) => e.clip(id));
    expect(music!.audio).toMatchObject({ volume: -6, pan: 0.5, fadeOut: 15, compress: 0 });
    expect(music!.audio.deEss ?? 0).toBe(0);
    expect(voice!.audio).toMatchObject({ volume: -6, pan: 0.5, fadeOut: 15, deEss: 0.4, compress: 0.5 });
    expect(music!.keyframes['audio.volume']).toEqual(voice!.keyframes['audio.volume']);
    expect(music!.keyframes['audio.volume']).toHaveLength(2);
  });

  it('leave the original silent when nobody speaks in it', () => {
    lay(clipId, ['music', 'effects']);
    expect(playing('talk')).toHaveLength(1);
    expect(e.clip(clipId).audio.muted).toBe(true);
    expect(e.track('voice').clips).toEqual([]);
    expect(places().slice(1)).toEqual([['music', 30, 210, 0], ['effects', 30, 210, 0]]);
  });

  it('go into a sound clip too, and use the track again that the first ones got', () => {
    const { clipId: sound } = e.run('add_clip', { assetId: 'talk', at: 10, from: 2, to: 8, part: 'sound', role: 'voice' });
    lay();
    lay(sound);
    expect(e.clip(sound)).toMatchObject({ assetId: 'voice', start: 300, sourceIn: 0 });
    expect(e.seq.tracks.filter((t) => t.role === 'music').map((t) => t.clips.length)).toEqual([0, 2]);
    expect(new Set([sound, ...e.track('sfx').clips.slice(1).map((c) => c.id)].map((id) => e.clip(id).linkId)).size).toBe(1);
    expect(e.clip(sound).linkId).not.toBe(e.clip(clipId).linkId);
  });

  it('leave the music of a song where the song is, and put the singing beside it', () => {
    const { clipId: song } = e.run('add_clip', { assetId: 'talk', at: 10, from: 2, to: 8, part: 'sound', role: 'music' });
    e.run('lay_parts', { clipId: song, assetIds: ['voice', 'music'] });
    expect(e.clip(song)).toMatchObject({ assetId: 'music', start: 300, takes: [{ assetId: 'talk' }, { assetId: 'music' }] });
    // Both go down for whoever speaks over the song.
    expect(e.seq.tracks.filter((t) => t.role === 'music').map((t) => [t.clips.map((c) => c.assetId), t.duck.enabled])).toEqual([[['music'], true], [['voice'], true]]);
    expect(e.track('voice').clips).toEqual([]);
  });

  it('take the place of those from an earlier try, and of a voice that was cleaned before', () => {
    const [sound] = lay().clipIds;
    add(part('voice2', 'voiceover', 2, 8), part('music2', 'music', 2, 8));
    lay(clipId, ['voice2', 'music2']);
    expect(places()).toEqual([['talk', 30, 210, 2], ['voice2', 30, 210, 0], ['music2', 30, 210, 0]]);
    expect(e.clip(sound!).takes!.map((t) => t.assetId)).toEqual(['talk', 'voice', 'voice2']);
  });

  it('let every voice be heard when there is more than one', () => {
    add(part('guest', 'voiceover', 2, 8));
    const { parts } = lay(clipId, ['voice', 'guest', 'music']);
    expect(parts.map((p) => [p.assetId, p.track])).toEqual([['voice', 'Voice'], ['guest', 'Voice 2'], ['music', 'Music 2']]);
  });

  it('bring along what was decided about the words', () => {
    e.run('bleep_words', { also: ['damn'] });
    e.run('fix_words', { words: [{ assetId: 'talk', index: 4, text: 'ate' }] });
    e.run('add_captions', {});
    lay();
    expect(isBleeped(e.project.bleep!.words, 'voice', { start: 1.55, end: 1.95 })).toBe(true);
    expect(e.project.fixes).toMatchObject({ 'voice:0': 'ate' });
    const refs = e.track('captions').clips.flatMap((c) => c.caption!.words.map((w) => w.ref));
    expect(refs.length).toBeGreaterThan(5);
    expect(refs.every((ref) => ref?.startsWith('voice:'))).toBe(true);
    // Listened to again, the words of the voice are counted in another way.
    e.options.transcripts!.voice!.words = e.options.transcripts!.voice!.words.slice(1);
    const [sound] = playing('voice');
    e.run('next_take', { clipIds: [sound!.id] });
    e.run('fix_words', { words: [{ assetId: 'talk', index: 6, text: 'end' }] });
    e.run('next_take', { clipIds: [sound!.id] });
    expect(e.project.fixes['voice:2']).toBeUndefined();
  });

  it('say what is wrong', () => {
    add(part('early', 'voiceover', 0, 2), makeAsset({ id: 'mute', kind: 'video', name: 'Mute.mov', duration: 5, status: 'ready' }));
    expect(() => lay(clipId, ['early'])).toThrow('has nothing of the seconds that');
    expect(() => lay(clipId, ['ast_still'])).toThrow('is not a sound');
    const { clipId: mute } = e.run('add_clip', { assetId: 'mute', at: 20 });
    expect(() => lay(mute)).toThrow('has no sound that could be taken apart');
    lay();
    expect(() => e.run('detach_audio', { clipId })).toThrow('is on "Voice" already');
  });
});

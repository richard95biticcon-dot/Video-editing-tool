import { beforeEach, describe, expect, it } from 'vitest';
import { alternatesOf, clipsShowing, goesOnAt, takesOf } from '../alternates';
import { makeAsset } from '../defaults';
import { describeSequence } from '../describe';
import { redo, undo } from '../history';
import { mediaIn, pieceOf } from '../shelf';
import { sourceTimeAt } from '../timeline';
import type { Asset, GenerationInfo, TranscriptWord } from '../types';
import { Editor } from './testing';

const PHONE = 'One frame of a vertical video filmed on a phone in a real home. Natural light, true colours, small imperfections, nothing staged.';
let at = 0;
const file = (id: string, fields: Partial<Asset> = {}): Asset => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 8, width: 1080, height: 1920, status: 'ready', createdAt: (at += 1000), ...fields } as Parameters<typeof makeAsset>[0]);
const made = (id: string, prompt: string, fields: Partial<Asset> = {}, ai: Partial<GenerationInfo> = {}): Asset => file(id, { ...fields, ai: { provider: 'x', model: 'x/one', capability: 'text-to-video', ...(prompt ? { prompt } : {}), ...ai } });
const library = (...files: Asset[]): Record<string, Asset> => Object.fromEntries(files.map((f) => [f.id, f]));
const others = (files: Record<string, Asset>, id: string): string[] => alternatesOf(files, files[id]!).map((a) => a.id);

describe('which files are takes of one shot', () => {
  it('goes by what was wished for, and not by what every wish of a project ends with', () => {
    const files = library(
      made('one', `Woman opens the box on the kitchen table. ${PHONE}`), made('two', `Woman opens the box on a small kitchen table. ${PHONE}`),
      made('other', `Man pours coffee in an office. ${PHONE}`), made('still', `Woman opens the box on the kitchen table. ${PHONE}`, { kind: 'image', duration: 0 }, { capability: 'text-to-image' }),
    );
    expect(others(files, 'one')).toEqual(['two']);
    expect(others(files, 'other')).toEqual([]);
  });

  it('knows several that were made at once, and new words for the same shot', () => {
    const files = library(made('a', 'Rain on a window', { name: 'Kitchen, 1' }), made('b', 'Sun through the blinds', { name: 'Kitchen, 2' }), made('c', '雨の窓。暗い部屋。'), made('d', '雨の窓辺。明るい部屋。'));
    expect(others(files, 'a')).toEqual(['b']);
    expect(others(files, 'c')).toEqual(['d']);
  });

  it('keeps shots apart that begin with different pictures', () => {
    const move = { capability: 'image-to-video' };
    const files = library(
      made('one', 'The camera moves in slowly.', { name: 'Cup, moving' }, { ...move, sourceAssetIds: ['cup'] }), made('two', 'It turns once on the spot.', { name: 'Cup, moving' }, { ...move, sourceAssetIds: ['cup'] }),
      made('other', 'The camera moves in slowly.', { name: 'Box, moving' }, { ...move, sourceAssetIds: ['box'] }),
    );
    expect(others(files, 'one')).toEqual(['two']);
  });

  it('counts a sharper one and a cut out one to the shot they come from, also when that is gone', () => {
    const files = library(
      made('one', 'A red car'), made('two', 'A red car'), made('sharp', '', {}, { capability: 'upscale-video', sourceAssetIds: ['one'] }), made('cut', '', {}, { capability: 'remove-video-background', sourceAssetIds: ['sharp'] }),
    );
    // Another take first, then versions of the same one.
    expect(others(files, 'cut')).toEqual(['two', 'sharp', 'one']);
    const { one: _one, ...left } = files;
    expect(others(left, 'cut')).toEqual(['sharp']);
  });

  it('puts what it was before a change last', () => {
    const change = { capability: 'edit-image', sourceAssetIds: ['photo'] };
    const still = { kind: 'image', duration: 0 } as const;
    const files = library(file('photo', still), made('sun', 'In the sun', { ...still, name: 'Cup, changed' }, change), made('snow', 'In the snow', { ...still, name: 'Cup, changed' }, change));
    expect(others(files, 'sun')).toEqual(['snow', 'photo']);
    expect(others(files, 'photo')).toEqual(['snow', 'sun']);
  });

  it('knows what was filmed for the same line, and leaves out sounds and what cannot be shown', () => {
    const line = { filmedFor: 'beat_1' };
    const files = library(file('a', line), file('b', line), file('c', { filmedFor: 'beat_2' }), file('d', { ...line, status: 'processing' }), file('e', { ...line, kind: 'audio' }), file('f'));
    expect(others(files, 'a')).toEqual(['b']);
    expect(others(files, 'e')).toEqual([]);
    expect(others(files, 'f')).toEqual([]);
  });
});

describe('keeping one', () => {
  let e: Editor;
  const add = (...files: Asset[]) => { e.project = { ...e.project, assets: { ...e.project.assets, ...library(...files) } }; };
  const place = (assetId: string, more: object = {}): string => e.run('add_clip', { assetId, at: 0, from: 1, to: 4, ...more }).clipId;
  beforeEach(() => {
    e = new Editor();
    add(file('ast_a', { name: 'a.mp4', hasAudio: true, favorite: true }), file('ast_b', { name: 'b.mp4', hasAudio: true }), file('ast_long', { name: 'long.mp4', duration: 20, hasAudio: true }), file('ast_mute', { name: 'mute.mp4' }));
  });

  it('makes it the only favourite of them, in one step', () => {
    e.run('keep_take', { assetId: 'ast_b', others: ['ast_a', 'ast_mute'] });
    const favorites = () => Object.values(e.project.assets).filter((a) => a.favorite).map((a) => a.id);
    expect(favorites()).toEqual(['ast_b']);
    expect(e.project.assets.ast_mute!.favorite).toBeUndefined();
    e.project = undo(e.project, e.history)!.project;
    expect(favorites()).toEqual(['ast_a']);
  });

  it('puts one that is as long into the clip at the same moment, and changes nothing else', () => {
    const id = place('ast_a');
    e.run('set_clip', { clipIds: [id], scale: 1.4 });
    const before = e.clip(id);
    e.run('keep_take', { assetId: 'ast_b', clipIds: [id] });
    expect(e.clip(id)).toEqual({ ...before, assetId: 'ast_b', name: 'b.mp4', takes: [{ assetId: 'ast_a', at: 1 }, { assetId: 'ast_b', at: 1 }] });
    expect(e.project.assets.ast_a!.favorite).toBe(true);
    expect(clipsShowing(e.seq, new Set(['ast_a', 'ast_b'])).map((c) => c.id)).toEqual([id]);
  });

  it('takes one of another length from its beginning', () => {
    const id = place('ast_a');
    e.run('keep_take', { assetId: 'ast_long', clipIds: [id] });
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_long', sourceIn: 0, duration: 90 });
  });

  it('finds the words again when both say the same', () => {
    const say = (text: string, from: number): TranscriptWord[] => text.split(' ').map((word, i) => ({ text: word, start: from + i * 0.4, end: from + i * 0.4 + 0.35 }));
    const transcripts = Object.fromEntries([['ast_a', say('So are you tired of cold coffee every day', 0.8)], ['ast_long', [...say('Okay one more time please', 1), ...say('Are you tired of cold coffee every day', 9)]]].map(([id, words]) => [id, { assetId: id, language: 'en', provider: 'x', words }] as const));
    e = new Editor({ transcripts });
    add(file('ast_a', { name: 'a.mp4', hasAudio: true }), file('ast_long', { name: 'long.mp4', duration: 20, hasAudio: true }));
    // "are" is said 0.2 seconds after the clip begins.
    const id = place('ast_a', { from: 1, to: 4 });
    e.run('add_captions', {});
    e.run('keep_take', { assetId: 'ast_long', clipIds: [id] });
    expect(e.clip(id).sourceIn).toBeCloseTo(8.8, 2);
    expect(e.lastNotes).toEqual(['The captions there still follow what is said in "a.mp4". Make them again if "long.mp4" says it differently.']);
  });

  it('brings its own sound, which stays with the picture', () => {
    const id = place('ast_a');
    const soundId = e.run('detach_audio', { clipId: id }).clipId;
    e.run('move_clips', { clipIds: [id], by: 2, mode: 'overwrite' });
    // The sound begins half a second before the picture does.
    e.run('link_clips', { clipIds: [id, soundId], action: 'unlink' });
    e.run('trim_clip', { clipId: soundId, startBy: -0.5 });
    e.run('link_clips', { clipIds: [id, soundId], action: 'link' });
    const lead = () => e.clip(soundId).sourceIn - e.clip(id).sourceIn - (e.clip(soundId).start - e.clip(id).start) / 30;
    expect(e.clip(soundId).start).toBe(45);
    expect(lead()).toBeCloseTo(0, 3);
    e.run('keep_take', { assetId: 'ast_b', clipIds: [id] });
    expect(e.clip(soundId)).toMatchObject({ assetId: 'ast_b', kind: 'audio', start: 45, sourceIn: 0.5 });
    // From the beginning of the file there is nothing before it that could be heard.
    e.run('keep_take', { assetId: 'ast_long', clipIds: [id] });
    expect(e.clip(id).sourceIn).toBe(0);
    expect(e.clip(soundId)).toMatchObject({ assetId: 'ast_long', start: 60, sourceIn: 0 });
    expect(lead()).toBeCloseTo(0, 3);
  });

  it('says so when the sound of the one before has to stay', () => {
    const id = place('ast_a');
    const soundId = e.run('detach_audio', { clipId: id }).clipId;
    e.run('keep_take', { assetId: 'ast_mute', clipIds: [id] });
    expect(e.clip(soundId).assetId).toBe('ast_a');
    expect(e.lastNotes).toEqual(['"mute.mp4" has no sound, so the sound of "a.mp4" stays.']);
  });

  it('changes nothing when a part of it is locked, and takes no sound for a take', () => {
    const id = place('ast_a');
    const soundId = e.run('detach_audio', { clipId: id }).clipId;
    const track = e.seq.tracks.find((t) => t.clips.some((c) => c.id === soundId))!;
    e.run('set_track', { trackId: track.id, locked: true });
    expect(() => e.run('keep_take', { assetId: 'ast_b', clipIds: [id] })).toThrow(/is locked/);
    expect(e.clip(id).assetId).toBe('ast_a');
    expect(() => e.run('keep_take', { assetId: 'ast_music' })).toThrow('"music.mp3" is neither a picture nor a video.');
  });
});

describe('versions that were made from a part of a file', () => {
  /** Made of a stretch of another file. One without a stretch has all of it. */
  const version = (id: string, of: string, [from, to]: number[] = [], ai: Partial<GenerationInfo> = {}, fields: Partial<Asset> = {}): Asset =>
    file(id, { duration: from === undefined ? 8 : to! - from, hasAudio: true, ...fields, ai: { provider: 'x', model: 'x/one', capability: 'repair-video', params: from === undefined ? {} : { from, to }, sourceAssetIds: [of], ...ai } });
  let e: Editor;
  let clipId: string;
  const add = (...files: Asset[]) => { e.project = { ...e.project, assets: { ...e.project.assets, ...library(...files) } }; };
  const show = (assetId: string, from: number, to: number) => { ({ clipId } = e.run('add_clip', { assetId, at: 0, from, to })); };
  /** Where the clip goes on in another version, first as it is worked out and then as it is put in. */
  const goesOn = (assetId: string): number => {
    const at = goesOnAt(e.clip(clipId), e.project.assets[assetId]!, e.project.assets, e.seq.fps);
    e.run('keep_take', { assetId, clipIds: [clipId] });
    expect(e.clip(clipId)).toMatchObject({ assetId, sourceIn: expect.closeTo(at) });
    return at;
  };
  beforeEach(() => {
    e = new Editor();
    add(file('whole', { hasAudio: true }), version('part', 'whole', [2, 7]), version('other', 'whole', [1, 6]), version('late', 'whole', [4, 8]), version('all', 'whole'));
  });

  it('go on at the same moment, from the whole to a part, back, and from one part to another', () => {
    show('whole', 3, 6);
    expect(goesOn('part')).toBeCloseTo(1);
    expect(goesOn('whole')).toBeCloseTo(3);
    show('part', 1, 4);
    expect(goesOn('all')).toBeCloseTo(3);
    // Just as long as each other, but not the same seconds.
    show('part', 1, 4);
    expect(goesOn('other')).toBeCloseTo(2);
  });

  it('do so in a clip that runs faster or backwards', () => {
    const seen = (): number[] => [0, 20, 44].map((frame) => sourceTimeAt(e.clip(clipId), frame, e.seq.fps));
    for (const how of [{ speed: 2 }, { reversed: true }, { speed: 2, reversed: true }]) {
      show('whole', 3, 6);
      e.run('set_speed', { clipId, ...how });
      const before = seen();
      expect(goesOn('part')).toBeCloseTo(1);
      seen().forEach((second, i) => expect(second + 2).toBeCloseTo(before[i]!));
      expect(goesOn('other')).toBeCloseTo(2);
      expect(goesOn('whole')).toBeCloseTo(3);
      expect(seen()).toEqual(before.map((second) => expect.closeTo(second)));
    }
  });

  it('count every step back, also when the file they come from is gone', () => {
    add(version('cut', 'part', [1.5, 4.5], { capability: 'remove-video-background' }));
    show('whole', 4, 5);
    expect(goesOn('cut')).toBeCloseTo(0.5);
    const { whole: _whole, ...left } = e.project.assets;
    e.project = { ...e.project, assets: left };
    show('cut', 0.5, 1.5);
    expect(goesOn('other')).toBeCloseTo(3);
    expect(others(e.project.assets, 'cut')).toEqual(['all', 'late', 'other', 'part']);
  });

  it('know which ones begin elsewhere than their settings say', () => {
    // New lips begin with the part of the footage that was asked for, whatever the voice begins with.
    add(version('lips', 'whole', [2, 7], { capability: 'lipsync', sourceAssetIds: ['whole', 'ast_voice'] }));
    // The browser cuts out a part and leaves the rest of the file as it is, only empty.
    add(version('matte', 'whole', [2, 7], { provider: 'local', capability: 'remove-video-background' }, { duration: 8 }));
    show('whole', 3, 6);
    expect(goesOn('lips')).toBeCloseTo(1);
    expect(goesOn('matte')).toBeCloseTo(3);
  });

  it('line up a voice that was cleaned with the picture it came from', () => {
    add(version('clean', 'whole', [2, 7], { capability: 'clean-voice' }, { kind: 'audio' }));
    show('whole', 3, 6);
    ({ clipId } = e.run('detach_audio', { clipId }));
    expect(goesOn('clean')).toBeCloseTo(1);
    expect(goesOn('whole')).toBeCloseTo(3);
  });

  it('begin with their first picture when they do not reach back that far, and at the right one as soon as they do', () => {
    show('whole', 3, 6);
    e.run('set_takes', { clipId, assetIds: ['whole', 'late'] });
    expect(goesOnAt(e.clip(clipId), e.project.assets.late!, e.project.assets, e.seq.fps)).toBe(0);
    e.run('trim_clip', { clipId, startBy: 1.5 });
    expect(goesOn('late')).toBeCloseTo(0.5);
    expect(goesOn('whole')).toBeCloseTo(4.5);
  });
});

describe('takes that stay with a clip', () => {
  let e: Editor;
  const add = (...files: Asset[]) => { e.project = { ...e.project, assets: { ...e.project.assets, ...library(...files) } }; };
  const place = (assetId: string, more: object = {}): string => e.run('add_clip', { assetId, at: 0, from: 1, to: 4, ...more }).clipId;
  const next = (clipIds: string[], back = false) => e.run<{ switched: { clipId: string; assetId: string; take: number; of: number }[] }>('next_take', { clipIds, back }).switched;
  const kept = (id: string) => takesOf(e.clip(id), e.project.assets).map((t) => t.assetId);
  const back = () => { ({ project: e.project, history: e.history } = undo(e.project, e.history)!); };
  beforeEach(() => {
    e = new Editor();
    add(file('ast_a', { name: 'a.mp4', hasAudio: true }), file('ast_b', { name: 'b.mp4', hasAudio: true }), file('ast_c', { name: 'c.mp4', hasAudio: true }), file('ast_short', { name: 'short.mp4', duration: 2 }), file('ast_pic', { kind: 'image', name: 'pic.png', duration: 0 }));
  });

  it('goes round, forwards and backwards, and says which one it is', () => {
    const id = place('ast_a');
    e.run('set_takes', { clipId: id, assetIds: ['ast_a', 'ast_b', 'ast_c'] });
    expect(next([id])).toEqual([{ clipId: id, assetId: 'ast_b', name: 'b.mp4', take: 2, of: 3 }]);
    expect(next([id])[0]).toMatchObject({ assetId: 'ast_c', take: 3 });
    expect(next([id])[0]).toMatchObject({ assetId: 'ast_a', take: 1 });
    expect(next([id], true)[0]).toMatchObject({ assetId: 'ast_c', take: 3 });
    expect(describeSequence(e.project, e.seq)).toContain('take 3 of 3, the others ast_a ast_b');
  });

  it('shows the same moment in each, also when the clip was trimmed or cut in two since', () => {
    const id = place('ast_a');
    add(file('ast_part', { name: 'part.mp4', duration: 3.5 }));
    // Made from what the clip shows, so its first second is the one the clip begins with.
    e.run('set_takes', { clipId: id, assetIds: ['ast_a', 'ast_part'] });
    e.run('trim_clip', { clipId: id, startBy: 0.5 });
    next([id]);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_part', sourceIn: 0.5, start: 15, duration: 75 });
    const [, right] = e.run<{ clipIds: string[] }>('split_clip', { at: 2, clipIds: [id] }) && e.track('main').clips;
    expect(right!.sourceIn).toBeCloseTo(2);
    next([right!.id]);
    expect(e.clip(right!.id)).toMatchObject({ assetId: 'ast_a' });
    expect(e.clip(right!.id).sourceIn).toBeCloseTo(3);
    expect(e.clip(id).assetId).toBe('ast_part');
  });

  it('comes back to the same moment from a take that is too short for it, and from a still', () => {
    const id = place('ast_a', { from: 4, to: 6 });
    // Lined up by hand: the short one has nothing after its second second.
    e.run('set_takes', { clipId: id, assetIds: ['ast_a', 'ast_short', 'ast_pic', 'ast_b'] });
    e.run('trim_clip', { clipId: id, startBy: 0.5 });
    next([id]);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_short', sourceIn: 0.5, duration: 45 });
    e.run('trim_clip', { clipId: id, startBy: 0.5 });
    next([id]);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_pic', kind: 'image', sourceIn: 0 });
    next([id]);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_b', kind: 'video', sourceIn: 5 });
    next([id]);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_a', sourceIn: 5 });
  });

  it('gives a place its length back that a short take could not fill', () => {
    const id = place('ast_a');
    const after = e.run('add_clip', { assetId: 'ast_wide', at: 3, to: 2 }).clipId;
    e.run('set_takes', { clipId: id, assetIds: ['ast_a', 'ast_short', 'ast_b'] });
    next([id]);
    expect(e.lastNotes).toEqual(['"short.mp4" is only 2.00s, so the clip got shorter.']);
    expect(e.clip(id).duration).toBe(60);
    next([id]);
    expect(e.lastNotes).toEqual([]);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_b', duration: 90 });
    expect(e.clip(after).start).toBe(90);
    // One that was cut to another length by hand in the meantime keeps that.
    next([id], true);
    e.run('trim_clip', { clipId: id, endBy: -0.5 });
    next([id]);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_b', duration: 45 });
  });

  it('leaves no hole where a take is a picture short, and holds the last one instead', () => {
    const id = place('ast_a');
    const change = { capability: 'edit-video', sourceAssetIds: ['ast_a'], params: { from: 1, to: 4 } };
    add(made('ast_hair', '', { duration: 2.967 }, change), made('ast_part', '', { duration: 2.8 }, change));
    e.run('keep_take', { assetId: 'ast_hair', clipIds: [id] });
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_hair', sourceIn: 0, duration: 90 });
    expect(e.lastNotes).toEqual([]);
    e.run('keep_take', { assetId: 'ast_part', clipIds: [id] });
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_part', sourceIn: 0, duration: 84 });
  });

  it('moves what follows on a track without gaps, there and back', () => {
    const id = place('ast_a');
    const after = e.run('add_clip', { assetId: 'ast_wide', at: 3, to: 2 }).clipId;
    e.run('keep_closed_up', { on: true });
    e.run('set_takes', { clipId: id, assetIds: ['ast_a', 'ast_short'] });
    next([id]);
    expect([e.clip(id).duration, e.clip(after).start]).toEqual([60, 60]);
    next([id]);
    expect([e.clip(id).duration, e.clip(after).start]).toEqual([90, 90]);
  });

  it('lets a line that is heard whole be heard whole in every take', () => {
    add(file('ast_say', { kind: 'audio', name: 'say.mp3', duration: 2, role: 'voiceover' }), file('ast_slower', { kind: 'audio', name: 'slower.mp3', duration: 2.5, role: 'voiceover' }));
    const id = e.run('add_clip', { assetId: 'ast_say', at: 0 }).clipId;
    e.run('set_takes', { clipId: id, assetIds: ['ast_say', 'ast_slower'] });
    next([id]);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_slower', duration: 75, sourceIn: 0 });
    next([id]);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_say', duration: 60 });
    next([id]);
    expect(e.clip(id).duration).toBe(75);
  });

  it('takes the sound that was taken off the picture along once', () => {
    const id = place('ast_a');
    const soundId = e.run('detach_audio', { clipId: id }).clipId;
    e.run('set_takes', { clipId: id, assetIds: ['ast_a', 'ast_b', 'ast_c'] });
    expect(next([soundId, id])).toHaveLength(1);
    expect([e.clip(id).assetId, e.clip(soundId).assetId]).toEqual(['ast_b', 'ast_b']);
    // Only the sound: a cleaner one of the same length.
    add(file('ast_clean', { kind: 'audio', name: 'clean.mp3' }));
    e.run('keep_take', { assetId: 'ast_clean', clipIds: [soundId] });
    expect(e.clip(soundId)).toMatchObject({ assetId: 'ast_clean', sourceIn: 1, duration: 90 });
    expect(e.clip(id).assetId).toBe('ast_b');
  });

  it('finds the other takes in the library when a clip has none yet, in the order in which they were made', () => {
    add(made('ast_2', 'A cup on a table', { name: 'Cup, 2' }), made('ast_1', 'A cup on a table', { name: 'Cup, 1', createdAt: 5 }), made('ast_3', 'A cup on a table', { name: 'Cup, 3' }));
    const id = place('ast_2');
    expect(next([id])[0]).toMatchObject({ assetId: 'ast_3', take: 3, of: 3 });
    expect(kept(id)).toEqual(['ast_1', 'ast_2', 'ast_3']);
    const alone = place('ast_wide', { at: 5 });
    expect(() => next([alone])).toThrow('"wide.mp4" has no other take.');
    // Of several, those that have one are switched.
    expect(next([alone, id])).toHaveLength(1);
  });

  it('keeps exactly those that were chosen, and always the one that is shown', () => {
    const id = place('ast_a');
    e.run('set_takes', { clipId: id, assetIds: ['ast_b', 'ast_a', 'ast_c'] });
    expect(kept(id)).toEqual(['ast_b', 'ast_a', 'ast_c']);
    e.run('set_takes', { clipId: id, assetIds: ['ast_c'] });
    expect(kept(id)).toEqual(['ast_a', 'ast_c']);
    e.run('set_takes', { clipId: id, assetIds: [] });
    expect(kept(id)).toEqual([]);
    expect(e.clip(id)).not.toHaveProperty('takes');
    back();
    expect(kept(id)).toEqual(['ast_a', 'ast_c']);
    expect(() => e.run('set_takes', { clipId: id, assetIds: ['ast_music'] })).toThrow('"music.mp3" cannot be a take of "a.mp4".');
  });

  it('leaves out what is not in the library any more, or not ready', () => {
    const id = place('ast_a');
    add(file('ast_making', { status: 'processing', duration: 0 }));
    e.run('set_takes', { clipId: id, assetIds: ['ast_a', 'ast_b', 'ast_making'] });
    expect(kept(id)).toEqual(['ast_a', 'ast_b']);
    e.run('remove_assets', { assetIds: ['ast_b'] });
    expect(kept(id)).toEqual([]);
  });

  it('does not lose a new version when the switch to it is taken back', () => {
    const id = place('ast_a');
    e.run('trim_clip', { clipId: id, endBy: -0.5 });
    e.run('join_takes', { clipId: id, assetIds: ['ast_b'] });
    e.run('keep_take', { assetId: 'ast_b', clipIds: [id] });
    back();
    expect([e.clip(id).assetId, kept(id)]).toEqual(['ast_a', ['ast_a', 'ast_b']]);
    // Undo goes on with the edit before, not with the fact that there is another version.
    back();
    expect([e.clip(id).duration, kept(id)]).toEqual([90, ['ast_a', 'ast_b']]);
    for (let i = 0; i < 2; i++) ({ project: e.project, history: e.history } = redo(e.project, e.history)!);
    expect([e.clip(id).assetId, e.clip(id).duration, kept(id)]).toEqual(['ast_b', 75, ['ast_a', 'ast_b']]);
  });

  it('lets other media take the place of the one it replaces, and lines up only the one that is slipped', () => {
    const id = place('ast_a');
    e.run('set_takes', { clipId: id, assetIds: ['ast_a', 'ast_b', 'ast_c'] });
    e.run('replace_media', { clipIds: [id], assetId: 'ast_wide', from: 20 });
    expect(kept(id)).toEqual(['ast_wide', 'ast_b', 'ast_c']);
    next([id]);
    expect(e.clip(id).sourceIn).toBe(1);
    e.run('slip_clip', { clipId: id, by: 0.5 });
    next([id]);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_c', sourceIn: 1 });
    next([id], true);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_b', sourceIn: 1.5 });
    next([id], true);
    expect(e.clip(id)).toMatchObject({ assetId: 'ast_wide', sourceIn: 20 });
  });

  it('saves only the one that is chosen for other projects', () => {
    const id = place('ast_a');
    e.run('set_takes', { clipId: id, assetIds: ['ast_a', 'ast_b'] });
    expect(mediaIn(pieceOf(e.project, e.seq, [id]), e.project.assets)).toEqual(['ast_a']);
  });

  describe('several versions that were ordered for one place', () => {
    const order = (id: string, status: Asset['status']) => made(id, 'A cup', { name: `${id}.mp4`, status, duration: status === 'ready' ? 5 : 0 }, { jobId: `job_${id}` });
    const wait = (): string => {
      const { clipId } = e.run('add_placeholder', { kind: 'video', at: 0, duration: 3, jobId: 'job_one', name: 'A cup' });
      e.run('join_takes', { clipId, assetIds: ['one', 'two', 'three'] });
      return clipId;
    };

    it('stay with the clip that shows the first', () => {
      add(order('one', 'processing'), order('two', 'processing'), order('three', 'processing'));
      const id = wait();
      expect(kept(id)).toEqual([]);
      add(order('one', 'ready'), order('two', 'ready'));
      e.run('resolve_job', { jobId: 'job_one', assetId: 'one' });
      expect([e.clip(id).assetId, kept(id)]).toEqual(['one', ['one', 'two']]);
      e.run('trim_clip', { clipId: id, startBy: 1 });
      next([id]);
      expect(e.clip(id)).toMatchObject({ assetId: 'two', sourceIn: 1 });
    });

    it('fill the place when the first one fails', () => {
      add(order('one', 'processing'), order('two', 'ready'), order('three', 'processing'));
      const id = wait();
      expect(e.run('resolve_job', { jobId: 'job_one', assetId: null })).toEqual({ filled: 1 });
      expect(e.clip(id)).toMatchObject({ assetId: 'two', name: 'two.mp4' });
      expect(e.clip(id)).not.toHaveProperty('pendingJobId');
    });

    it('are waited for when none is ready yet, until the last one has failed', () => {
      add(order('one', 'processing'), order('two', 'processing'), order('three', 'error'));
      const id = wait();
      expect(e.run('resolve_job', { jobId: 'job_one', assetId: null })).toEqual({ filled: 0 });
      expect(e.clip(id).pendingJobId).toBe('job_two');
      add(order('one', 'error'));
      e.run('resolve_job', { jobId: 'job_two', assetId: null });
      expect(e.clip(id).name).toBe('Failed: two.mp4');
      expect(e.clip(id)).not.toHaveProperty('pendingJobId');
    });
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { alternatesOf, clipsShowing } from '../alternates';
import { makeAsset } from '../defaults';
import { undo } from '../history';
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
    expect(e.clip(id)).toEqual({ ...before, assetId: 'ast_b', name: 'b.mp4' });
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

import { beforeEach, describe, expect, it } from 'vitest';
import { busLoudness } from '../balance';
import { busesOf, busOf, gainOf } from '../buses';
import { compare } from '../compare';
import { describeSequence } from '../describe';
import { undo } from '../history';
import { heardTracks } from '../timeline';
import type { Asset, Bus, Track } from '../types';
import { CommandError } from './index';
import { Editor } from './testing';

let e: Editor;
const refusal = (what: () => unknown): string => {
  try {
    what();
  } catch (error) {
    if (error instanceof CommandError) return `${error.message} ${error.hint}`;
    throw error;
  }
  return '';
};
const plays = (track: Track) => busOf(e.seq, track, e.project.assets).id;
const bus = (id: string): Bus => busesOf(e.seq).find((b) => b.id === id)!;
const heard = () => heardTracks(e.seq, e.project.assets).filter((t) => t.clips.length).map((t) => t.role);
const about = (id: string, fields: Partial<Asset>) => (e.project = { ...e.project, assets: { ...e.project.assets, [id]: { ...e.project.assets[id]!, ...fields } } });
const place = (assetId: string, role: string, at = 0) => e.run('add_clip', { assetId, role, at, to: 5 }).clipId;

/** A person talking, a voice over it, music and a sound. */
beforeEach(() => {
  e = new Editor();
  about('ast_wide', { role: 'talking-head' });
  place('ast_wide', 'main');
  place('ast_voice', 'voice');
  place('ast_music', 'music');
  place('ast_tall', 'broll', 5);
});

describe('which group a track plays into', () => {
  it('follows from what it is for, or from what most of the time on it is', () => {
    expect(['main', 'voice', 'music', 'broll'].map((role) => plays(e.track(role)))).toEqual(['voice', 'voice', 'music', 'effects']);
    about('ast_wide', { role: 'music' });
    expect(plays(e.track('main')), 'a film with a music video on its main track').toBe('music');
    expect(plays({ ...e.track('main'), clips: [] }), 'somebody will speak there').toBe('voice');
  });

  it('is what was chosen, until that group is gone', () => {
    const music = e.track('music').id;
    const { groupId } = e.run<{ groupId: string }>('add_sound_group', { name: 'Both guests', trackIds: [e.track('voice').id] });
    e.run('set_track', { trackId: music, group: 'effects' });
    expect([plays(e.track('voice')), plays(e.track('music'))]).toEqual([groupId, 'effects']);
    e.run('set_track', { trackId: music, group: null });
    expect(plays(e.track('music'))).toBe('music');
    expect(e.track('music')).not.toHaveProperty('bus');
    e.run('remove_sound_group', { groupId });
    expect(plays(e.track('voice'))).toBe('voice');
    expect(e.seq, 'as it was before').not.toHaveProperty('buses');
    expect(refusal(() => e.run('set_track', { trackId: music, group: groupId }))).toContain('Groups: voice, music, effects.');
  });
});

describe('setting a group', () => {
  it('stores only what was set, so that a project that is put back has nothing left of it', () => {
    const before = e.project.sequences;
    e.run('set_sound_group', { groupId: 'voice', volume: -3, compress: 0.3 });
    expect(e.seq.buses).toEqual([{ ...bus('voice'), id: 'voice', name: 'Voice', volume: -3, compress: 0.3 }]);
    e.run('set_sound_group', { groupId: 'voice', volume: 0, compress: 0 });
    expect(e.seq).not.toHaveProperty('buses');
    e.run('set_sound_group', { groupId: 'music', muted: true });
    const back = undo(e.project, e.history)!;
    expect(back.project.sequences).toEqual(before);
  });

  it('adds to the level of its tracks, and silences them with it', () => {
    e.run('set_track', { trackId: e.track('music').id, volume: -6 });
    e.run('set_sound_group', { groupId: 'music', volume: -4 });
    expect(gainOf(e.seq, e.track('music'), e.project.assets)).toBe(-10);
    e.run('set_sound_group', { groupId: 'music', volume: -60 });
    expect(gainOf(e.seq, e.track('music'), e.project.assets)).toBe(-Infinity);
    e.run('set_sound_group', { groupId: 'music', volume: 0, muted: true });
    expect(heard()).toEqual(['main', 'broll', 'voice']);
    e.run('set_sound_group', { groupId: 'music', muted: false });
    e.run('set_sound_group', { groupId: 'voice', solo: true });
    expect(heard()).toEqual(['main', 'voice']);
    e.run('set_track', { trackId: e.track('music').id, solo: true });
    expect(heard(), 'what is soloed is heard, wherever it plays').toEqual(['main', 'voice', 'music']);
  });

  it('keeps the names of the three that are always there, and names of its own apart', () => {
    expect(refusal(() => e.run('set_sound_group', { groupId: 'voice', name: 'Speech' }))).toContain('keeps its name');
    expect(refusal(() => e.run('remove_sound_group', { groupId: 'effects' }))).toContain('always there');
    const [a, b] = ['Guests', 'Guests'].map((name) => e.run<{ groupId: string; name: string }>('add_sound_group', { name }));
    expect([a!.name, b!.name]).toEqual(['Guests', 'Guests 2']);
    e.run('set_sound_group', { groupId: b!.groupId, name: 'Voice' });
    expect(bus(b!.groupId).name).toBe('Voice 2');
    for (let i = 0; i < 10; i++) e.run('add_sound_group', { name: `Room ${i}` });
    expect(refusal(() => e.run('add_sound_group', { name: 'One more' }))).toContain('12 sound groups already');
  });

  it('says which recordings nobody has listened to when noise is to go', () => {
    e.run('set_sound_group', { groupId: 'voice', deNoise: 0.5 });
    expect(e.lastNotes.join()).toContain('Nobody has listened to "wide.mp4", "voice.mp3" yet');
  });
});

describe('the AI and groups', () => {
  it('reads who plays where once something is set, and not before', () => {
    expect(describeSequence(e.project, e.seq)).not.toContain('sound groups');
    const { groupId } = e.run<{ groupId: string }>('add_sound_group', { name: 'Guest', trackIds: [e.track('voice').id] });
    e.run('set_sound_group', { groupId: 'music', volume: -3, solo: true });
    const line = describeSequence(e.project, e.seq).split('\n').find((l) => l.startsWith('sound groups'));
    expect(line).toBe(`sound groups: voice (${e.track('main').id}); music (volume -3, solo, ${e.track('music').id}); effects (${e.track('broll').id} + ${e.track('sfx').id}); ${groupId} "Guest" (${e.track('voice').id})`);
  });

  it('leaves a group alone that holds a protected track', () => {
    e.run('set_track', { trackId: e.track('voice').id, aiLocked: true });
    expect(refusal(() => e.run('set_sound_group', { groupId: 'voice', volume: -3 }, { actor: 'ai' }))).toContain('protected from AI edits');
    e.run('set_sound_group', { groupId: 'music', volume: -3 }, { actor: 'ai' });
    e.run('set_sound_group', { groupId: 'voice', volume: -3 });
    expect([bus('voice').volume, bus('music').volume]).toEqual([-3, -3]);
  });
});

describe('groups and other edits', () => {
  it('are a difference that can be taken back', () => {
    const then = e.seq;
    e.run('set_sound_group', { groupId: 'music', volume: -6 });
    e.run('set_track', { trackId: e.track('broll').id, group: 'voice' });
    const { differences } = compare(then, e.seq, e.project);
    expect(differences.map((d) => `${d.what} ${d.how}`).sort()).toEqual(['The whole video the sound groups are set differently', `Track "${e.track('broll').name}" plays into another sound group`]);
    e.run('take_back', { from: then, ids: differences.map((d) => d.id) });
    expect(compare(then, e.seq, e.project).differences).toEqual([]);
    expect(e.seq).not.toHaveProperty('buses');
    expect(e.track('broll')).not.toHaveProperty('bus');
  });

  it('go along when a copy is made, and with the body into another ad', () => {
    e.run('set_sound_group', { groupId: 'music', volume: -6 });
    e.run('set_track', { trackId: e.track('broll').id, group: 'music' });
    e.run('duplicate_sequence', {});
    expect([bus('music').volume, plays(e.track('broll'))]).toEqual([-6, 'music']);
  });

  it('hand on their level when a timeline is taken apart, and say what cannot be handed on', () => {
    e.run('set_track', { trackId: e.track('music').id, volume: -2 });
    e.run('set_sound_group', { groupId: 'music', volume: -6, eqLow: 3 });
    e.run('set_sound_group', { groupId: 'effects', muted: true });
    const inner = e.seq.id;
    e.run('create_sequence', { name: 'Outer', aspect: '9:16' });
    const { clipId } = e.run('add_sequence', { sequenceId: inner });
    e.run('unnest_clip', { clipId });
    const music = e.track('music');
    expect(music.volume + music.clips[0]!.audio.volume).toBe(-8);
    expect(e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.audio.muted).map((c) => c.assetId)).toEqual(['ast_tall']);
    expect(e.lastNotes.join()).toContain('The sound groups of');
  });

  it('are counted when everything is balanced, and measured by what plays into them', () => {
    for (const id of ['ast_wide', 'ast_voice', 'ast_music']) about(id, { loudness: -20 });
    expect(busLoudness(e.project, e.seq, 'music')).toBeCloseTo(-20);
    e.run('set_track', { trackId: e.track('voice').id, volume: -60 });
    e.run('set_track', { trackId: e.track('main').id, volume: 4 });
    expect(busLoudness(e.project, e.seq, 'voice')).toBeCloseTo(-16);
    expect(busLoudness(e.project, e.seq, 'effects')).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { undo } from '../history';
import { outOfStep } from '../inStep';
import { clipEnd } from '../timeline';
import type { Clip } from '../types';
import { Editor } from './testing';
import { clipsOf, cut, film, moment } from './testingTalk';

const insert = (e: Editor, clipId: string, more: object): unknown => e.run('move_clips', { clipIds: [clipId], mode: 'insert', ...more });

/** Every microphone that is heard under a shot has recorded that very moment, to a frame. */
function inStep(e: Editor): boolean {
  const sounds = e.seq.tracks.flatMap((t) => (t.kind === 'audio' ? t.clips : []));
  return e.track('main').clips.every((shot) => sounds.filter((s) => s.linkId === shot.linkId).every((s) => {
    const at = Math.max(shot.start, s.start);
    return at < Math.min(shot.start + shot.duration, s.start + s.duration) && Math.abs(moment(e, shot, at) - moment(e, s, at)) < 1.01 / 30;
  }));
}

describe('a shot that goes between others', () => {
  it.each([-4, -3, -1, 1, 5, 9])('takes a microphone along that was only switched on in the middle of it, by %d s', (by) => {
    const e = film();
    cut(e);
    const [ben, shots] = [clipsOf(e, 'ben'), e.track('main').clips.length];
    // It began two seconds into its shot.
    const shot = e.track('main').clips.find((c) => c.linkId === ben[0]!.linkId)!;
    expect([inStep(e), ben[0]!.start - shot.start]).toEqual([true, 60]);
    insert(e, shot.id, { by });
    expect([inStep(e), e.track('main').clips.length >= shots, clipsOf(e, 'ben').length >= ben.length]).toEqual([true, true, true]);
  });

  it('goes to a cut, although its voice is heard a little earlier', () => {
    const e = film();
    cut(e);
    const { id } = e.track('main').clips[2]!;
    e.run('roll_edit', { clipId: id, by: 0.2, alone: true });
    const third = e.clip(id);
    const sound = clipsOf(e, 'anna').find((c) => c.linkId === third.linkId)!;
    expect(sound.start).toBeLessThan(third.start);
    insert(e, id, { to: 0 });
    expect(e.track('main').clips.slice(0, 2).map((c) => [c.id === id, c.start])).toEqual([[true, 0], [false, 120]]);
    expect(inStep(e)).toBe(true);
  });

  it('stays where it is when it is only moved within its own place', () => {
    const e = new Editor();
    const ids = [10, 20, 30].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId);
    const was = e.layout('main');
    insert(e, ids[1]!, { by: 1 });
    expect([e.layout('main'), e.track('main').clips.map((c) => c.id)]).toEqual([was, ids]);
    insert(e, ids[1]!, { by: 5 });
    expect(e.layout('main')).toEqual([[0, 120], [120, 150], [150, 270], [270, 360]]);
  });

  it('goes to a cut that is right beside the place', () => {
    const e = film();
    cut(e);
    const shots = e.track('main').clips.map((c) => c.id);
    insert(e, shots[4]!, { to: 122 / 30 });
    expect(e.track('main').clips.map((c) => [shots.indexOf(c.id), c.start])).toEqual([[0, 0], [4, 120], [1, 240], [2, 360], [3, 480], [5, 600]]);
    expect(inStep(e)).toBe(true);
  });

  it('parts the shot it goes into with all that is seen and heard of it', () => {
    const e = film();
    cut(e);
    const shots = e.track('main').clips.map((c) => c.id);
    // Over the first shot lie somebody's hands with their sound, and a title.
    const { clipId: hands } = e.run('add_clip', { assetId: 'ast_wide', from: 10, to: 12.4, at: 1, trackId: e.track('broll').id });
    e.run('detach_audio', { clipId: hands });
    e.run('add_text', { text: 'Hello', at: 1, duration: 2.4 });
    insert(e, shots[2]!, { to: 2 });
    expect(e.track('main').clips.slice(0, 4).map((c) => [shots.indexOf(c.id), c.start])).toEqual([[0, 0], [2, 60], [-1, 180], [1, 240]]);
    const pieces = clipsOf(e, 'ast_wide').map((c) => [c.kind, c.start, c.start + c.duration, Math.round(c.sourceIn * 30)]);
    expect(pieces).toEqual([['video', 30, 60, 300], ['video', 180, 222, 330], ['audio', 30, 60, 300], ['audio', 180, 222, 330]]);
    const links = clipsOf(e, 'ast_wide').map((c) => c.linkId);
    expect([links[0] === links[2], links[1] === links[3], links[0] === links[1]]).toEqual([true, true, false]);
    // A title goes on over what came in.
    expect(e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.text).map((c) => [c.start, c.start + c.duration])).toEqual([[30, 102]]);
    expect([inStep(e), outOfStep(e.seq).size]).toEqual([true, 0]);
    expect(undo(e.project, e.history)!.project.sequences[e.seq.id]!.tracks[0]!.clips.map((c) => c.id)).toEqual(shots);
  });

  it('leaves the story with what is heard of it, and nothing that is said there goes out of step', () => {
    const e = new Editor();
    const ids = [10, 20, 30].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId);
    const sounds = ids.map((clipId) => e.run('detach_audio', { clipId }).clipId);
    insert(e, ids[0]!, { to: 5, trackId: e.track('broll').id });
    const at = (id: string): Clip => e.clip(id);
    expect(e.layout('main')).toEqual([[0, 120], [120, 240]]);
    expect([at(ids[0]!).start, ...sounds.map((id) => at(id).start)]).toEqual([150, 150, 0, 120]);
    // It would lie over what is said in the story, so it is heard on a track of its own.
    expect(e.seq.tracks.filter((t) => t.role === 'voice').map((t) => t.clips.map((c) => c.id))).toEqual([[sounds[1], sounds[2]], [sounds[0]]]);
    expect(outOfStep(e.seq).size).toBe(0);
  });

  it('takes its sound along into the story', () => {
    const e = new Editor();
    const ids = [10, 20].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId);
    const { clipId: over } = e.run('add_clip', { assetId: 'ast_wide', from: 40, to: 43, at: 5, trackId: e.track('broll').id });
    const { clipId: sound } = e.run('detach_audio', { clipId: over });
    e.run('trim_clip', { clipId: sound, startBy: 0.5, endBy: -0.5, alone: true });
    insert(e, over, { to: 4, trackId: e.track('main').id });
    expect(e.track('main').clips.map((c) => c.id)).toEqual([ids[0], over, ids[1]]);
    expect([e.clip(over).start, e.clip(sound).start]).toEqual([120, 135]);
    expect(outOfStep(e.seq).size).toBe(0);
  });

  it('keeps pictures and sounds together where they lie over the story', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', from: 0, to: 20 });
    const over = [30, 40, 50].map((from, i) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 3, at: 2 + 3 * i, trackId: e.track('broll').id }).clipId);
    const sounds = over.map((clipId) => e.run('detach_audio', { clipId }).clipId);
    e.run('trim_clip', { clipId: sounds[0]!, endBy: -1, alone: true });
    insert(e, over[0]!, { to: 11, trackId: e.track('broll').id });
    expect(over.map((id) => e.clip(id).start)).toEqual([240, 60, 150]);
    expect(sounds.map((id) => e.clip(id).start)).toEqual([240, 60, 150]);
  });
});

it('the sound of a picture over the story goes along with that when the story changes', () => {
  const e = new Editor();
  const ids = [10, 20].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId);
  // It begins over the first shot, and is mostly seen over the second.
  const { clipId: over } = e.run('add_clip', { assetId: 'ast_wide', from: 40, to: 43, at: 3.5, trackId: e.track('broll').id });
  const { clipId: sound } = e.run('detach_audio', { clipId: over });
  e.run('trim_clip', { clipId: ids[0], startBy: 1, ripple: 'all' });
  expect(e.clip(over).start).toBe(e.clip(sound).start);
  e.run('trim_clip', { clipId: ids[0], endBy: -1, ripple: 'all' });
  expect([e.clip(over).start - e.clip(sound).start, outOfStep(e.seq).size]).toEqual([0, 0]);
});

it('two sounds that would be heard at once lie on two tracks, each beside its picture', () => {
  const e = new Editor();
  const [, second] = [0, 10, 20].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId);
  const over = [[30, 2], [40, 8.5]].map(([from, at]) => e.run('add_clip', { assetId: 'ast_wide', from: from!, to: from! + 2, at: at!, trackId: e.track('broll').id }).clipId);
  const sounds = over.map((clipId) => e.run('detach_audio', { clipId }).clipId) as [string, string];
  const voice = e.track('voice');
  e.run('set_track', { trackId: voice.id, volume: -4, pan: 0.3 });
  // The first of them goes on for a second after its picture.
  e.run('trim_clip', { clipId: sounds[0], endBy: 1, alone: true });
  e.run('delete_clips', { clipIds: [second!], ripple: 'all' });
  expect(over.map((id) => [e.clip(id).start, clipEnd(e.clip(id))])).toEqual([[60, 120], [135, 195]]);
  expect(sounds.map((id) => [e.clip(id).start, clipEnd(e.clip(id))])).toEqual([[60, 150], [135, 195]]);
  const lanes = e.seq.tracks.filter((t) => t.role === 'voice');
  expect(lanes.map(({ name, volume, pan, clips }) => [name, volume, pan, clips.map((c) => c.id)])).toEqual([['Voice', -4, 0.3, [sounds[0]]], ['Voice 2', -4, 0.3, [sounds[1]]]]);
  expect(outOfStep(e.seq).size).toBe(0);
});

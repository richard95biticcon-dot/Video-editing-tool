import { describe, expect, it } from 'vitest';
import { exactFps } from '../time';
import { allClips, clipEnd, sequenceDuration } from '../timeline';
import type { Clip } from '../types';
import { clone } from '../util';
import { Editor } from './testing';

/** A timeline "Intro" of footage, a title over its end, and music, and a second one that is open. */
function withIntro() {
  const e = new Editor();
  const intro = e.seq.id;
  e.run('set_sequence', { name: 'Intro' });
  e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 2, to: 8 });
  e.run('add_text', { text: 'Hello', at: 4, duration: 2 });
  e.run('add_clip', { assetId: 'ast_music', at: 0, from: 0, to: 6, role: 'music', volume: -12 });
  const film = e.run<{ sequenceId: string }>('create_sequence', { name: 'Film' }).sequenceId;
  return { e, intro, film };
}
const seconds = (e: Editor, clip: Clip) => [clip.start / exactFps(e.seq.fps), clipEnd(clip) / exactFps(e.seq.fps)].map((s) => Math.round(s * 100) / 100);

describe('a timeline in another one', () => {
  it('goes to the end of the story, or where it was asked for', () => {
    const { e, intro } = withIntro();
    e.run('add_clip', { assetId: 'ast_tall', at: 0, from: 0, to: 3 });
    const { clipId } = e.run<{ clipId: string }>('add_sequence', { sequenceId: intro });
    expect(e.clip(clipId)).toMatchObject({ kind: 'sequence', sequenceId: intro, name: 'Intro' });
    expect(seconds(e, e.clip(clipId))).toEqual([3, 9]);
    const second = e.run<{ clipId: string }>('add_sequence', { sequenceId: intro, at: 1, mode: 'insert' });
    expect(seconds(e, e.clip(second.clipId))).toEqual([1, 7]);
    expect(seconds(e, e.clip(clipId))).toEqual([9, 15]);
  });

  it('is as long as what it shows, also at another frame rate', () => {
    const { e, intro } = withIntro();
    e.run('set_sequence', { fps: 24 });
    const { clipId } = e.run<{ clipId: string }>('add_sequence', { sequenceId: intro });
    expect(e.clip(clipId).duration).toBe(6 * 24);
  });

  it('never shows itself, not even through a third one', () => {
    const { e, intro, film } = withIntro();
    expect(() => e.run('add_sequence', { sequenceId: film })).toThrow('A timeline cannot lie in itself');
    e.run('add_sequence', { sequenceId: intro });
    const third = e.run<{ sequenceId: string }>('create_sequence', { name: 'Third' }).sequenceId;
    expect(() => e.run('add_sequence', { sequenceId: third })).toThrow('in itself');
    e.run('add_sequence', { sequenceId: film });
    const copied = clone(e.seq);
    e.run('activate_sequence', { sequenceId: intro });
    expect(() => e.run('add_sequence', { sequenceId: third })).toThrow('"Third" shows "Intro"');
    expect(() => e.run('paste_clips', { from: copied, at: 20 })).toThrow('shows this timeline');
  });

  it('has to have something on it', () => {
    const { e, film, intro } = withIntro();
    e.run('activate_sequence', { sequenceId: intro });
    expect(() => e.run('add_sequence', { sequenceId: film })).toThrow('"Film" is empty');
  });
});

describe('taking one apart', () => {
  it('leaves every clip where it was seen, in the same order, as loud as before', () => {
    const { e, intro } = withIntro();
    const { clipId } = e.run<{ clipId: string }>('add_sequence', { sequenceId: intro, at: 10 });
    e.run('trim_clip', { clipId, start: 11, end: 15 });
    e.run('set_audio', { clipIds: [clipId], volume: -3 });
    const { newClipIds } = e.run<{ newClipIds: string[] }>('unnest_clip', { clipId });
    const [shot, title, music] = ['video', 'text', 'audio'].map((kind) => allClips(e.seq).map((c) => c.clip).find((c) => c.kind === kind)!) as [Clip, Clip, Clip];
    expect(new Set(newClipIds)).toEqual(new Set([shot.id, title.id, music.id]));
    expect([shot, title, music].map((c) => seconds(e, c))).toEqual([[11, 15], [14, 15], [11, 15]]);
    expect(shot.sourceIn).toBeCloseTo(3, 6);
    expect(music).toMatchObject({ audio: { volume: -15 } });
    const row = (clip: Clip) => e.seq.tracks.findIndex((t) => t.clips.includes(clip));
    expect(row(title)).toBeGreaterThan(row(shot));
    expect(e.track('main').clips).toEqual([shot]);
    // The timeline itself is still there, and as it was.
    expect(sequenceDuration(e.project.sequences[intro]!)).toBe(6 * 30);
    expect(e.lastNotes).toEqual([]);
  });

  it('puts what lies over it on tracks of its own when the others are taken, above the picture and under the titles', () => {
    const { e, intro } = withIntro();
    e.run('add_text', { text: 'Already here', at: 0, duration: 6 });
    const { clipId } = e.run<{ clipId: string }>('add_sequence', { sequenceId: intro, at: 0 });
    e.run('unnest_clip', { clipId });
    expect(e.seq.tracks.filter((t) => t.kind === 'video' && t.clips.length).map((t) => t.clips.map((c) => c.name).join())).toEqual(['wide.mp4', 'Hello', 'Already here']);
  });

  it('is the way back from folding clips together, and leaves nothing behind', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 4 });
    e.run('add_text', { text: 'Hello', at: 1, duration: 2 });
    const before = allClips(e.seq).map(({ clip: { id: _id, ...clip } }) => clip);
    const { clipId } = e.run<{ clipId: string }>('nest_clips', { clipIds: allClips(e.seq).map((c) => c.clip.id) });
    expect(allClips(e.seq)).toHaveLength(1);
    e.run('unnest_clip', { clipId });
    expect(allClips(e.seq).map(({ clip: { id: _id, ...clip } }) => clip)).toEqual(before);
    expect(Object.keys(e.project.sequences)).toEqual([e.seq.id]);
  });

  it('says what is lost, and refuses what it would get wrong', () => {
    const { e, intro } = withIntro();
    const { clipId } = e.run<{ clipId: string }>('add_sequence', { sequenceId: intro });
    e.run('set_speed', { clipId, speed: 2 });
    expect(() => e.run('unnest_clip', { clipId })).toThrow('plays at another speed');
    e.run('set_speed', { clipId, speed: 1 });
    e.run('set_clip', { clipIds: [clipId], scale: 0.5 });
    e.run('add_effect', { clipIds: [clipId], type: 'blur' });
    e.run('unnest_clip', { clipId });
    expect(e.lastNotes.join()).toBe('What the clip had as a whole went with it: place and size, effects.');
    const shot = e.track('main').clips[0]!;
    expect(() => e.run('unnest_clip', { clipId: shot.id })).toThrow('not a timeline of its own');
  });
});

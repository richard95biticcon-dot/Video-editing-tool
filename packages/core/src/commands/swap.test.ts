import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { checkSequence } from '../timeline';
import { Editor } from './testing';

const film = (id: string, duration: number) => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration, width: 1920, height: 1080, fps: 30, hasAudio: true });

/** Four shots of 1, 2, 1 and 3 seconds, each from the second second of its file on. */
function shots(song = false): { e: Editor; ids: string[] } {
  const e = new Editor();
  const added = [film('a', 20), film('b', 20), film('c', 20), film('d', 20), film('short', 1.5), makeAsset({ id: 'song', kind: 'audio', name: 'song.mp3', duration: 30, role: 'music', hasAudio: true, beats: Array.from({ length: 60 }, (_, i) => i * 0.5) })];
  e.project = { ...e.project, assets: { ...e.project.assets, ...Object.fromEntries(added.map((x) => [x.id, x])) } };
  const ids = ([['a', 1], ['b', 2], ['c', 1], ['d', 3]] as const).map(([assetId, seconds]) => e.run('add_clip', { assetId, from: 2, to: 2 + seconds, mode: 'append' }).clipId);
  if (song) e.run('add_clip', { assetId: 'song', at: 0, role: 'music' });
  return { e, ids };
}
const row = (e: Editor) => e.track('main').clips.map((c) => `${c.assetId} ${c.start}-${c.start + c.duration} @${c.sourceIn}`);

describe('two shots change places', () => {
  it('keep their lengths, and what lies between moves over', () => {
    const { e, ids } = shots();
    e.run('swap_clips', { clipId: ids[3], withId: ids[0] });
    expect(row(e)).toEqual(['d 0-90 @2', 'b 90-150 @2', 'c 150-180 @2', 'a 180-210 @2']);
    expect(checkSequence(e.seq)).toEqual([]);
  });

  it('take over the length of the place where the cuts lie on the beat', () => {
    const { e, ids } = shots(true);
    const { kept } = e.run<{ kept: string }>('swap_clips', { clipId: ids[0], withId: ids[1] });
    expect(kept).toBe('cuts');
    expect(row(e)).toEqual(['b 0-30 @2', 'a 30-90 @2', 'c 90-120 @2', 'd 120-210 @2']);
    e.run('swap_clips', { clipId: ids[0], withId: ids[1], keep: 'lengths' });
    expect(row(e).slice(0, 2)).toEqual(['a 0-60 @2', 'b 60-90 @2']);
  });

  it('show more of what comes before where nothing comes after', () => {
    const { e } = shots(true);
    const main = e.track('main').clips;
    e.run('replace_media', { clipIds: [main[0]!.id], assetId: 'short', from: 0.5 });
    // A place of three seconds is too long for it, so both keep their lengths.
    const { kept } = e.run<{ kept: string }>('swap_clips', { clipId: main[0]!.id, withId: main[3]!.id });
    expect(kept).toBe('lengths');
    expect(e.lastNotes.join(' ')).toContain('has not enough footage');
    const { e: f, ids } = shots();
    f.run('replace_media', { clipIds: [ids[0]!], assetId: 'd', from: 18.5 });
    f.run('swap_clips', { clipId: ids[0], withId: ids[1], keep: 'cuts' });
    expect(row(f).slice(0, 2)).toEqual(['b 0-30 @2', 'd 30-90 @18']);
  });

  it('never let a sound begin before the video does', () => {
    const { e, ids } = shots();
    e.run('detach_audio', { clipId: ids[3] });
    const sound = e.track('voice').clips[0]!.id;
    // It is heard two seconds before its picture.
    e.run('trim_clip', { clipId: sound, startBy: -2, alone: true });
    e.run('swap_clips', { clipId: ids[0], withId: ids[3], keep: 'lengths' });
    expect([e.clip(ids[3]!).start, e.clip(sound).start, e.clip(sound).sourceIn]).toEqual([0, 0, 2]);
    expect(checkSequence(e.seq)).toEqual([]);
  });

  it('leave the transition at its cut and take their titles along', () => {
    const { e, ids } = shots();
    e.run('set_transition', { clipIds: [ids[1]], type: 'dissolve', seconds: 0.4 });
    const { clipId: title } = e.run('add_text', { text: 'Tram', at: 3.2, duration: 0.6 });
    e.run('swap_clips', { clipId: ids[1], withId: ids[2] });
    const [, second, third] = e.track('main').clips;
    expect([second!.assetId, second!.transitionIn?.type, third!.assetId, third!.transitionIn]).toEqual(['c', 'dissolve', 'b', undefined]);
    // The title lay over the third shot, which begins at 1 s now.
    expect(e.clip(title).start).toBe(36);
  });

  it('take the sound along that was taken off them', () => {
    const { e, ids } = shots(true);
    const sound = e.run('detach_audio', { clipId: ids[1] });
    e.run('swap_clips', { clipId: ids[1], withId: ids[0] });
    const [picture, heard] = [e.clip(ids[1]!), e.clip(sound.clipId)];
    expect([heard.start, heard.duration, heard.sourceIn]).toEqual([picture.start, picture.duration, picture.sourceIn]);
  });

  it('can be linked to each other, and to something else', () => {
    const { e, ids } = shots();
    const { clipId: title } = e.run('add_text', { text: 'Both', at: 0, duration: 3 });
    e.run('link_clips', { clipIds: [ids[0], ids[1], title], action: 'link' });
    e.run('swap_clips', { clipId: ids[0], withId: ids[1], keep: 'lengths' });
    expect(row(e).slice(0, 2)).toEqual(['b 0-60 @2', 'a 60-90 @2']);
    expect([e.clip(title).duration, checkSequence(e.seq)]).toEqual([90, []]);
  });

  it('say what cannot change places', () => {
    const { e, ids } = shots(true);
    expect(() => e.run('swap_clips', { clipId: ids[0], withId: ids[0] })).toThrow('A clip cannot change places with itself.');
    expect(() => e.run('swap_clips', { clipId: ids[0], withId: e.track('music').clips[0]!.id })).toThrow('A picture and a sound cannot change places.');
  });
});

describe('moving a shot', () => {
  it('says when another one is covered completely', () => {
    const { e, ids } = shots();
    e.run('move_clips', { clipIds: [ids[3]], to: 0 });
    expect(e.lastNotes.join(' ')).toBe('2 clips are gone, because they were covered completely. Undo brings them back.');
    const { e: f, ids: all } = shots();
    f.run('move_clips', { clipIds: [all[1]], by: 0.5 });
    expect(f.lastNotes).toEqual([]);
  });

  it('makes room on the main track and takes along what lies over the shots', () => {
    const { e, ids } = shots();
    const { clipId: title } = e.run('add_text', { text: 'Tram', at: 3.2, duration: 0.6 });
    e.run('move_clips', { clipIds: [ids[3]], to: 0, mode: 'insert' });
    expect(row(e)).toEqual(['d 0-90 @2', 'a 90-120 @2', 'b 120-180 @2', 'c 180-210 @2']);
    expect(e.clip(title).start).toBe(186);
  });

  it('leaves the others on their track when one goes into the story', () => {
    const { e, ids } = shots();
    const [over, later] = [1, 5].map((at) => e.run('add_clip', { assetId: 'ast_still', at, duration: 0.5, role: 'broll' }).clipId) as [string, string];
    e.run('move_clips', { clipIds: [over], to: 0, trackId: e.track('main').id, mode: 'insert' });
    expect(row(e)[1]).toBe('a 15-45 @2');
    // It lies over the last shot, which went half a second along.
    expect(e.clip(later).start).toBe(165);
    expect(e.clip(ids[3]!).start).toBe(135);
  });
});

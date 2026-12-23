import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { clipEnd } from './timeline';

/** Three shots of 4 seconds. Over the second a title, b-roll and a sound on its cut; over the third a title; under all of it music. */
function film(closed: boolean) {
  const e = new Editor();
  const ids = [0, 10, 20].map((from) => e.run('add_clip', { assetId: 'ast_wide', from: from + 1, to: from + 5, mode: 'append' }).clipId) as [string, string, string];
  if (closed) e.run('keep_closed_up', { on: true });
  const one = e.run('add_text', { text: 'One', at: 5, duration: 1 }).clipId;
  const two = e.run('add_text', { text: 'Two', at: 9, duration: 1 }).clipId;
  const roll = e.run('add_clip', { assetId: 'ast_still', at: 6, duration: 1, role: 'broll', mode: 'overwrite' }).clipId;
  const whoosh = e.run('add_clip', { assetId: 'ast_voice', at: 7.8, from: 0, to: 0.6, role: 'sfx' }).clipId;
  const music = e.run('add_clip', { assetId: 'ast_music', at: 0, to: 12, role: 'music' }).clipId;
  const starts = () => Object.fromEntries(Object.entries({ one, two, roll, whoosh, music }).map(([name, id]) => [name, e.clip(id)?.start]));
  return { e, ids, starts, one, two };
}

describe.each([['kept closed', true], ['with gaps', false]])('what lies over a main track %s', (_, closed) => {
  it('goes along when a shot before it is trimmed', () => {
    const { e, ids, starts } = film(closed);
    e.run('trim_clip', { clipId: ids[0], endBy: -1, ripple: 'all' });
    expect(starts()).toEqual({ one: 120, two: 240, roll: 150, whoosh: 204, music: 0 });
  });

  it('stays with its own second when the beginning of its shot is trimmed', () => {
    const { e, ids, starts } = film(closed);
    e.run('trim_clip', { clipId: ids[1], startBy: 0.5, ripple: 'all' });
    expect(starts()).toEqual({ one: 135, two: 255, roll: 165, whoosh: 219, music: 0 });
  });

  it('goes with its shot, and closes up behind it even when something reaches over the cut', () => {
    const { e, ids, starts, two } = film(closed);
    // A long title over the cut between the first two shots.
    const long = e.run('add_text', { text: 'Long', at: 1, duration: 3.5 }).clipId;
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
    expect(e.clip(two).start).toBe(150);
    expect(starts().whoosh).toBe(114);
    expect(e.clip(long).start).toBe(30);
    expect(clipEnd(e.clip(ids[2]))).toBe(240);
  });

  it('makes room, and none of it lands on another', () => {
    const { e, ids, starts } = film(closed);
    e.run('trim_clip', { clipId: ids[1], endBy: 2, ripple: 'all' });
    expect(starts()).toEqual({ one: 150, two: 330, roll: 180, whoosh: 234, music: 0 });
    for (const { clips } of e.seq.tracks) clips.forEach((clip, i) => expect(clip.start).toBeGreaterThanOrEqual(i ? clipEnd(clips[i - 1]!) : 0));
  });

  it('says what went because something else is there now', () => {
    const { e, ids } = film(closed);
    e.run('add_text', { text: 'Under two', at: 8.2, duration: 0.8 });
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
    expect(e.seq.tracks.filter((t) => t.role === 'overlay').flatMap((t) => t.clips.map((c) => c.name))).toContain('Two');
    for (const { clips } of e.seq.tracks) clips.forEach((clip, i) => expect(clip.start).toBeGreaterThanOrEqual(i ? clipEnd(clips[i - 1]!) : 0));
  });
});

describe('sound in a track of its own', () => {
  it('moves exactly as far as its picture, once, when the picture before it is trimmed', () => {
    for (const closed of [true, false]) {
      const e = new Editor();
      const ids = [0, 10, 20].map((from) => e.run('add_clip', { assetId: 'ast_wide', from: from + 1, to: from + 5, mode: 'append' }).clipId) as [string, string, string];
      const sounds = ids.map((id) => e.run('detach_audio', { clipId: id }).clipId) as [string, string, string];
      if (closed) e.run('keep_closed_up', { on: true });
      e.run('trim_clip', { clipId: ids[0], startBy: 1, ripple: 'all' });
      expect(sounds.map((id) => e.clip(id).start), String(closed)).toEqual([0, 90, 210]);
      e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
      expect(e.clip(sounds[1])).toBeUndefined();
      expect([e.clip(ids[2]).start, e.clip(sounds[2]).start], String(closed)).toEqual([90, 90]);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { clipsOf, cut, film, moment, talk, three } from './commands/testingTalk';
import { outOfStep } from './inStep';
import { clipEnd } from './timeline';
import type { Clip } from './types';

/** Three shots of four seconds. The sounds of those named lie on a track of their own. */
function shots(closed: boolean, detached = [0, 1, 2]) {
  const e = new Editor();
  const ids = [10, 20, 30].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId) as [string, string, string];
  if (closed) e.run('keep_closed_up', { on: true });
  const sounds = detached.map((i) => e.run('detach_audio', { clipId: ids[i] }).clipId) as [string, string, string];
  /** Where picture and sound lie. Every sound has to be in step with the shot it was recorded with. */
  const layout = () => {
    const [main, voice] = [e.track('main').clips, e.track('voice').clips];
    const origin = (c: { start: number; sourceIn: number }) => Math.round(c.start - c.sourceIn * 30);
    for (const sound of voice) for (const shot of main) if (shot.linkId === sound.linkId) expect(origin(sound), sound.id).toBe(origin(shot));
    return { main: e.layout('main'), voice: e.layout('voice') };
  };
  return { e, ids, sounds, layout };
}

describe.each([['with gaps', false], ['kept without gaps', true]])('a shot and its own sound on a track %s', (_, closed) => {
  it('stay together where something is put into the middle of them', () => {
    const { e, ids, layout } = shots(closed);
    e.run('roll_edit', { clipId: ids[1], by: 0.5, alone: true });
    e.run('add_clip', { assetId: 'ast_still', duration: 2, at: 6, mode: 'insert' });
    expect(layout()).toEqual({ main: [[0, 135], [135, 180], [180, 240], [240, 300], [300, 420]], voice: [[0, 120], [120, 180], [240, 300], [300, 420]] });
    const links = e.track('voice').clips.map((c) => c.linkId);
    expect(new Set(links).size).toBe(4);
    expect(e.track('main').clips.filter((c) => c.assetId === 'ast_wide').map((c) => c.linkId)).toEqual(links);
  });

  it('are seen as long as they are heard again when a J or an L cut is taken apart', () => {
    for (const by of [0.5, -0.5]) {
      const { e, ids, layout } = shots(closed);
      e.run('roll_edit', { clipId: ids[1], by, alone: true });
      e.run('delete_clips', { clipIds: [ids[0]], ripple: 'all' });
      expect([layout(), e.lastNotes]).toEqual([{ main: [[0, 120], [120, 240]], voice: [[0, 120], [120, 240]] }, []]);
    }
  });

  it('change together where the other shot of a cut is heard itself', () => {
    const first = shots(closed, [0]);
    first.e.run('roll_edit', { clipId: first.ids[1], by: -0.5 });
    expect(first.layout()).toEqual({ main: [[0, 105], [105, 240], [240, 360]], voice: [[0, 105]] });
    const middle = shots(closed, [1]);
    middle.e.run('slide_clip', { clipId: middle.ids[1], by: 0.5 });
    expect(middle.layout()).toEqual({ main: [[0, 135], [135, 255], [255, 360]], voice: [[135, 255]] });
  });

  it('stay in step when a cough was cut out of the sound', () => {
    const { e, ids, sounds, layout } = shots(closed);
    const [cough] = e.run<{ newClipIds: [string] }>('split_clip', { at: 5, clipIds: [sounds[1]], alone: true }).newClipIds;
    e.run('split_clip', { at: 5.5, clipIds: [cough], alone: true });
    e.run('delete_clips', { clipIds: [cough], alone: true });
    const main = [[0, 120], [120, 240], [240, 360]];
    expect(layout()).toEqual({ main, voice: [[0, 120], [120, 150], [165, 240], [240, 360]] });
    e.run('trim_clip', { clipId: ids[1], startBy: 0.5, ripple: 'all' });
    expect(layout()).toEqual({ main: [[0, 120], [120, 225], [225, 345]], voice: [[0, 120], [120, 135], [150, 225], [225, 345]] });
    // What lay before the cough is gone now, and with it the hole.
    e.run('trim_clip', { clipId: ids[1], startBy: 1.2, ripple: 'all' });
    expect(layout()).toEqual({ main: [[0, 120], [120, 189], [189, 309]], voice: [[0, 120], [120, 189], [189, 309]] });
  });
});

describe('one of the two alone', () => {
  it('is moved, and stays that far out of step from then on', () => {
    for (const closed of [false, true]) {
      const { e, ids, sounds } = shots(closed);
      e.run('move_clips', { clipIds: [sounds[1]], by: -2 / 30, alone: true });
      expect(e.layout('voice')).toEqual([[0, 118], [118, 238], [240, 360]]);
      e.run('trim_clip', { clipId: ids[0], endBy: -1, ripple: 'all' });
      expect(e.layout('main')).toEqual([[0, 90], [90, 210], [210, 330]]);
      expect([...outOfStep(e.seq)]).toEqual([[sounds[1], -2]]);
      if (closed) expect(() => e.run('move_clips', { clipIds: [ids[1]], by: 1, alone: true })).toThrow(/takes its sound along/);
    }
  });

  it('is copied, and what is left of a pair is linked to nothing any more', () => {
    const { e, ids, sounds } = shots(false);
    const { newClipIds } = e.run<{ newClipIds: string[] }>('duplicate_clips', { clipIds: [sounds[2]], at: 14, alone: true });
    expect(newClipIds.map((id) => [e.clip(id).start, e.clip(id).linkId])).toEqual([[420, undefined]]);
    e.run('delete_clips', { clipIds: [sounds[0]], alone: true });
    expect([ids[0], ids[1]].map((id) => !!e.clip(id).linkId)).toEqual([false, true]);
  });

  it('leaves its time open when it goes, because the other one still needs it', () => {
    for (const closed of [false, true]) {
      const { e, sounds, layout } = shots(closed);
      e.run('delete_clips', { clipIds: [sounds[1]], ripple: 'all', alone: true });
      expect([layout().voice, e.lastNotes]).toEqual([[[0, 120], [240, 360]], [expect.stringContaining('stays open')]]);
    }
    const { e, ids, layout } = shots(false);
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'track', alone: true });
    expect(layout()).toEqual({ main: [[0, 120], [240, 360]], voice: [[0, 120], [120, 240], [240, 360]] });
  });

  it('is no picture on a track without gaps, but for the last one', () => {
    const { e, ids } = shots(true);
    expect(() => e.run('delete_clips', { clipIds: [ids[1]], alone: true })).toThrow(/go together with its sound/);
    e.run('delete_clips', { clipIds: [ids[2]], alone: true });
    expect([e.layout('main'), e.layout('voice').at(-1)]).toEqual([[[0, 120], [120, 240]], [240, 360]]);
  });
});

it('a line that goes does not pull the sound of the shot behind it off its picture', () => {
  const { e, sounds } = shots(false, [2]);
  const line = (at: number) => e.run('add_clip', { assetId: 'ast_voice', at, from: 0, to: 2, trackId: e.track('voice').id }).clipId;
  const [first] = [line(4), line(6)];
  e.run('delete_clips', { clipIds: [first], ripple: 'all' });
  // The other line moves up, the sound stays.
  expect([e.layout('voice'), e.clip(sounds[0]).start]).toEqual([[[120, 180], [240, 360]], 240]);
});

it('a shot of a J cut that moves on a track without gaps is heard and seen from the same moment', () => {
  const { e, ids, layout } = shots(true);
  e.run('roll_edit', { clipId: ids[1], by: 0.5, alone: true });
  e.run('move_clips', { clipIds: [ids[1]], to: 12, mode: 'insert' });
  const even = [[0, 120], [120, 240], [240, 360]];
  expect(layout()).toEqual({ main: even, voice: even });
});

describe('two microphones that ran beside the cameras', () => {
  const heard = (e: Editor): Clip[] => [...clipsOf(e, 'anna'), ...clipsOf(e, 'ben')];
  /** Where the talk began if all of it was there, by this clip. */
  const began = (e: Editor, clip: Clip) => moment(e, clip, clip.start) - clip.start / 30;
  /** Every sound belongs to a shot, and both come from the same moments. */
  function inStep(e: Editor): boolean {
    return heard(e).every((sound) => {
      const shot = e.track('main').clips.find((c) => c.linkId === sound.linkId);
      return shot !== undefined && Math.abs(began(e, shot) - began(e, sound)) < 1.01 / 30;
    });
  }

  it('stay with their shot when a cut is made where they are heard already and it is not seen yet', () => {
    const e = film();
    cut(e);
    const [before, shot] = e.track('main').clips.slice(3, 5) as [Clip, Clip];
    e.run('roll_edit', { clipId: shot.id, by: 0.5, alone: true });
    e.run('split_clip', { at: shot.start / 30 + 0.25 });
    // The cut is in the shot before, and in both sounds of the one that comes.
    expect(e.track('main').clips).toHaveLength(7);
    expect(heard(e).filter((c) => c.linkId === shot.linkId).map((c) => [c.assetId, c.start - shot.start, c.duration])).toEqual([['anna', 0, 8], ['anna', 8, 112], ['ben', 0, 8], ['ben', 8, 112]]);
    expect(inStep(e)).toBe(true);
    // So all of it goes along when the shot does.
    e.run('delete_clips', { clipIds: [before.id], ripple: 'all' });
    expect(inStep(e)).toBe(true);
  });

  it('go with the shot when a sound that was cut has its picture seen for longer again', () => {
    const e = film();
    cut(e);
    const [, second, third] = e.track('main').clips as [Clip, Clip, Clip];
    e.run('roll_edit', { clipId: third.id, by: 0.5, alone: true });
    // One second goes, over the end of a shot and the beginning of the next.
    e.run('delete_ranges', { ranges: [{ start: 7.8, end: 8.8 }] });
    e.run('delete_clips', { clipIds: [second.id], ripple: 'all' });
    expect(inStep(e)).toBe(true);
  });

  it('both stay when a camera leaves the frame that has a sound of its own as well', () => {
    const e = three([{ assetId: 'left', beside: ['right'], start: 40, end: 50 }, { assetId: 'right', start: 50, end: 54 }], ['left', 'anna']);
    const [shot] = e.track('main').clips as [Clip];
    e.run('hide_camera', { assetId: 'right', clipIds: [shot.id] });
    const left = e.clip(shot.id);
    const sounds = e.seq.tracks.flatMap((t) => (t.kind === 'audio' ? t.clips : [])).filter((c) => c.start === 0);
    expect(sounds.map((c) => [c.assetId, c.linkId === left.linkId])).toEqual([['left', true], ['anna', true]]);
    e.run('move_clips', { clipIds: [shot.id], mode: 'insert', by: 10 });
    expect(sounds.map((c) => e.clip(c.id).start - e.clip(shot.id).start)).toEqual([0, 0]);
  });
});

describe('words that are left in front of a cut, heard while the shot before is seen', () => {
  /** Ruth's "Cold." is heard while Tom listens. What she said after it is cut out, and she is seen from "Very" on. */
  function left() {
    const { e, cut: cutTalk } = talk();
    cutTalk();
    e.run('voice_first', { seconds: 0.5 });
    e.run('cut_words', { words: [{ assetId: 'mic', from: 5, to: 6 }] });
    return e;
  }
  const lies = (e: Editor, role: 'main' | 'voice'): string[] => e.track(role).clips.map((c) => `${c.assetId} ${c.start}-${clipEnd(c)} from ${c.sourceIn.toFixed(1)}`);
  it('are not out of step, although their shot goes on with something else', () => {
    const { e, ids } = shots(false);
    e.run('roll_edit', { clipId: ids[1], by: 0.5, alone: true });
    e.run('delete_ranges', { ranges: [{ start: 4.3, end: 5 }] });
    expect([e.layout('main')[1], e.track('voice').clips.slice(1, 3).map((c) => [c.start, c.sourceIn])]).toEqual([[129, 219], [[120, 20], [129, 21]]]);
    expect(outOfStep(e.seq).size).toBe(0);
    // What is heard while the shot itself is seen still is.
    e.run('move_clips', { clipIds: [e.track('voice').clips.at(-1)!.id], by: 0.1, alone: true });
    expect([...outOfStep(e.seq).values()]).toEqual([3]);
  });

  it('get their own picture back when that shot is deleted', () => {
    const e = left();
    expect(lies(e, 'main')).toEqual(['tom 0-160 from 0.0', 'ruth 160-244 from 6.2', 'all 244-388 from 9.0', 'tom 388-514 from 13.8']);
    expect(lies(e, 'voice')).toEqual(['mic 0-120 from 0.0', 'mic 120-160 from 4.0', 'mic 160-244 from 6.2', 'mic 244-364 from 9.0', 'mic 364-514 from 13.0']);
    e.run('delete_clips', { clipIds: [e.track('main').clips[0]!.id], ripple: 'track' });
    expect(lies(e, 'main')).toEqual(['ruth 0-40 from 4.0', 'ruth 40-124 from 6.2', 'all 124-268 from 9.0', 'tom 268-394 from 13.8']);
    expect(lies(e, 'voice')).toEqual(['mic 0-40 from 4.0', 'mic 40-124 from 6.2', 'mic 124-244 from 9.0', 'mic 244-394 from 13.0']);
    // Each of the two parts goes with its own words from now on.
    const [word, rest] = e.track('main').clips;
    expect(e.track('voice').clips.slice(0, 2).map((c) => c.linkId)).toEqual([word!.linkId, rest!.linkId]);
    expect(word!.linkId).not.toBe(rest!.linkId);
  });

  it('take it along when their shot is put somewhere else, and the shot before ends with its own sound', () => {
    const e = left();
    e.run('move_clips', { clipIds: [e.track('main').clips[1]!.id], to: 0, mode: 'insert' });
    expect(lies(e, 'main')).toEqual(['ruth 0-40 from 4.0', 'ruth 40-124 from 6.2', 'tom 124-244 from 0.0', 'all 244-388 from 9.0', 'tom 388-514 from 13.8']);
    expect(lies(e, 'voice')).toEqual(['mic 0-40 from 4.0', 'mic 40-124 from 6.2', 'mic 124-244 from 0.0', 'mic 244-364 from 9.0', 'mic 364-514 from 13.0']);
    expect(e.lastNotes).toEqual([]);
  });

  it.each([[1, 'ruth 160-214 from 7.2', 'mic 160-214 from 7.2', 214], [-0.5, 'ruth 160-259 from 5.7', 'mic 160-259 from 5.7', 259]] as const)('stay where they are when the beginning of their shot changes by %s s', (startBy, seen, heard, next) => {
    const e = left();
    e.run('trim_clip', { clipId: e.track('main').clips[1]!.id, startBy, ripple: 'all' });
    expect(lies(e, 'main').slice(0, 2)).toEqual(['tom 0-160 from 0.0', seen]);
    expect(lies(e, 'voice').slice(0, 3)).toEqual(['mic 0-120 from 0.0', 'mic 120-160 from 4.0', heard]);
    // Everything behind closes up or makes room, and picture and sound stay together.
    expect([e.track('main').clips[2]!.start, e.track('voice').clips[3]!.start, e.lastNotes]).toEqual([next, next, []]);
  });
});

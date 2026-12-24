import { describe, expect, it } from 'vitest';
import { undo } from '../history';
import { partOf } from '../pieces';
import { ownShot, pictureSize, splitOf, splitsIn } from '../splitScreen';
import { checkSequence, clipEnd } from '../timeline';
import type { Clip } from '../types';
import type { CommandError } from './define';
import { BEGAN, cut, film, moment, three } from './testingTalk';
import type { Editor } from './testing';

const main = (e: Editor): Clip[] => e.track('main').clips;
const sounds = (e: Editor) => e.seq.tracks.filter((t) => t.kind === 'audio').map((t) => t.clips.map((c) => [c.assetId, c.start, c.duration, Math.round(c.sourceIn * 1000), c.audio.muted]));
const spans = (e: Editor) => splitsIn(e.project, e.seq).map((s) => [s.parts[0]!.clip.start, clipEnd(s.parts[0]!.clip), s.parts.map((p) => p.clip.assetId).join(' ')]);
/** Every picture that is there at a frame shows the same moment of the talk. */
function inStep(e: Editor): void {
  for (const { parts } of splitsIn(e.project, e.seq)) {
    for (const at of [parts[0]!.clip.start, clipEnd(parts[0]!.clip) - 1]) {
      const [first, ...others] = parts.map(({ clip }) => moment(e, clip, at));
      for (const other of others) expect(Math.abs(other - first!)).toBeLessThan(1.01 / 30);
    }
  }
}
function talk() {
  const e = film();
  cut(e);
  return e;
}
const hint = (edit: () => unknown): string => {
  try {
    edit();
  } catch (error) {
    return `${(error as CommandError).message} ${(error as CommandError).hint ?? ''}`;
  }
  return 'It worked.';
};

describe('another camera beside a shot', () => {
  it('shows the same moment, moves nothing, and leaves the sound alone', () => {
    const e = talk();
    const before = e.project;
    const [shots, heard, end] = [main(e).map((c) => [c.id, c.start, c.duration]), sounds(e), clipEnd(main(e).at(-1)!)];
    const { clipIds } = e.run<{ clipIds: string[] }>('show_camera', { assetId: 'right', clipIds: [main(e)[0]!.id], beside: true });
    expect(clipIds).toHaveLength(1);
    expect(spans(e)).toEqual([[0, 120, 'left right']]);
    inStep(e);
    expect(e.clip(clipIds[0]!).audio.muted).toBe(true);
    expect([main(e).map((c) => [c.id, c.start, c.duration]), sounds(e), clipEnd(main(e).at(-1)!)]).toEqual([shots, heard, end]);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
    expect(undo(e.project, e.history)!.project.sequences).toEqual(before.sequences);
    // Each of them has a half of the wide frame.
    const canvas = { width: e.seq.width, height: e.seq.height };
    expect(splitsIn(e.project, e.seq)[0]!.parts.map(({ clip }) => Math.round(partOf(clip, pictureSize(e.project, clip)!, canvas).width * 100))).toEqual([50, 50]);
  });

  it('is there for a stretch of time, and the shot goes on without it', () => {
    const e = talk();
    const length = clipEnd(main(e).at(-1)!);
    e.run('show_camera', { assetId: 'right', from: 1, to: 3, beside: true });
    expect(spans(e)).toEqual([[30, 90, 'left right']]);
    expect(main(e).slice(0, 3).map((c) => [c.assetId, c.start, clipEnd(c)])).toEqual([['left', 0, 30], ['left', 30, 90], ['left', 90, 120]]);
    expect(clipEnd(main(e).at(-1)!)).toBe(length);
    inStep(e);
    // Where it is already nothing happens.
    e.run('show_camera', { assetId: 'right', clipIds: [main(e)[1]!.id], beside: true });
    expect(e.lastNotes).toEqual(['"right.mp4" is shown there already.']);
  });

  it('says so when a camera did not run, and shows it for the part in which it did', () => {
    const e = film();
    const recordings = Object.entries(BEGAN).map(([assetId, at]) => ({ assetId, at, pace: 1 }));
    e.run('cut_cameras', { recordings, shots: [{ assetId: 'left', start: 10, end: 12 }, { assetId: 'left', start: 12, end: 20 }], sounds: ['anna'] });
    e.run('show_camera', { assetId: 'right', clipIds: main(e).map((c) => c.id), beside: true });
    // It was switched on 4.02 seconds into this talk.
    const [[from, to]] = spans(e) as [[number, number, string]];
    expect([from, to]).toEqual([121, 300]);
    expect(e.lastNotes).toEqual(main(e)[0]!.duration === 60 ? ['"right.mp4" did not run during "left.mp4", so that part stayed.'] : []);
  });

  it('goes away again when only one camera is wanted, which has the frame for itself then', () => {
    const e = talk();
    const [first] = main(e);
    const look = ({ linkId: _link, backdrop: { type }, ...clip }: Clip) => ({ ...clip, type });
    const heard = sounds(e);
    const { clipIds: [beside] } = e.run<{ clipIds: string[] }>('show_camera', { assetId: 'right', clipIds: [first!.id], beside: true });
    e.run('show_camera', { assetId: 'left', clipIds: [first!.id, beside!] });
    expect(splitOf(e.project, e.seq, first!.id)).toBeNull();
    expect(e.clip(beside!)).toBeUndefined();
    expect(look(e.clip(first!.id))).toEqual(look(first!));
    expect(sounds(e)).toEqual(heard);

    e.run('show_camera', { assetId: 'right', clipIds: [first!.id], beside: true });
    e.run('show_camera', { assetId: 'right', from: 0, to: 4 });
    expect(splitOf(e.project, e.seq, first!.id)).toBeNull();
    expect([main(e)[0]!.id, main(e)[0]!.assetId, main(e)[0]!.transform, main(e)[0]!.crop]).toEqual([first!.id, 'right', first!.transform, first!.crop]);
    expect(sounds(e)).toEqual(heard);
  });

  it('makes way for a third one by itself', () => {
    const e = three([{ assetId: 'left', beside: ['right'], start: 30, end: 38 }]);
    const [, small] = splitsIn(e.project, e.seq)[0]!.parts;
    e.run('show_camera', { assetId: 'wide', clipIds: [small!.clip.id] });
    expect(spans(e)).toEqual([[0, 240, 'left wide']]);
    inStep(e);
  });

  it('has its own colours', () => {
    const e = talk();
    const of = (assetId: string) => main(e).filter((c) => c.assetId === assetId).map((c) => c.id);
    e.run('set_color', { clipIds: of('right'), exposure: 0.4 });
    e.run('set_color', { clipIds: of('left'), exposure: -0.2 });
    const { clipIds: [beside] } = e.run<{ clipIds: string[] }>('show_camera', { assetId: 'right', clipIds: [of('left')[0]!], beside: true });
    expect(e.clip(beside!).color.exposure).toBe(0.4);
    e.run('show_camera', { assetId: 'right', clipIds: [of('left')[1]!] });
    expect(main(e)[2]).toMatchObject({ assetId: 'right', color: { exposure: 0.4 } });
    // A shot that somebody has treated by itself keeps that.
    e.run('set_color', { clipIds: [main(e)[4]!.id], exposure: 0.9 });
    e.run('show_camera', { assetId: 'right', clipIds: [main(e)[4]!.id] });
    expect(main(e)[4]).toMatchObject({ assetId: 'right', color: { exposure: 0.9 } });
  });
});

describe('cameras that share the frame', () => {
  it('are both there for as long as their shots were, and what goes on becomes one', () => {
    const e = talk();
    const [heard, end] = [sounds(e), clipEnd(main(e).at(-1)!)];
    const [one, two] = main(e);
    e.run('split_screen', { clipIds: [one!.id, two!.id] });
    expect(spans(e)).toEqual([[0, 240, 'left right']]);
    inStep(e);
    expect(clipEnd(main(e).at(-1)!)).toBe(end);
    // The sound goes on without a cut as well.
    expect(sounds(e)[0]![0]).toEqual([...heard[0]![0]!.slice(0, 2), 240, ...heard[0]![0]!.slice(3)]);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
    expect(e.lastNotes).toEqual([]);
  });

  it('keep their places over a cut where something was taken out', () => {
    const e = talk();
    e.run('delete_ranges', { ranges: [{ start: 3, end: 5 }] });
    const [one, two] = main(e);
    e.run('split_screen', { clipIds: [two!.id, one!.id] });
    expect(spans(e)).toEqual([[0, 90, 'right left'], [90, 180, 'right left']]);
    inStep(e);
    const tracks = splitsIn(e.project, e.seq).map((s) => s.parts.map((p) => p.track.id));
    expect(tracks[0]).toEqual(tracks[1]);
  });

  it('are part of a cut that was decided that way', () => {
    const e = film();
    const recordings = Object.entries(BEGAN).map(([assetId, at]) => ({ assetId, at, pace: 1 }));
    const shots = [{ assetId: 'left', start: 30, end: 38 }, { assetId: 'left', beside: ['right'], start: 38, end: 44 }, { assetId: 'right', start: 44, end: 50 }, { assetId: 'left', beside: ['right'], start: 50, end: 55 }];
    for (const voiceFirst of [0, 0.2]) {
      const { inTheMiddle } = e.run<{ inTheMiddle: string[] }>('cut_cameras', { recordings, shots, sounds: ['anna'], voiceFirst });
      expect(spans(e)).toEqual([[240, 420, 'left right'], [600, 750, 'left right']]);
      expect(main(e).map((c) => c.assetId)).toEqual(['left', 'left', 'right', 'left']);
      // Nobody has looked for faces, and half of the frame shows only a part of each.
      expect(inTheMiddle).toHaveLength(4);
      inStep(e);
      expect(checkSequence(e.seq, e.project)).toEqual([]);
    }
  });

  it('are still both there after a moment at which only a third one was seen', () => {
    const e = three([{ assetId: 'left', start: 30, end: 38 }, { assetId: 'right', start: 38, end: 42 }]);
    e.run('show_camera', { assetId: 'right', clipIds: [main(e)[0]!.id], beside: true });
    const heard = sounds(e)[0]!.reduce((sum, [, , length]) => sum + Number(length), 0);
    for (const [from, to] of [[0, 1.5], [3, 5], [7, 8]]) e.run('show_camera', { assetId: 'wide', from, to });
    expect(spans(e)).toEqual([[45, 90, 'left right'], [150, 210, 'left right']]);
    expect(main(e).map((c) => [c.assetId, c.start])).toEqual([['wide', 0], ['left', 45], ['wide', 90], ['left', 150], ['wide', 210], ['right', 240]]);
    expect(e.seq.tracks.filter((t) => t.role === 'broll').flatMap((t) => t.clips.map((c) => c.start))).toEqual([45, 150]);
    expect(sounds(e)[0]!.reduce((sum, [, , length]) => sum + Number(length), 0)).toBe(heard);
  });

  it('lose one of them again, for all of a shot or for a stretch of it', () => {
    const e = talk();
    const before = main(e).map((c) => [c.assetId, c.start, c.duration]);
    const heard = sounds(e);
    const [first, second] = main(e).map((c) => c.id) as [string, string];
    const parts = () => splitsIn(e.project, e.seq)[0]!.parts.map((p) => p.clip.id);
    e.run('show_camera', { assetId: 'right', clipIds: [first], beside: true });
    // The upper one goes.
    expect(e.run<{ clipIds: string[] }>('hide_camera', { assetId: 'right', clipIds: parts() }).clipIds).toEqual([first]);
    expect([spans(e), main(e).map((c) => [c.assetId, c.start, c.duration]), sounds(e)]).toEqual([[], before, heard]);
    expect(partOf(e.clip(first), { width: 1920, height: 1080 }, e.seq)).toMatchObject({ x: 0, width: 1 });
    // The lower one goes, and the other comes down to its place.
    e.run('show_camera', { assetId: 'left', clipIds: [second], beside: true });
    e.run('hide_camera', { assetId: 'right', from: 4.5, to: 6 });
    expect(main(e).slice(1, 4).map((c) => [c.assetId, c.start, clipEnd(c)])).toEqual([['right', 120, 135], ['left', 135, 180], ['right', 180, 240]]);
    expect(spans(e)).toEqual([[120, 135, 'right left'], [180, 240, 'right left']]);
    inStep(e);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
    expect(hint(() => e.run('hide_camera', { assetId: 'right', clipIds: [main(e)[2]!.id] }))).toBe('"right.mp4" is not seen beside another camera there. "Delete" takes out a shot that has the frame for itself.');
  });

  it('give their room to those that are left, and what was heard of one stays', () => {
    const e = three([{ assetId: 'left', beside: ['right', 'wide'], start: 30, end: 38 }], ['left']);
    const [low] = main(e) as [Clip];
    // The camera is heard itself, as in a cut without a recorder.
    const recorder = e.seq.tracks.find((t) => t.kind === 'audio' && t.clips.length)!.clips[0]!;
    e.run('delete_clips', { clipIds: [recorder.id], ripple: 'none', alone: true });
    e.run('set_audio', { clipIds: [low.id], muted: false });
    e.run('hide_camera', { assetId: 'left', from: 0 });
    expect(spans(e)).toEqual([[0, 240, 'right wide']]);
    // The next one above it came down to the main track.
    expect(main(e).map((c) => c.assetId)).toEqual(['wide']);
    expect(splitsIn(e.project, e.seq)[0]!.look?.layout).toBe('columns');
    expect(sounds(e).flat()).toEqual([['left', 0, 240, 20000, false]]);
    expect(e.seq.tracks.filter((t) => t.kind === 'video').flatMap((t) => t.clips.map((c) => c.audio.muted))).toEqual([true, true]);
    inStep(e);
  });

  it('change places when one of them is to show what the other one shows', () => {
    const e = talk();
    const [first] = main(e) as [Clip];
    e.run('show_camera', { assetId: 'right', clipIds: [first.id], beside: true });
    const other = splitsIn(e.project, e.seq)[0]!.parts[1]!.clip.id;
    const { clipIds } = e.run<{ clipIds: string[] }>('show_camera', { assetId: 'right', clipIds: [first.id] });
    expect(clipIds).toEqual([other]);
    expect(spans(e)).toEqual([[0, 120, 'right left']]);
    inStep(e);
    // With both of them named it has the frame for itself.
    e.run('show_camera', { assetId: 'right', clipIds: [first.id, other] });
    expect([spans(e), main(e)[0]!.assetId]).toEqual([[], 'right']);
  });

  it('are not two moments of one of them', () => {
    const e = talk();
    e.run('show_camera', { assetId: 'left', clipIds: [main(e)[1]!.id] });
    expect(hint(() => e.run('split_screen', { clipIds: [main(e)[0]!.id, main(e)[1]!.id] }))).toBe('All of these show "left.mp4". One camera cannot show two moments of a talk at once. "Show another camera" with beside shows another one next to it.');
  });

  it('are cut and laid out only where all of them may be changed', () => {
    for (const lock of ['locked', 'aiLocked'] as const) {
      const e = three([{ assetId: 'left', beside: ['right'], start: 30, end: 40 }]);
      const upper = splitsIn(e.project, e.seq)[0]!.parts[1]!.clip.id;
      e.run('set_track', { trackId: e.track('main').id, [lock]: true }, { actor: 'human' });
      const before = e.track('main').clips;
      expect(hint(() => e.run('show_camera', { assetId: 'wide', clipIds: [upper], from: 2, to: 5, beside: true }, { actor: lock === 'locked' ? 'human' : 'ai' }))).toContain('Track "Main" is');
      // Another camera in the place of the upper one leaves the lower one alone.
      e.run('show_camera', { assetId: 'wide', clipIds: [upper], from: 2, to: 5 }, { actor: lock === 'locked' ? 'human' : 'ai' });
      expect(e.track('main').clips).toEqual(before);
    }
  });

  it('can be told apart by their sound, but a recorder beside them is that of both', () => {
    const e = three([{ assetId: 'left', beside: ['right'], start: 30, end: 40 }, { assetId: 'right', start: 40, end: 44 }], ['left', 'anna']);
    const [left, right] = splitsIn(e.project, e.seq)[0]!.parts.map((p) => p.clip) as [Clip, Clip];
    const heard = (assetId: string) => e.seq.tracks.flatMap((t) => (t.kind === 'audio' ? t.clips : [])).find((c) => c.assetId === assetId)!;
    const [own, anna] = [heard('left'), heard('anna')];
    const names = (clip: Clip) => [...ownShot(e.project, e.seq, clip)].sort();
    expect(names(anna)).toEqual([left.id, right.id, own.id, anna.id].sort());
    expect([names(left), names(right)]).toEqual([[left.id], [right.id]]);
    // What is done to the recorder is done to it, and to all that are in step with it.
    e.run('slip_clip', { clipId: anna.id, by: 1 });
    expect([left, right, own, anna].map((c) => Math.round((e.clip(c.id).sourceIn - c.sourceIn) * 100))).toEqual([100, 100, 100, 100]);
    e.run('set_speed', { clipId: anna.id, speed: 1.25 });
    expect([left, right, own, anna].map((c) => e.clip(c.id).speed)).toEqual([1.25, 1.25, 1.25, 1.25]);
    e.run('delete_clips', { clipIds: [anna.id], ripple: 'none' });
    expect(e.seq.tracks.flatMap((t) => t.clips.map((c) => c.assetId))).toEqual(['right', 'left', 'anna']);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });

  it('are shown beside shots that lie over each other too', () => {
    const e = three([{ assetId: 'left', start: 20, end: 50 }]);
    // Somebody laid the third camera over the first for five seconds, in step with it.
    e.run('add_clip', { assetId: 'wide', at: 5, from: 20, to: 25, role: 'broll', part: 'picture' });
    e.run('show_camera', { assetId: 'right', from: 0, to: 20, beside: true });
    expect(checkSequence(e.seq, e.project)).toEqual([]);
    expect(spans(e).sort((a, b) => Number(a[0]) - Number(b[0]))).toEqual([[0, 600, 'left right'], [150, 300, 'wide right']]);
    inStep(e);
    // The two that are seen lie over the two that they cover.
    const rows = splitsIn(e.project, e.seq).map((s) => s.parts.map((p) => e.seq.tracks.findIndex((t) => t.id === p.track.id)));
    expect(Math.max(...rows.find((r) => r.includes(0))!)).toBeLessThan(Math.min(...rows.find((r) => !r.includes(0))!));
  });

  it('look alike wherever they do so', () => {
    const e = talk();
    e.run('split_screen', { clipIds: [main(e)[0]!.id, main(e)[1]!.id], layout: 'corner', corner: 'top-left' });
    const later = main(e).at(-1)!.id;
    e.run('show_camera', { assetId: 'left', clipIds: [later], beside: true });
    expect(splitOf(e.project, e.seq, later)!.look).toMatchObject({ layout: 'corner', corner: 'top-left' });
  });

  it('cannot be shown one after the other', () => {
    const e = talk();
    const [one, two] = main(e);
    e.run('split_screen', { clipIds: [one!.id, two!.id] });
    expect(hint(() => e.run('split_screen', { clipIds: [one!.id], layout: 'row' }))).toContain('same moment');
  });
});

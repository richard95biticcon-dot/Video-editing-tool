import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { makeLayer } from './evaluate';
import type { Clip } from './types';
import { unlikeClips } from './unlike';

/** A shot of five seconds that slowly gets nearer, or whatever else is wanted of the camera. */
function moving(id = 'push-in') {
  const e = new Editor();
  const { clipId } = e.run('add_clip', { assetId: 'ast_wide', from: 2, to: 7 });
  e.run('set_motion', { clipIds: [clipId], loop: { id } });
  return { e, clipId };
}

const pieces = (e: Editor): Clip[] => e.track('main').clips;
/** How near the picture is and where its middle lies, frame by frame, as it is seen on the timeline. */
const seen = (e: Editor) => {
  const track = e.track('main');
  return track.clips.flatMap((clip) => Array.from({ length: clip.duration }, (_, i) => {
    const { scale, x, pan } = makeLayer(clip, track, clip.start + i, e.seq.fps).motion;
    return [scale, x, pan?.at ?? 0, pan?.most ?? 0].map((n) => Number(n.toFixed(6)));
  }));
};

describe('a camera move', () => {
  it.each(['push-in', 'pull-out', 'pan-left', 'tilt-up'])('looks the same after its clip was cut into pieces (%s)', (id) => {
    const { e, clipId } = moving(id);
    const before = seen(e);
    e.run('split_clip', { clipIds: [clipId], at: 2 });
    e.run('split_clip', { clipIds: [pieces(e)[1]!.id], at: 3.5 });
    expect(pieces(e)).toHaveLength(3);
    expect(seen(e)).toEqual(before);
  });

  it('stays where it is in what is left when a piece is trimmed or taken out', () => {
    const { e, clipId } = moving();
    const before = seen(e);
    e.run('split_clip', { clipIds: [clipId], at: 2 });
    const [first, last] = pieces(e).map((c) => c.id);
    e.run('trim_clip', { clipId: last, start: 3, ripple: 'none' });
    expect(seen(e).slice(60)).toEqual(before.slice(90));
    e.run('delete_clips', { clipIds: [first] });
    expect(seen(e)).toEqual(before.slice(90));
    // Longer than the move was, the picture rests at its end.
    e.run('trim_clip', { clipId: last, end: pieces(e)[0]!.start / 30 + 3 });
    expect(seen(e).at(-1)).toEqual(before.at(-1));
  });

  it('begins and ends with a piece when it is chosen afresh, and keeps its place when only its strength changes', () => {
    const { e, clipId } = moving();
    const before = seen(e);
    e.run('split_clip', { clipIds: [clipId], at: 2 });
    const last = pieces(e)[1]!.id;
    e.run('set_motion', { clipIds: [last], loop: { id: 'push-in', strength: 0.5 } });
    const [near, half] = [before[60]![0]!, seen(e)[60]![0]!];
    expect(half - 1).toBeCloseTo((near - 1) / 2, 5);
    e.run('set_motion', { clipIds: [last], loop: { id: 'push-in' }, afresh: true });
    expect(pieces(e)[1]!.motionLoop).toEqual({ id: 'push-in', duration: 90, strength: 1 });
    expect([seen(e)[60], seen(e).at(-1)]).toEqual([before[0], before.at(-1)]);
  });

  it('rests while a picture is held, and goes on after it from there', () => {
    const { e, clipId } = moving();
    const before = seen(e);
    e.run('freeze_frame', { clipId, at: 2, seconds: 1 });
    const after = seen(e);
    expect(pieces(e)).toHaveLength(3);
    expect([...after.slice(0, 60), ...after.slice(90)]).toEqual(before);
    expect(new Set(after.slice(60, 90).map(String))).toEqual(new Set([String(before[60])]));
  });

  it('is no other movement in a piece of its clip when versions are compared', () => {
    const { e, clipId } = moving();
    const was = e.clip(clipId);
    e.run('split_clip', { clipIds: [clipId], at: 2 });
    const seen = { head: 60, first: false, last: true, reshaped: false };
    expect(unlikeClips(was, pieces(e)[1]!, seen).look).toEqual([]);
    e.run('set_motion', { clipIds: [pieces(e)[1]!.id], loop: { id: 'pull-out' } });
    expect(unlikeClips(was, pieces(e)[1]!, seen).look).toEqual([{ field: 'motionLoop', says: 'another movement' }]);
  });

  it('is whole again on another clip that gets the look of a piece', () => {
    const { e, clipId } = moving();
    e.run('split_clip', { clipIds: [clipId], at: 2 });
    const other = e.run('add_clip', { assetId: 'ast_wide', from: 10, to: 12, mode: 'append' }).clipId;
    e.run('paste_attributes', { fromClipId: pieces(e)[1]!.id, clipIds: [other], what: ['motion'] });
    expect(e.clip(other).motionLoop).toEqual({ id: 'push-in', duration: 150, strength: 1 });
  });
});

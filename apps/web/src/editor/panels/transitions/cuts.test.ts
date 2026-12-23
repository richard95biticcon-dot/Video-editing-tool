import { makeClip, makeSequence, makeTrack, type Clip } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { currentCut, cutsOf, edgeOf, picturesOf, placesOf, selectedCuts, transitionOf } from './cuts';

const clip = (id: string, start: number, duration: number, fields: Partial<Clip> = {}) => makeClip('video', { id, start, duration, ...fields });
const seq = makeSequence({
  width: 1080, height: 1920, fps: 30,
  tracks: [
    makeTrack('video', { id: 'main', role: 'main', clips: [clip('a', 0, 60), clip('b', 60, 60, { transitionIn: { type: 'dissolve', duration: 10, align: 'center', ease: 'inOut', params: {} } }), clip('c', 130, 60)] }),
    makeTrack('video', { id: 'over', role: 'broll', clips: [clip('x', 20, 30), clip('y', 80, 30)] }),
    makeTrack('video', { id: 'words', role: 'captions', clips: [clip('w1', 0, 10), clip('w2', 10, 10)] }),
    makeTrack('video', { id: 'fixed', role: 'overlay', locked: true, clips: [clip('l1', 0, 10), clip('l2', 10, 10)] }),
  ],
});
const [main, over] = seq.tracks as [(typeof seq.tracks)[0], (typeof seq.tracks)[0]];
const at = (cut: { clipId: string; where: string } | null) => cut && `${cut.where} ${cut.clipId}`;

describe('cuts', () => {
  it('gives a cut to the clip after it, and open ends to the clip itself', () => {
    expect(at(edgeOf(main, 0, 'end'))).toBe('start b');
    expect(at(edgeOf(main, 1, 'end'))).toBe('end b');
    expect(placesOf(main).map(at)).toEqual(['start a', 'start b', 'end b', 'start c', 'end c']);
    expect(cutsOf(main).map((c) => c.at)).toEqual([60]);
    expect(transitionOf(edgeOf(main, 0, 'end'))?.type).toBe('dissolve');
  });

  it('leaves out captions and locked tracks', () => {
    expect(picturesOf(seq).map((t) => t.id)).toEqual(['main', 'over']);
  });

  it('means the selected cut, then the selected clip, then the closest cut', () => {
    expect(at(currentCut(seq, { type: 'transition', clipId: 'y', where: 'end' }, ['a'], 0))).toBe('end y');
    expect(at(currentCut(seq, null, ['a'], 0)), 'the cut wins over the open start under the playhead').toBe('start b');
    expect(at(currentCut(seq, null, ['x'], 22))).toBe('start x');
    expect(at(currentCut(seq, null, ['x'], 45))).toBe('end x');
    expect(at(currentCut(seq, null, [], 170))).toBe('start b');
    expect(at(currentCut(seq, null, ['l1'], 170)), 'a locked clip cannot be meant').toBe('start b');
    expect(currentCut({ ...seq, tracks: [over] }, null, [], 0)).toBeNull();
  });

  it('means the cut the playhead was put on after something else was selected', () => {
    const clips = [clip('p', 0, 30), clip('q', 30, 30), clip('r', 60, 30), clip('s', 90, 30)];
    const reel = { ...seq, tracks: [makeTrack('video', { role: 'main', clips }), makeTrack('video', { role: 'broll', clips: [clip('t', 60, 10), clip('u', 70, 10)] })] };
    const first = { type: 'transition', clipId: 'q', where: 'start' } as const;
    expect(at(currentCut(reel, first, [], 90, 30))).toBe('start s');
    expect(at(currentCut(reel, first, [], 61, 30)), 'one frame beside it').toBe('start r');
    expect(at(currentCut(reel, first, [], 75, 30)), 'no cut there').toBe('start q');
    expect(at(currentCut(reel, first, [], 90)), 'it stood there when the other one was clicked').toBe('start q');
    expect(at(currentCut(reel, null, ['p'], 90, 0))).toBe('start s');
    expect(at(currentCut(reel, null, ['q'], 60, 0)), 'an end of the selected clip').toBe('start r');
    expect(at(currentCut(reel, first, [], 70, 30)), 'on another track, where the own one has none').toBe('start u');
  });

  it('works between selected clips, or at the start of each when they are apart', () => {
    expect(selectedCuts(seq, ['a', 'b', 'c']).map(at)).toEqual(['start b']);
    expect(selectedCuts(seq, ['x', 'y']).map(at)).toEqual(['start x', 'start y']);
  });
});

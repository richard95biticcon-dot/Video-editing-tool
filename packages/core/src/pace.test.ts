import { describe, expect, it } from 'vitest';
import { makeAsset, makeClip, makeProject, makeSequence, makeTrack } from './defaults';
import { paceOf, rhythmOf, seenAt, shotCuts } from './pace';
import type { Clip, Track } from './types';

const film = (id: string, start: number, duration: number, more: Partial<Clip> = {}): Clip => makeClip('video', { id, start, duration, assetId: 'film', fit: 'cover', ...more });
const files = {
  film: makeAsset({ id: 'film', kind: 'video', name: 'film', duration: 60, width: 1080, height: 1920, fps: 30 }),
  cut: makeAsset({ id: 'cut', kind: 'video', name: 'cut', duration: 20, width: 1080, height: 1920, fps: 30, scenes: [2, 5, 9] }),
  photo: makeAsset({ id: 'photo', kind: 'image', name: 'photo', width: 1000, height: 1000 }),
};
/** From the lowest track to the highest. */
const project = (...tracks: Partial<Track>[]) => {
  const seq = makeSequence({ id: 'seq', width: 1080, height: 1920, fps: 30, tracks: tracks.map((t, i) => makeTrack('video', { id: `t${i}`, ...t })) });
  return { seq, all: makeProject('Test', 'edit', { assets: files, sequences: { seq }, activeSequenceId: 'seq' }) };
};
const cutsOn = (...tracks: Partial<Track>[]): number[] => {
  const { seq, all } = project(...tracks);
  return shotCuts(all, seq);
};
const closer = { id: 'punch-in', duration: 30, strength: 1 };

describe('the cuts that somebody sees', () => {
  it('are where the file or the framing changes, but not where only time was cut out', () => {
    expect(cutsOn({ clips: [film('a', 0, 30), film('b', 30, 30, { sourceIn: 9 }), film('c', 60, 30, { sourceIn: 12, motionLoop: closer }), film('d', 90, 30, { sourceIn: 13, assetId: 'photo', kind: 'image' })] })).toEqual([60, 90]);
    expect(cutsOn({ clips: [film('a', 0, 30), film('b', 30, 30, { sourceIn: 1, transform: { ...film('x', 0, 1).transform, x: 0.2, scale: 1.4 } })] })).toEqual([30]);
  });

  it('are also those inside a file, at the speed it plays', () => {
    expect(cutsOn({ clips: [film('a', 0, 120, { assetId: 'cut', sourceIn: 1, speed: 2 })] })).toEqual([15, 60]);
    // Two pieces of the same file from different shots, and from the same one.
    expect(cutsOn({ clips: [film('a', 0, 30, { assetId: 'cut' }), film('b', 30, 30, { assetId: 'cut', sourceIn: 3 }), film('c', 60, 20, { assetId: 'cut', sourceIn: 4.2 })] })).toEqual([30]);
  });

  it('are those of what lies on top and fills the frame', () => {
    const talk = { clips: [film('a', 0, 60), film('b', 60, 60, { assetId: 'photo', kind: 'image' })] };
    expect(cutsOn(talk, { clips: [film('over', 40, 40, { assetId: 'cut', sourceIn: 5.5 })] })).toEqual([40, 80]);
    const small = { ...film('x', 0, 1).transform, scale: 0.3 };
    expect(cutsOn(talk, { clips: [film('corner', 40, 40, { assetId: 'cut', transform: small })] })).toEqual([60]);
    expect(cutsOn(talk, { hidden: true, clips: [film('over', 40, 40, { assetId: 'cut' })] })).toEqual([60]);
    expect(cutsOn(talk, { clips: [film('light', 40, 40, { assetId: 'cut', blend: 'screen' })] })).toEqual([60]);
  });

  it('counts a gap, and nothing at the ends', () => {
    expect(cutsOn({ clips: [film('a', 0, 30), film('b', 45, 30)] })).toEqual([30, 45]);
    expect(cutsOn({ clips: [] })).toEqual([]);
  });

  it('looks into nested sequences', () => {
    const inner = makeSequence({ id: 'inner', width: 1080, height: 1920, fps: 60, tracks: [makeTrack('video', { clips: [film('a', 0, 60), film('b', 60, 120, { assetId: 'photo', kind: 'image' })] })] });
    const { seq, all } = project({ clips: [film('n', 10, 80, { kind: 'sequence', assetId: undefined as unknown as string, sequenceId: 'inner' })] });
    expect(shotCuts({ ...all, sequences: { ...all.sequences, inner } }, seq)).toEqual([10, 40]);
  });

  it('says what is seen at a frame', () => {
    const { seq, all } = project({ clips: [film('a', 0, 60)] }, { clips: [film('over', 40, 40, { assetId: 'cut', sourceIn: 5.5 })] });
    expect([10, 50, 90].map((frame) => seenAt(all, seq, frame)?.clip.id)).toEqual(['a', 'over', undefined]);
  });
});

describe('pace', () => {
  it('counts shots a minute and says how long they usually are', () => {
    expect(paceOf([1, 2, 10], 20)).toEqual({ shots: 4, perMinute: 12, usual: 4.5 });
    expect(paceOf([], 30)).toEqual({ shots: 1, perMinute: 2, usual: 30 });
    expect(paceOf([], 0).perMinute).toBe(0);
  });
});

describe('rhythm', () => {
  const beats = Array.from({ length: 60 }, (_, i) => 0.2 + i * 0.5);
  it('sees whether cuts keep to every beat, to every second or to every fourth', () => {
    const at = (...numbers: number[]) => numbers.map((n, i) => beats[n]! + (i % 2 ? 0.03 : -0.03));
    expect(rhythmOf(at(2, 5, 6, 9, 14), beats)).toEqual({ on: 5, of: 5, every: 1 });
    expect(rhythmOf(at(2, 6, 8, 14, 18), beats)?.every).toBe(2);
    expect(rhythmOf(at(1, 5, 13, 17), beats)?.every).toBe(4);
  });

  it('does not take chance for rhythm', () => {
    expect(rhythmOf([1.03, 2.9, 4.48, 6.2, 8.44], beats)).toEqual({ on: 1, of: 5, every: null });
    // Beats this close together are hit half of the time without trying.
    const fast = Array.from({ length: 90 }, (_, i) => i * 0.3);
    expect(rhythmOf([0.32, 1.35, 2.42, 3.28, 4.95, 6.02], fast)?.every).toBeNull();
  });

  it('says nothing about too few cuts or beats', () => {
    expect(rhythmOf([1, 2], beats)).toBeNull();
    expect(rhythmOf([1, 2, 3], [])).toBeNull();
  });
});

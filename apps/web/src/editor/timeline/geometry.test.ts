import { makeAsset, makeClip, makeProject, runCommand } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { beatDots, displayTracks, rulerStep, snap, snapPoints } from './geometry';

describe('snapping', () => {
  it('moves the closest edge onto the closest point, and leaves far ones alone', () => {
    expect(snap([100, 150], 7, [0, 110, 300], 5)).toEqual({ delta: 10, at: 110 });
    expect(snap([100, 150], 48, [0, 110, 200], 5)).toEqual({ delta: 50, at: 200 });
    expect(snap([100], 40, [0, 110, 300], 5)).toEqual({ delta: 40, at: null });
    expect(snap([10], -9, [0, 110], 5)).toEqual({ delta: -10, at: 0 });
  });
  it('offers clip edges, markers and beats but never the clip being dragged', () => {
    let project = makeProject('t', 'edit', {});
    project = { ...project, assets: { m: makeAsset({ id: 'm', kind: 'audio', name: 'beat', duration: 10, beats: [0.5, 1, 1.5], role: 'music' }) } };
    project = runCommand(project, 'add_clip', { assetId: 'm', at: 1 }).project;
    project = runCommand(project, 'add_marker', { at: 7 }).project;
    const seq = project.sequences[project.activeSequenceId]!;
    const music = seq.tracks.flatMap((t) => t.clips)[0]!;
    expect(snapPoints(project, seq, new Set(), 33)).toEqual(expect.arrayContaining([0, 30, 33, 45, 60, 75, 210, 330]));
    expect(snapPoints(project, seq, new Set([music.id]), null)).toEqual([0, 210, 330]);
  });
});

describe('the beats on a song', () => {
  const song = makeAsset({ id: 'm', kind: 'audio', name: 'beat', duration: 30, beats: Array.from({ length: 60 }, (_, i) => i * 0.5), repeats: { bar: 4, one: 0, end: 30, fades: 30, places: [] } });
  const clip = makeClip('audio', { id: 'c', start: 90, duration: 300, assetId: 'm', sourceIn: 1 });
  const dots = (ppf: number, asset = song) => beatDots(clip, asset, 30, ppf);

  it('lie where the clip plays them, the beginnings of bars larger', () => {
    const all = dots(1);
    expect(all.slice(0, 4)).toEqual([{ x: 0, one: false }, { x: 15, one: false }, { x: 30, one: true }, { x: 45, one: false }]);
    expect(all.at(-1)).toEqual({ x: 300, one: false });
  });
  it('get fewer where there is no room for all of them, and never lie closer than anybody can tell apart', () => {
    for (const ppf of [2, 0.4, 0.2, 0.1, 0.05]) {
      const all = dots(ppf);
      expect(all.length, `at ${ppf}`).toBeGreaterThan(0);
      for (const [i, { x }] of all.entries()) if (i) expect(x - all[i - 1]!.x).toBeGreaterThanOrEqual(6.9);
    }
    expect(dots(0.2).map((d) => d.x)).toEqual([6, 18, 30, 42, 54]);
  });
  it('claim no bars that nobody knows', () => {
    const { repeats: _, ...plain } = song;
    expect(dots(1, plain).some((d) => d.one)).toBe(false);
    expect(dots(1, { ...plain, beats: [] })).toEqual([]);
  });
});

describe('ruler', () => {
  it('keeps labels apart and ticks aligned at every zoom', () => {
    for (const fps of [24, 25, 29.97, 30, 60]) {
      for (let zoom = 0.5; zoom < 900; zoom *= 1.4) {
        const { major, minor } = rulerStep(zoom, fps);
        expect(major % minor).toBe(0);
        if (major < 3600 * 60) expect((major * zoom) / fps).toBeGreaterThan(70);
      }
    }
  });
});

it('draws the top picture track first and sound last', () => {
  const seq = Object.values(makeProject('t', 'edit').sequences)[0]!;
  expect(displayTracks(seq).map((t) => t.role)).toEqual(['captions', 'overlay', 'broll', 'main', 'voice', 'music', 'sfx']);
  expect(makeClip('text', { id: 'x', start: 0, duration: 1 }).kind).toBe('text');
});

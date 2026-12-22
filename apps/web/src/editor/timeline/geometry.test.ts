import { makeAsset, makeClip, makeProject, runCommand } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { displayTracks, rulerStep, snap, snapPoints } from './geometry';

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

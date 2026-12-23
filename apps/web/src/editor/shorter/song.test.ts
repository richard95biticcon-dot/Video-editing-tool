import { makeAsset, makeClip, makeProject, type Asset, type Clip, type Project, type Range } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { songFor } from './song';

/** Two beats a second: 32 quiet ones, 64 full ones, 16 quiet ones, and full again until the end. */
const DRIVE = [...Array<number>(32).fill(40), ...Array<number>(64).fill(95), ...Array<number>(16).fill(45), ...Array<number>(48).fill(95)];
const song = (fields: Partial<Asset> = {}): Asset => makeAsset({ id: 'ast_song', kind: 'audio', name: 'song.mp3', role: 'music', duration: 80, beats: DRIVE.map((_, i) => i / 2), drive: DRIVE, bpm: 120, ...fields });

function reel(asset = song(), ...clips: Partial<Clip>[]): [Project, Project['sequences'][string]] {
  const project = makeProject('Reel', 'edit');
  project.assets = { ast_song: asset };
  const seq = project.sequences[project.activeSequenceId]!;
  const laid = clips.length ? clips : [{}];
  seq.tracks.find((t) => t.role === 'music')!.clips = laid.map((fields, i) => makeClip('audio', { id: `clp_${i}`, assetId: 'ast_song', name: 'song', start: 0, duration: 900, ...fields }));
  return [project, seq];
}
const range = (start: number, end: number): Range => ({ start, end });

describe('the part of the song for a shorter version', () => {
  it('lets the drums come where the quick shots begin', () => {
    // Two slow shots of the quiet beginning, then shots from where it was full: the drums began at 16 s and have to begin at 8 s.
    expect(songFor(...reel(), [range(0, 4), range(8, 12), range(17, 18), range(20, 24)])).toEqual({ assetId: 'ast_song', by: 8 });
  });

  it('begins with the drums when only quick shots are left', () => {
    expect(songFor(...reel(), [range(18, 24), range(25, 29)])).toEqual({ assetId: 'ast_song', by: 16 });
  });

  it('counts from the place where the song begins in the video, and by whole bars', () => {
    expect(songFor(...reel(song(), { sourceIn: 10.5 }), [range(0, 1.5), range(8, 14)])).toEqual({ assetId: 'ast_song', by: 4 });
  });

  it('stays where it is when that fits, when the music is alike all the way, or when nobody has measured it', () => {
    expect(songFor(...reel(), [range(0, 16), range(20, 24)])).toBeNull();
    expect(songFor(...reel(song({ drive: DRIVE.map(() => 80) })), [range(0, 4), range(20, 24)])).toBeNull();
    const { drive: _none, ...unmeasured } = song();
    expect(songFor(...reel(unmeasured as Asset), [range(20, 24)])).toBeNull();
  });

  it('leaves music alone that was cut, begins later or plays at another speed, and never lets it end before the video', () => {
    const late = [range(18, 24)];
    expect(songFor(...reel(song(), { duration: 300 }, { start: 300, duration: 600, sourceIn: 30 }), late)).toBeNull();
    expect(songFor(...reel(song(), { start: 30 }), late)).toBeNull();
    expect(songFor(...reel(song(), { speed: 1.1 }), late)).toBeNull();
    // From 16 s on it would last only five seconds more.
    expect(songFor(...reel(song({ duration: 21 })), late)).toEqual({ assetId: 'ast_song', by: 14 });
  });
});

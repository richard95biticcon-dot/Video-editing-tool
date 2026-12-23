import { describe, expect, it } from 'vitest';
import { beatFrames, offBeat } from './beats';
import { runCommand } from './commands';
import { makeAsset, makeClip, makeProject, makeSequence, makeTrack } from './defaults';

const beats = Array.from({ length: 40 }, (_, i) => 0.1 + i * 0.5);
const video = (id: string, start: number, duration: number) => makeClip('video', { id, start, duration, assetId: 'film', sourceIn: 5 });
const seq = makeSequence({
  id: 'seq', width: 1080, height: 1920, fps: 30,
  tracks: [
    makeTrack('video', { id: 'main', role: 'main', clips: [video('a', 0, 64), video('b', 64, 50), video('c', 114, 80)] }),
    makeTrack('audio', { id: 'music', role: 'music', clips: [makeClip('audio', { id: 'song', start: 10, duration: 200, assetId: 'song', sourceIn: 0.3, speed: 1.25 })] }),
  ],
});
const project = makeProject('Test', 'edit', {
  assets: { film: makeAsset({ id: 'film', kind: 'video', name: 'film', duration: 60, width: 1920, height: 1080, fps: 30 }), song: makeAsset({ id: 'song', kind: 'audio', name: 'song', duration: 20, beats }) },
  sequences: { seq }, activeSequenceId: 'seq',
});

describe('beats', () => {
  it('finds the beats where the command puts the cuts', () => {
    const cuts = (s: typeof seq) => s.tracks[0]!.clips.slice(1).map((c) => c.start);
    for (const every of [1, 2]) {
      expect(offBeat(cuts(seq), beatFrames(project, seq, every)).some((distance) => distance! > 0)).toBe(true);
      const moved = runCommand(project, 'snap_cuts_to_beat', { trackId: 'main', within: 1.5, every }, { actor: 'human', transcripts: {} }).project.sequences.seq!;
      expect(offBeat(cuts(moved), beatFrames(project, moved, every))).toEqual([0, 0]);
    }
  });

  it('knows nothing without beats', () => {
    expect(offBeat([30], beatFrames({ assets: {} }, seq))).toEqual([null]);
  });
});

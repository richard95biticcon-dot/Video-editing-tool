/** A made-up talk for tests: two cameras and two microphones that ran at different times. */
import { sourceTimeAt } from '../timeline';
import type { Clip, Transcript } from '../types';
import { Editor } from './testing';

/**
 * Two cameras and two microphones of one talk. On the clock of the talk, "left" begins at 10, "right" at 14.02, "anna" at 3.0137 and
 * "ben" at 40.
 */
export const BEGAN = { left: 10, right: 14.02, anna: 3.0137, ben: 40 };
export function film(transcripts: Record<string, Transcript> = {}) {
  const e = new Editor({ transcripts });
  const file = (id: keyof typeof BEGAN, kind: 'video' | 'audio', duration: number) => ({ ...e.project.assets[kind === 'video' ? 'ast_wide' : 'ast_voice']!, id, name: `${id}.${kind === 'video' ? 'mp4' : 'wav'}`, duration });
  e.project = { ...e.project, assets: { ...e.project.assets, left: file('left', 'video', 60), right: file('right', 'video', 60), anna: file('anna', 'audio', 90), ben: file('ben', 'audio', 20) } };
  return e;
}
/** A third camera, which only runs where a test asks for it. */
const WIDE = { wide: 5 };
type Name = keyof typeof BEGAN;
export const offset = (from: Name, to: Name): number => BEGAN[to] - BEGAN[from];
/** The moment of the talk that a clip lets see or hear at a frame. */
export const moment = (e: Editor, clip: Clip, frame: number): number => ({ ...BEGAN, ...WIDE })[clip.assetId as Name] + sourceTimeAt(clip, frame - clip.start, e.seq.fps);
export const clipsOf = (e: Editor, assetId: string): Clip[] => e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.assetId === assetId);

/** Shots of 4 seconds that change between the cameras, heard by both microphones. */
export function cut(e: Editor) {
  const recordings = Object.entries(BEGAN).map(([assetId, at]) => ({ assetId, at, pace: 1 }));
  const shots = Array.from({ length: 6 }, (_, i) => ({ assetId: i % 2 ? 'right' : 'left', start: 30 + 4 * i, end: 34 + 4 * i }));
  return e.run<{ sequenceId: string; shots: number; seconds: number }>('cut_cameras', { recordings, shots, sounds: ['anna', 'ben'] });
}

/** The same talk with the third camera, cut into these shots. */
export function three(shots: readonly { assetId: string; beside?: string[]; start: number; end: number }[], sounds = ['anna']): Editor {
  const e = film();
  e.project = { ...e.project, assets: { ...e.project.assets, wide: { ...e.project.assets.left!, id: 'wide', name: 'wide.mp4' } } };
  const recordings = Object.entries({ ...BEGAN, ...WIDE }).map(([assetId, at]) => ({ assetId, at, pace: 1 }));
  e.run('cut_cameras', { recordings, shots, sounds });
  return e;
}

/** Made-up talks for tests: two cameras and two microphones that ran at different times, and two people in turns before three cameras. */
import { clipEnd, sourceTimeAt } from '../timeline';
import type { Clip, Transcript } from '../types';
import { soundLead } from '../voiceFirst';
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

// ---------------------------------------------------------------------------------------------------------------------
// Two people in turns

export const say = (words: readonly [text: string, start: number, end: number, speaker?: string][]): Transcript =>
  ({ assetId: '', language: 'en', provider: 'test', words: words.map(([text, start, end, speaker]) => ({ text, start, end, ...(speaker ? { speaker } : {}) })) });

/** Tom and Ruth in turns, on a recorder beside a camera for each of them and one for both. All of them began at the same time. */
export const TALK = say([
  ['So', 0.4, 0.7, 'Tom'], ['how', 0.8, 1, 'Tom'], ['was', 1, 1.2, 'Tom'], ['it?', 1.2, 1.6, 'Tom'],
  ['Cold.', 4.4, 5, 'Ruth'], ['Very', 5.4, 5.7, 'Ruth'], ['cold.', 5.7, 6.2, 'Ruth'],
  ['And', 9.4, 9.6, 'Ruth'], ['wet.', 9.6, 10, 'Ruth'],
  ['Why', 13.3, 13.5, 'Tom'], ['go', 13.5, 13.7, 'Tom'], ['then?', 13.7, 14.2, 'Tom'],
]);
export function talk(transcripts: Record<string, Transcript> = { mic: TALK }, extra: Record<string, unknown> = {}) {
  const e = new Editor({ transcripts });
  const file = (id: string, kind: 'video' | 'audio', more = {}) => ({ ...e.project.assets[kind === 'video' ? 'ast_wide' : 'ast_voice']!, id, name: `${id}.${kind === 'video' ? 'mp4' : 'wav'}`, duration: 60, ...more });
  e.project = { ...e.project, assets: { ...e.project.assets, tom: file('tom', 'video'), ruth: file('ruth', 'video'), all: file('all', 'video'), mic: file('mic', 'audio', extra) } };
  const cut = (input: Record<string, unknown> = {}) => e.run('cut_cameras', {
    recordings: ['tom', 'ruth', 'all', 'mic'].map((assetId) => ({ assetId, at: 0 })),
    shots: [['tom', 0, 4], ['ruth', 4, 9], ['all', 9, 13], ['tom', 13, 18]].map(([assetId, start, end]) => ({ assetId, start, end })), sounds: ['mic'], ...input,
  });
  const shots = (): [string, number][] => e.track('main').clips.map((c) => [c.assetId!, c.start]);
  const sounds = (): number[] => e.track('voice').clips.map((c) => c.start);
  const leads = (): number[] => e.track('main').clips.map((c, i, all) => soundLead(e.project, e.seq, all[i - 1] ?? null, c));
  return { e, cut, shots, sounds, leads };
}
/** The second of the talk that the picture shows at a frame of the timeline, to the thousandth. */
export function shown(e: Editor, frame: number): number {
  const clip = e.track('main').clips.find((c) => c.start <= frame && clipEnd(c) > frame)!;
  return Math.round(sourceTimeAt(clip, frame - clip.start, e.seq.fps) * 1000) / 1000;
}

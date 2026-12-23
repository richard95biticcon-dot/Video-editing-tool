/** Reference stills: pictures of the library that shots are compared with and matched to. Most are frames of the project, kept before something was changed. */
import { sequenceDuration } from './timeline';
import type { Asset, ClipKind, Project, Sequence, Still } from './types';

/** The newest first. */
export const stillsOf = ({ assets }: Pick<Project, 'assets'>): Asset[] =>
  Object.values(assets).filter((asset) => asset.kind === 'image' && asset.still).sort((a, b) => b.createdAt - a.createdAt);

/** Where a still was taken. What is there today can be something else, and the sequence can be shorter or gone. */
export function takenAt({ sequences }: Pick<Project, 'sequences'>, { sequenceId, frame }: Still): { seq: Sequence; frame: number } | null {
  const seq = sequences[sequenceId ?? ''];
  return seq && frame !== undefined && frame < sequenceDuration(seq) ? { seq, frame } : null;
}

const OVER: ReadonlySet<ClipKind> = new Set(['text', 'caption', 'shape', 'solid', 'card']);

/** Titles, captions and everything drawn, by clip id. White letters say nothing about the light in the shot below them. */
export const overFootage = ({ sequences }: Pick<Project, 'sequences'>): ReadonlySet<string> =>
  new Set(Object.values(sequences).flatMap((seq) => seq.tracks.flatMap((track) => track.clips.filter((clip) => OVER.has(clip.kind)).map((clip) => clip.id))));

/** What the view of a cut shows and what its keys do, worked out from the project alone. */
import {
  CommandError, clipEnd, exactFps, findClip, framesToSeconds, handles, isKeptClosed, runCommand, shotOfSound, soundLead, soundsOf, soundWithin, type Clip, type Project, type Sequence,
} from '@cutroom/core';
import type { Edit, Focus } from '../../state/project';
import { currentCut, edgeOf, joined, picturesOf, placesOf, sameCut, type Cut } from '../panels/transitions/cuts';

/** Which of the two clips changes. With both, the cut itself moves and everything else stays. Alone, the cut of the picture moves without the sound, or the other way round. */
export type Side = 'both' | 'before' | 'after' | 'alone';
export type Place = Pick<Cut, 'clipId' | 'where'>;
/** What is being trimmed: a cut, or a clip between its two neighbours. */
export type Subject = (Place & { kind: 'cut'; side: Side }) | { kind: 'slip' | 'slide'; clipId: string };

/** One of the two pictures of a cut. */
export interface Shot {
  /** On the timeline. It can lie before the beginning or behind the end, where there is nothing to see. */
  frame: number;
  clip: Clip | null;
  edge: 'end' | 'start';
  /** Whether trimming changes it. */
  moves: boolean;
}
export type Pair = readonly [before: Shot, after: Shot];

const open = (project: Project): Sequence => project.sequences[project.activeSequenceId]!;

export function cutAt(seq: Sequence, { clipId, where }: Place): Cut | null {
  const found = findClip(seq, clipId);
  return found && edgeOf(found.track, found.index, where);
}

/** Whether picture and sound can change at different moments here (J and L cuts). */
export function canPart(project: Project, { track, before, after }: Cut): boolean {
  const seq = open(project);
  // The first shot of a track without gaps would leave a hole.
  if (!before && isKeptClosed(seq, track)) return false;
  const clips = [before, after].filter((clip) => clip !== null);
  return clips.some((clip) => (track.kind === 'audio' ? shotOfSound(seq, project.assets, clip) : soundWithin(clip, project.assets) || soundsOf(seq, project.assets, clip).length > 0));
}

export function sidesOf(project: Project, cut: Cut): Side[] {
  const sides: Side[] = joined(cut) ? ['both', 'before', 'after'] : [cut.before ? 'before' : 'after'];
  return canPart(project, cut) ? [...sides, 'alone'] : sides;
}

/** How many frames the sound changes before the picture at a cut. Below 0 it changes after it. */
export function leadAt(project: Project, { track, before, after }: Cut): number {
  if (!before || !after) return 0;
  const seq = open(project);
  const [first, next] = track.kind === 'audio' ? [shotOfSound(seq, project.assets, before), shotOfSound(seq, project.assets, after)] : [before, after];
  return first && next && clipEnd(first) === next.start ? soundLead(seq, project.assets, first, next) : 0;
}

const pairOf = ({ at, before, after }: Cut, left: boolean, right: boolean): Pair => [{ frame: at - 1, clip: before, edge: 'end', moves: left && before !== null }, { frame: at, clip: after, edge: 'start', moves: right && after !== null }];

/** The two pictures of a cut, or the four around a clip that is slipped or slid. */
export function pairsOf(seq: Sequence, subject: Subject): Pair[] {
  if (subject.kind === 'cut') {
    const cut = cutAt(seq, subject);
    return cut ? [pairOf(cut, subject.side !== 'after', subject.side !== 'before')] : [];
  }
  const [start, end] = [cutAt(seq, { ...subject, where: 'start' }), cutAt(seq, { ...subject, where: 'end' })];
  const own = subject.kind === 'slip';
  return start && end ? [pairOf(start, !own, own), pairOf(end, own, !own)] : [];
}

/** How many frames further into its file an edge is now. */
export function moved(then: Clip, now: Clip, edge: Shot['edge'], fps: number): number {
  if (now.duration === then.duration) return Math.round(((now.sourceIn - then.sourceIn) * exactFps(fps)) / (now.speed || 1));
  return edge === 'end' ? now.duration - then.duration : then.duration - now.duration;
}

/** Seconds a file still has beyond an edge. Null for what never runs out. */
export function spare(project: Project, clip: Clip, edge: Shot['edge']): number | null {
  const { fps } = open(project);
  const frames = handles(clip, clip.assetId ? project.assets[clip.assetId] : undefined, fps)[edge === 'end' ? 'tail' : 'head'];
  return Number.isFinite(frames) ? framesToSeconds(frames, fps) : null;
}

/** The same project without the transitions at these cuts. In the middle of a dissolve both pictures would be the same mixture. */
export function bare(project: Project, pairs: readonly Pair[]): Project {
  const [outs, ins] = [0, 1].map((i) => new Set(pairs.flatMap((pair) => pair[i]!.clip?.id ?? []))) as [Set<string>, Set<string>];
  const strip = (clip: Clip): Clip => {
    if (!(clip.transitionOut && outs.has(clip.id)) && !(clip.transitionIn && ins.has(clip.id))) return clip;
    const { transitionIn, transitionOut, ...rest } = clip;
    return { ...rest, ...(transitionIn && !ins.has(clip.id) ? { transitionIn } : {}), ...(transitionOut && !outs.has(clip.id) ? { transitionOut } : {}) };
  };
  const seq = open(project);
  const tracks = seq.tracks.map((track) => {
    const clips = track.clips.map(strip);
    return clips.some((clip, i) => clip !== track.clips[i]) ? { ...track, clips } : track;
  });
  return tracks.some((track, i) => track !== seq.tracks[i]) ? { ...project, sequences: { ...project.sequences, [seq.id]: { ...seq, tracks } } } : project;
}

/** The edit that moves a cut. Where two clips touch, the rest goes along with one of them, because a hole would open or the way would be blocked. */
export function trimEdit(cut: Cut, side: Side, frames: number, fps: number, follow: boolean): Edit {
  const by = framesToSeconds(frames, fps);
  const alone = side === 'alone' ? { alone: true } : {};
  if (side === 'both' || (side === 'alone' && joined(cut))) return { name: 'roll_edit', input: { clipId: cut.after!.id, by, ...alone } };
  const ripple = side !== 'alone' && (joined(cut) || follow) ? 'all' : 'none';
  const end = side === 'before' || (side === 'alone' && !!cut.before);
  return { name: 'trim_clip', input: end ? { clipId: cut.before!.id, endBy: by, ripple, ...alone } : { clipId: cut.after!.id, startBy: by, ripple, ...alone } };
}

/** The project with the cut moved, on a copy. Null when it cannot be moved. */
export function tried(project: Project, place: Place, side: Side, frames: number, follow: boolean): Project | null {
  const seq = open(project);
  const cut = cutAt(seq, place);
  if (!cut || !sidesOf(project, cut).includes(side)) return null;
  if (!frames) return project;
  const { name, input } = trimEdit(cut, side, frames, seq.fps, follow);
  try {
    return runCommand(project, name, input).project;
  } catch (error) {
    if (error instanceof CommandError) return null;
    throw error;
  }
}

/** What is played while somebody looks for the place of a cut with J and L. */
export interface Course {
  /** With the cut out of the way, so that a clip runs on beyond it. */
  project: Project;
  /** Which of the two that is. */
  runs: 'before' | 'after';
  from: number;
  /** Between these frames the cut can be put. */
  first: number;
  last: number;
  /** How far the cut moves when it stops here. What was seen last stays in the video. */
  by: (frame: number) => number;
}

/** Stills and titles would go on for ever, and nobody looks further than this. Seconds. */
const FAR = 60;

/** Forwards the clip before the cut runs on, backwards one sees what came before the other. Where only one of them changes it is always that one. Null when nothing is left there. */
export function courseOf(project: Project, place: Place, side: Side, direction: 1 | -1, follow: boolean): Course | null {
  const seq = open(project);
  const cut = cutAt(seq, place);
  if (!cut || !sidesOf(project, cut).includes(side)) return null;
  const runs = side === 'before' || side === 'after' ? side : !joined(cut) ? (cut.before ? 'before' : 'after') : direction > 0 ? 'before' : 'after';
  const clip = cut[runs]!;
  const farthest = (way: 1 | -1) => {
    // Something always stays of the clip itself.
    const frames = Math.min(Math.round(FAR * exactFps(seq.fps)), way === (runs === 'before' ? -1 : 1) ? clip.duration - 1 : Infinity);
    const moves = tried(project, place, side, way * frames, follow) ?? project;
    return { moves, by: moved(clip, findClip(open(moves), clip.id)!.clip, runs === 'before' ? 'end' : 'start', seq.fps) };
  };
  const [back, on] = [farthest(-1), farthest(1)];
  if (direction > 0 ? on.by <= 0 : back.by >= 0) return null;
  const longer = runs === 'before' ? on.moves : back.moves;
  const there = cutAt(open(longer), place)!;
  // Stopped on this picture, everything would stay as it is.
  const still = runs === 'before' ? cut.at - 1 : there.after!.start - back.by;
  const next = runs === 'before' ? Math.max(0, direction) : Math.min(0, direction);
  return { project: bare(longer, [pairOf(there, true, true)]), runs, from: still + next, first: still + back.by, last: still + on.by, by: (frame) => frame - still };
}

/** What the pictures show: the project as it would be with the cut moved, without the transitions there. */
export function picturesAt(project: Project, subject: Subject, by: number, follow: boolean): { project: Project; pairs: Pair[] } {
  const would = (by && subject.kind === 'cut' && tried(project, subject, subject.side, by, follow)) || project;
  const pairs = pairsOf(open(would), subject);
  return { project: bare(would, pairs), pairs };
}

/** The cut before or after this one on the same track. The two ends of a track count too. */
export function neighbour(seq: Sequence, place: Place, step: 1 | -1): Cut | null {
  const cut = cutAt(seq, place);
  if (!cut) return null;
  const places = placesOf(cut.track);
  return places[places.findIndex((other) => sameCut(other, cut)) + step] ?? null;
}

/** The cut a person means. Sounds and captions have cuts too, but only the ones of a selected clip are meant. */
export function cutMeant(seq: Sequence, focus: Focus, selection: string[], frame: number, since = frame): Cut | null {
  const nearest = (cuts: Cut[]): Cut | null => cuts.toSorted((a, b) => Math.abs(a.at - frame) - Math.abs(b.at - frame))[0] ?? null;
  const pictures = picturesOf(seq);
  const chosen = selection.map((id) => findClip(seq, id)).find((found) => found !== null);
  if (chosen && !pictures.includes(chosen.track)) {
    const ends = (['start', 'end'] as const).map((where) => edgeOf(chosen.track, chosen.index, where));
    return nearest(ends.some(joined) ? ends.filter(joined) : ends);
  }
  return currentCut(seq, focus, selection, frame, since) ?? nearest(pictures.flatMap(placesOf));
}

// ---------------------------------------------------------------------------------------------------------------------

export interface Size {
  width: number;
  height: number;
}
/** Between the two pictures of a cut, and between two cuts. */
export const SEAM = 4;
export const GAP = 20;

/** The largest size at which all pictures fit: the cuts beside each other or one above the other. `line` is what is written under a picture. */
export function arrange(room: Size, aspect: number, pairs: number, line: number): Size & { stacked: boolean } {
  const fit = (across: number, down: number): Size => {
    const height = Math.min((room.height - (down - 1) * GAP) / down - line, (room.width - (across - 1) * GAP - across * SEAM) / (2 * across) / aspect);
    return { width: Math.max(0, Math.floor(height * aspect)), height: Math.max(0, Math.floor(height)) };
  };
  const [beside, stacked] = [fit(pairs, 1), fit(1, pairs)];
  return stacked.height > beside.height ? { ...stacked, stacked: true } : { ...beside, stacked: false };
}

/** "+12 frames". A real minus sign, because it stands beside figures. */
export const inFrames = (frames: number): string => `${frames > 0 ? '+' : frames < 0 ? '−' : ''}${Math.abs(frames)} ${Math.abs(frames) === 1 ? 'frame' : 'frames'}`;

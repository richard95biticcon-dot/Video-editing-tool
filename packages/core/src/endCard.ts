/**
 * The card at the end of a video: logo, offer, button, address. It is the last shot with what lies on it, or it lies on tracks of its own, behind the
 * last shot or over the end of it. See commands/endCard.ts for putting it into other videos.
 */
import { mainTrack } from './closed';
import { hasFootage, isGraphic } from './covers';
import { creditLines } from './credits';
import { showArt } from './episode';
import { RINGS_OUT } from './musicFit';
import { isButton, stretch } from './stage';
import { isLogo } from './standing';
import { exactFps } from './time';
import { clipEnd, handles, holdsSequence, sourceSpan, type ClipLocation } from './timeline';
import { isWordless, speechInSource } from './transcripts';
import type { Transcripts } from './commands/define';
import type { Clip, Project, Sequence, Track } from './types';

type Media = Pick<Project, 'assets' | 'sequences' | 'brand'>;

export interface EndCard {
  /** What it stands on when that is a shot of its own, the last of the main track. One that was cut is there several times. */
  ground: Clip[];
  /** All else that is seen of it, from the lowest track up. */
  parts: ClipLocation[];
  /** What is heard of it, such as the whoosh with which it comes. */
  sounds: ClipLocation[];
  /** Where the film before it is over. A card can come in over the last of it. */
  seam: number;
  end: number;
}

/** A title that is there for less than this after the last shot was only not cut off. Seconds, as everything here. */
const LEAST = 0.5;
/** A card behind the last shot comes in over the end of it, but no earlier than this. */
const LEAD = 2;
/** What lies over the last shot for longer than this belongs to that. */
const LONGEST = 15;
/** Things that come in one after the other on the same card. */
const [ONE_BY_ONE, WITH_THE_SHOT] = [1, 1];
/** The sound of a card sets in this much before it. */
const AHEAD = 0.5;

/** What people call the file of a finished card. */
const CALLED = /(^|[^a-z])(end ?(card|slate|screen|frame|tag)|outro|closing ?(card|slate|screen|frame)|sign ?off|cta ?(card|screen|frame))([^a-z]|$)/i;
const called = (name: string): boolean => CALLED.test(name.replace(/[-_.]+/g, ' '));

const lanes = (seq: Sequence): ClipLocation[] =>
  seq.tracks.flatMap((track) => (track.kind === 'video' && !track.hidden && !track.captionStyle && track.role !== 'main' && track.role !== 'captions' ? track.clips.map((clip, index) => ({ track, clip, index })) : []));

const isFilm = (project: Media, { kind, sequenceId }: Clip): boolean => kind === 'video' || (kind === 'sequence' && !!project.sequences[sequenceId ?? ''] && hasFootage(project, project.sequences[sequenceId!]!));

/** Whether somebody is heard in a film. One that nobody has listened to yet may well be somebody talking. */
function speaks(project: Media, clip: Clip, fps: number, transcripts: Transcripts): boolean {
  const asset = project.assets[clip.assetId ?? ''];
  if (clip.kind === 'sequence') return true;
  if (!asset?.hasAudio || clip.audio.muted || isWordless(asset, transcripts)) return false;
  const [from, to] = [clip.sourceIn, clip.sourceIn + sourceSpan(clip, fps)];
  return speechInSource(asset, transcripts)?.some((s) => s.end > from + 0.1 && s.start < to - 0.1) ?? true;
}

/** With everything that belongs to it by a link or as a group. */
function withOthers(found: readonly ClipLocation[], all: readonly ClipLocation[]): ClipLocation[] {
  const ties = new Set(found.flatMap(({ clip }) => [clip.linkId, clip.groupId]).filter((id) => id !== undefined));
  const ids = new Set(found.map(({ clip }) => clip.id));
  return all.filter(({ clip }) => ids.has(clip.id) || ties.has(clip.linkId ?? '') || ties.has(clip.groupId ?? ''));
}

/**
 * The end card of a timeline, or null when it ends with an ordinary shot. `like`: files that are known to be one. With `whatever` the last shot counts as one,
 * whatever it is.
 */
export function endCardOf(project: Media, seq: Sequence, { transcripts = {}, like, whatever = false }: { transcripts?: Transcripts; like?: ReadonlySet<string>; whatever?: boolean } = {}): EndCard | null {
  const main = mainTrack(seq);
  const last = main?.clips.at(-1);
  if (!main || !last) return null;
  const rate = exactFps(seq.fps);
  const seam = clipEnd(last);
  const art = showArt(project)?.id;
  const known = (clip: Clip) => !!clip.assetId && (like?.has(clip.assetId) || called(project.assets[clip.assetId]?.name ?? ''));
  /** Only a card ends with one of these. */
  const isMark = (clip: Clip) => isLogo(clip, project) || (art !== undefined && clip.assetId === art) || isButton(clip) || (clip.beat === 'cta' && isGraphic(project, clip));
  const names = creditLines(project);
  const over = lanes(seq).filter(({ clip }) => !clip.ofFilm && !names(clip));

  const cardOf = (ground: Clip[], found: readonly ClipLocation[], from: number): EndCard => {
    const parts = withOthers(found, over).filter(({ clip }) => clip.start >= from - LONGEST * rate);
    const [start, end] = [Math.min(from, ...parts.map(({ clip }) => clip.start)), Math.max(from, ...ground.map(clipEnd), ...parts.map(({ clip }) => clipEnd(clip)))];
    const ties = new Set([...ground, ...parts.map((p) => p.clip)].flatMap((c) => [c.linkId, c.groupId]).filter((id) => id !== undefined));
    // Where the film goes on below it, whatever sets in later belongs to that.
    const until = end > from ? end : start + AHEAD * rate;
    const heard = ({ role }: Track, clip: Clip) => ties.has(clip.linkId ?? '') || ties.has(clip.groupId ?? '') || (role !== 'voice' && role !== 'music' && !clip.linkId && !clip.ofFilm && clip.start >= start - AHEAD * rate && clip.start < until);
    return { ground, parts, sounds: seq.tracks.flatMap((track) => (track.kind === 'audio' ? track.clips.flatMap((clip, index) => (heard(track, clip) ? [{ track, clip, index }] : [])) : [])), seam: from, end };
  };

  const behind = over.filter(({ clip }) => clipEnd(clip) >= seam + LEAST * rate && clip.start >= seam - LEAD * rate);
  if (behind.length) {
    const start = Math.min(...behind.map(({ clip }) => clip.start));
    const all = over.filter(({ clip }) => clip.start >= start && clipEnd(clip) > seam);
    return whatever || all.some(({ clip }) => isMark(clip) || known(clip) || isGraphic(project, clip)) ? cardOf([], all, seam) : null;
  }

  const [from] = stretch(main.clips, last);
  const ground = main.clips.filter((c) => c.start >= from);
  const on = over.filter(({ clip }) => clip.start >= from - ONE_BY_ONE * rate && Math.min(clipEnd(clip), seam) - Math.max(clip.start, from) >= clip.duration / 2);
  // One that is there from the beginning belongs to the whole video.
  const marks = over.filter(({ clip }) => isMark(clip) && clip.start >= Math.max(LEAST, seam / rate - LONGEST) * rate && clipEnd(clip) >= seam - LEAST * rate);
  const own = !isFilm(project, last);
  if (!last.ofFilm && (own || known(last) || (whatever && !marks.length))) {
    const tells = whatever || known(last) || marks.length > 0 || last.kind === 'sequence' || (last.kind === 'solid' && on.length > 0);
    return tells ? cardOf(ground, on, from) : null;
  }
  if (!marks.length) return null;
  // What is written over somebody who speaks there is the card, and not what that person says.
  const first = Math.min(...marks.map(({ clip }) => clip.start));
  if (first <= from + WITH_THE_SHOT * rate && !ground.some((c) => c.ofFilm || speaks(project, c, seq.fps, transcripts))) return cardOf(ground, on, from);
  return cardOf([], over.filter(({ clip }) => clip.start >= first - ONE_BY_ONE * rate && clipEnd(clip) >= seam - LEAST * rate), seam);
}

export const endCardClips = ({ ground, parts, sounds }: EndCard): Clip[] => [...ground, ...parts.map((p) => p.clip), ...sounds.map((s) => s.clip)];

/** The last clip of music that plays into the card and is over before that is, because its file is. */
export function musicShort({ assets }: Pick<Project, 'assets'>, seq: Sequence, { seam, end }: Pick<EndCard, 'seam' | 'end'>): ClipLocation | null {
  const lasts = seq.tracks.flatMap((track) => (track.role === 'music' && !track.muted && track.clips.length ? [{ track, clip: track.clips.at(-1)!, index: track.clips.length - 1 }] : []));
  const last = lasts.toSorted((a, b) => clipEnd(a.clip) - clipEnd(b.clip)).at(-1);
  if (!last || clipEnd(last.clip) <= seam || end - clipEnd(last.clip) <= RINGS_OUT * exactFps(seq.fps)) return null;
  return handles(last.clip, assets[last.clip.assetId ?? ''], seq.fps).tail < 1 ? last : null;
}

/** The files that a card stands on, by which it is found in other videos. */
export const endCardFiles = ({ ground, parts }: EndCard): Set<string> => new Set((ground.length ? ground : parts.slice(0, 1).map((p) => p.clip)).flatMap((c) => c.assetId ?? []));

export interface EndCardPlace {
  /** The card that goes. Without one the new card comes after the last shot. */
  old: EndCard | null;
  /** Why this one has to stay as it is. */
  why: string | null;
}

/** What becomes of a timeline that is to end with the card of another one. `instead`: its last shot goes, although nothing says that it is a card. */
export function endCardPlace(project: Media, from: Sequence, card: EndCard, seq: Sequence, { canEdit = (track) => !track.locked, instead = false, ...how }: { transcripts?: Transcripts; canEdit?: (track: Track) => boolean; instead?: boolean } = {}): EndCardPlace {
  const main = mainTrack(seq);
  const no = (why: string): EndCardPlace => ({ old: null, why });
  if (!main?.clips.length) return no('It has no shots yet.');
  const nested = new Set(endCardClips(card).flatMap((c) => c.sequenceId ?? []));
  if ([...nested].some((id) => id === seq.id || (project.sequences[id] && holdsSequence(project, project.sequences[id], seq.id)))) return no('It is shown on the card itself.');
  const old = endCardOf(project, seq, { ...how, like: endCardFiles(card), whatever: instead });
  if (old?.ground.length === main.clips.length) return no(instead ? 'It has only this one shot.' : 'It is nothing but an end card.');
  if (!old?.parts.length && from.language !== seq.language) return no('It is in another language, and has no end card whose words could stay.');
  const [rate, end] = [exactFps(seq.fps), clipEnd(main.clips.at(-1)!)];
  if (!old && lanes(seq).some(({ clip }) => clip.start >= end - LEAD * rate && clipEnd(clip) >= end + LEAST * rate)) return no('Its picture ends on another track than the main one.');
  const shut = seq.tracks.find((t) => !canEdit(t) && ((t.id === main.id && (card.ground.length || old?.ground.length)) || [...(old?.parts ?? []), ...(old?.sounds ?? [])].some((p) => p.track.id === t.id)));
  return shut ? no(`Its track "${shut.name}" is ${shut.locked ? 'locked' : 'protected from AI edits'}.`) : { old, why: null };
}

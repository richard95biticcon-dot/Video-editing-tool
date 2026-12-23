/**
 * Nobody cuts a sentence short because of a picture. When a shot goes or gets shorter while a voice on a track of its own is still speaking over it,
 * the main track keeps that time and a shot beside it fills it. So every later line stays with the picture it belongs to.
 */
import { footageOf, mainTrack, overGap, sameClip, sameTiming, whereNow, withPartner, type Footage } from './closed';
import { clipEnd, handles, trimHead, trimTail } from './timeline';
import type { Asset, Clip, Sequence, Track } from './types';

/** Quiet between two lines is kept up to this much when they come closer. Seconds. */
const BREATH = 0.35;
/** What belongs to a shot may reach over its edge by this much: a fraction of itself, and seconds at most. */
const OVER = { share: 0.12, seconds: 0.5 };

const shared = (a: Pick<Clip, 'start' | 'duration'>, start: number, end: number): number => Math.max(0, Math.min(clipEnd(a), end) - Math.max(a.start, start));

/** Whether a clip lies over these stretches of the main track and, but for a moment, over nothing else. */
export function belongsTo(clip: Pick<Clip, 'start' | 'duration'>, stretches: readonly (readonly [start: number, end: number])[], fps: number): boolean {
  const over = stretches.reduce((sum, [start, end]) => sum + shared(clip, start, end), 0);
  return over > 0 && clip.duration - over <= Math.min(OVER.seconds * fps, OVER.share * clip.duration);
}

export interface Wait {
  assets: Readonly<Record<string, Asset>>;
  canEdit: (track: Track) => boolean;
  /** Whether a shot can be heard talking, so that more of it would say something nobody asked for. */
  talks: (clip: Clip) => boolean;
}

export interface Waited {
  /** The first frame of every line. */
  places: Map<string, number>;
  /** The names of the shots that fill the time. */
  filled: string[];
  /** Frames for which there is nothing to see. */
  empty: number;
}

/** Where a line begins when only its picture counts. Null when nothing is left of what it was said over. */
function wish(line: Clip, film: Footage): number | null {
  const by = withPartner(line, film);
  if (by !== undefined) return line.start + by;
  const { was, now, known, fps } = film;
  const last = was.at(-1)!;
  if (line.start >= clipEnd(last)) return line.start + Math.max(0, ...now.map(clipEnd)) - clipEnd(last);
  const below = was.filter((c) => c.start < clipEnd(line) && clipEnd(c) > line.start);
  if (!below.length) return line.start + (film.gaps ? overGap(line, film) : 0);
  const here = (clip: Clip) => now.find((c) => c.id === clip.id);
  const gone = below.filter((c) => !here(c));
  if (gone.length && belongsTo(line, gone.map((c) => [c.start, clipEnd(c)]), fps)) return null;
  const first = below[0]!;
  const own = here(first);
  if (own) {
    const frame = Math.max(first.start, line.start);
    // Its shot still stands there when the moment it began at was cut off, and it begins as long after the cut as it did.
    return line.start + ((whereNow(first, frame, now, known, fps) ?? frame + own.start - first.start) - frame);
  }
  const next = below.find(here);
  const after = line.start - first.start;
  return next ? here(next)!.start + (after > 0 && after <= BREATH * fps ? after : 0) : null;
}

/** Whether an edit took something off the end of a clip. Of a still nobody can tell which end it was. */
function cutAtEnd(clip: Clip, { was }: Footage): boolean {
  const before = was.find((c) => c.id === clip.id);
  return !!before && before.duration > clip.duration && (clip.kind !== 'video' || Math.abs(before.sourceIn - clip.sourceIn) < 1e-3);
}

/**
 * Lets the main track wait for the voice after an edit. `before` is the sequence as it was. Null when no line is in the way of another one, or when the
 * edit has placed lines by itself.
 */
export function waitForVoice(seq: Sequence, before: Sequence, { assets, canEdit, talks }: Wait): Waited | null {
  const [main, was] = [mainTrack(seq), mainTrack(before)];
  if (!main?.clips.length || !was?.clips.length || !canEdit(main)) return null;
  const film = footageOf(before, main.clips.map((c) => ({ ...c })), !seq.closedUp);
  if (sameTiming(film.now, film.was)) return null;
  const { fps } = seq;
  const lines: { clip: Clip; at: number }[] = [];
  for (const track of seq.tracks) {
    if (track.role !== 'voice' || track.muted || !canEdit(track)) continue;
    const old = new Map(before.tracks.find((t) => t.id === track.id)?.clips.map((c) => [c.id, c]));
    for (const clip of track.clips) {
      const own = old.get(clip.id);
      if (!own || !sameClip(own, clip)) return null;
      const at = clip.enabled ? wish(own, film) : null;
      if (at !== null) lines.push({ clip: { ...own }, at });
    }
  }
  if (lines.length < 2) return null;
  lines.sort((a, b) => a.at - b.at || a.clip.start - b.clip.start);

  const waited: Waited = { places: new Map(), filled: [], empty: 0 };
  /** Makes room before a shot and fills it. Returns the frames the main track waits. */
  const wait = (index: number, by: number): number => {
    const [left, right] = [main.clips[index - 1], main.clips[index]!];
    const touching = left && clipEnd(left) === right.start ? left : undefined;
    for (const clip of main.clips.slice(index)) clip.start += by;
    let hole = by;
    const fill = (clip: Clip | undefined, side: 'head' | 'tail') => {
      if (!clip || !hole || talks(clip)) return;
      const frames = Math.min(hole, handles(clip, assets[clip.assetId ?? ''], fps)[side]);
      if (frames <= 0) return;
      const { start } = clip;
      if (side === 'tail') trimTail(clip, frames, fps);
      else trimHead(clip, -frames, fps);
      // Of the shot before, more is shown at its beginning, and it ends later for it.
      if (side === 'head' && clip === touching) clip.start = start;
      hole -= frames;
      if (!waited.filled.includes(clip.name)) waited.filled.push(clip.name);
    };
    // Whoever made a shot shorter wants the next one sooner. An empty card, which waits for what stands on it, is no use for that.
    const sooner = !!touching && cutAtEnd(touching, film);
    if (sooner && right.kind !== 'solid') fill(right, 'head');
    fill(touching, 'tail');
    if (!sooner) fill(touching, 'head');
    if (!sooner && right.kind !== 'solid') fill(right, 'head');
    if (hole && seq.closedUp) {
      for (const clip of main.clips.slice(index)) clip.start -= hole;
      return by - hole;
    }
    waited.empty += hole;
    return by;
  };

  let late = 0;
  let previous: { clip: Clip; at: number } | null = null;
  for (const line of lines) {
    let at = line.at + late;
    if (previous) {
      const quiet = line.clip.start - clipEnd(previous.clip);
      const least = previous.at + previous.clip.duration + (previous.clip.start <= line.clip.start ? Math.min(quiet, Math.round(BREATH * fps)) : 0);
      if (at < least - 1) {
        const index = main.clips.findIndex((c) => clipEnd(c) > at);
        // Two lines over one shot only follow each other. It is the next shot that waits.
        if (index >= 0 && main.clips[index]!.start > previous.at) late += wait(index, least - at);
        at = Math.max(least, line.at + late);
      }
    }
    waited.places.set(line.clip.id, at);
    if (!previous || at + line.clip.duration > previous.at + previous.clip.duration) previous = { clip: line.clip, at };
  }
  return waited;
}

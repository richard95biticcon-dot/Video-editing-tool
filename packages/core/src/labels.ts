/**
 * Labels with the name of a person: what is written on them, and where they stand. That is the lower third of the picture with that person in it, at one
 * height for all of them and beginning at the same edge, so that the next one is known for what it is.
 */
import { captionWish, clearHeight, putCaptions } from './captionSeat';
import { COVERS_MORE, momentsOf, takenBy, type Wanted } from './clearPlace';
import type { Transcripts } from './commands/define';
import type { Box } from './layout';
import { areaFor, captionHeight } from './safe';
import { captionsOf } from './seams';
import { personNamed, sameName } from './speakers';
import { AIR, AWAY, covering, SEEN, type Moment } from './standing';
import { clipEnd } from './timeline';
import type { Clip, Person, Project, Sequence } from './types';
import { shownAt } from './who';

export const labelText = ({ name, about }: Pick<Person, 'name' | 'about'>): string => `*${name}*${about ? `\n${about}` : ''}`;
export const firstLine = (text: string): string => text.split('\n')[0]!.replace(/\*/g, '');
const namedOn = (project: Pick<Project, 'people'>, { text }: Clip): Person | undefined => text && personNamed(project, firstLine(text.text));

/** Between a label and the edge of the frame, and that of a picture that is only a part of it. Fractions of the frame. */
const [SIDE, INSIDE] = [0.05, 0.025];
/** The lower edge of a label where nothing is in the way, as a fraction of the frame. */
const LOWER = 0.853;
/** A better height for one label alone, and lower captions for all of them, have to be worth it. */
const WORTH_IT = 0.005;
const STEPS = 200;

export interface Label {
  clip: Clip;
  /** The picture with the person in it, in pixels of the frame. Left out, all of the frame. */
  window?: Box;
  /** They sit at the right of the others in that picture. */
  right?: boolean;
}

/** Those of the clips that name somebody, each with the picture it belongs on. */
export function labelsAmong(project: Project, seq: Sequence, transcripts: Transcripts, clips: readonly Clip[]): Label[] {
  const shown = shownAt(project, seq, transcripts);
  return clips.flatMap((clip): Label[] => {
    const person = namedOn(project, clip);
    if (!person) return [];
    const faces = shown(clip.start + Math.floor(clip.duration / 2));
    const own = faces.find(({ name }) => name && sameName(name, person.name));
    if (!own) return [{ clip }];
    const beside = faces.filter((f) => f !== own && f.window === own.window);
    return [{ clip, window: own.window, right: beside.length > 0 && own.x > beside.reduce((sum, { x }) => sum + x, 0) / beside.length }];
  });
}

/** Where a label can stand, in pixels of the frame. `lowest` and `highest` are for its lower edge. */
interface Seat extends Wanted {
  clip: Clip;
  /** Where its middle is now. */
  at: { x: number; y: number };
  lowest: number;
  highest: number;
}

function seatOf(project: Project, seq: Sequence, { clip, window, right }: Label): Seat[] {
  const taken = takenBy(project, seq, clip);
  if (!taken) return [];
  const { start, duration, cx: x, y, width, height } = taken;
  const area = areaFor(project, seq);
  const { cx, cy, width: wide, height: tall } = window ?? { cx: seq.width / 2, cy: seq.height / 2, width: seq.width, height: seq.height };
  const edge = (side: 'left' | 'right' | 'top' | 'bottom', of: number) => Math.max(area?.[side] ?? 0, SIDE) * of;
  const from = Math.max(edge('left', seq.width), cx - wide / 2 + INSIDE * seq.width) + width / 2;
  const to = Math.min(seq.width - edge('right', seq.width), cx + wide / 2 - INSIDE * seq.width) - width / 2;
  const highest = Math.max(edge('top', seq.height), cy - tall / 2 + INSIDE * seq.height) + height;
  const lowest = Math.max(highest, Math.min(seq.height - edge('bottom', seq.height), cy + tall / 2 - INSIDE * seq.height));
  return [{ clip, start, duration, width, height, at: { x, y: (0.5 + y) * seq.height }, cx: from > to ? (from + to) / 2 : right ? to : from, lowest, highest }];
}

/** The lower edge that each of them gets, and how badly they stand there, all in all. */
function heights(project: Project, seq: Sequence, seats: readonly Seat[], wish: number, except: ReadonlySet<string>): { bottoms: number[]; cost: number } {
  const moments = seats.map((seat): Moment[] => momentsOf(project, seq, seat, except, [...SEEN, 'hair', 'chin']));
  const wished = seats.map(({ lowest, highest }) => Math.max(highest, Math.min(lowest, wish)));
  const covers = (i: number, bottom: number) => covering(moments[i]!, seats[i]!.cx, bottom - seats[i]!.height / 2);
  const away = (i: number, bottom: number) => (AWAY * Math.abs(bottom - wished[i]!)) / seq.height;
  const best = (of: readonly number[]): number => {
    const cost = (bottom: number) => of.reduce((sum, i) => sum + covers(i, bottom) + away(i, bottom), 0);
    const [from, to] = [Math.max(...of.map((i) => seats[i]!.highest)), Math.min(...of.map((i) => seats[i]!.lowest))];
    const tried = [Math.min(...of.map((i) => wished[i]!)), ...Array.from({ length: Math.max(0, Math.floor(((to - from) / seq.height) * STEPS)) + 1 }, (_, k) => from + (k * seq.height) / STEPS)];
    return tried.reduce((good, bottom) => (cost(bottom) < cost(good) - 1e-6 ? bottom : good));
  };
  // Labels on pictures that end higher up are on their own.
  const level = seats.flatMap(({ lowest, highest }, i) => (Math.max(...wished) <= lowest && Math.max(...wished) >= highest ? [i] : []));
  const shared = level.length ? best(level) : 0;
  const bottoms = seats.map((_, i) => {
    const own = best([i]);
    return level.includes(i) && covers(i, shared) <= covers(i, own) + COVERS_MORE ? shared : own;
  });
  return { bottoms, cost: bottoms.reduce((sum, bottom, i) => sum + covers(i, bottom) + away(i, bottom), 0) / seats.length };
}

/**
 * Gives labels their place, above the captions. Where those leave no room below the chin, as in upright video, they go down as far as the apps let them,
 * unless somebody has put them where they are. Labels that are on the timeline already say at which height the others stand.
 */
export function seatLabels(project: Project, seq: Sequence, labels: readonly Label[]): void {
  const seats = labels.flatMap((label) => seatOf(project, seq, label));
  if (!seats.length) return;
  const there = seq.tracks.flatMap((t) => t.clips.filter((c) => namedOn(project, c) && !labels.some(({ clip }) => clip.id === c.id)));
  const known = there.flatMap((clip) => takenBy(project, seq, clip) ?? []).find(({ y }) => y > 0);
  const except = new Set([...labels.map(({ clip }) => clip), ...there].map((c) => c.id));
  const track = captionsOf(seq);
  const meanwhile = seats.some((s) => track?.clips.some((c) => c.start < s.start + s.duration && clipEnd(c) > s.start));
  const style = meanwhile ? track!.captionStyle! : null;
  const half = style ? captionHeight(style, seq) / 2 + 2 * AIR : 0;
  const withCaptionsAt = (y: number) => heights(
    project, style ? { ...seq, tracks: seq.tracks.map((t) => (t.id === track!.id ? { ...t, captionStyle: { ...style, y } } : t)) } : seq, seats,
    (known ? 0.5 + known.y + known.height / 2 / seq.height : style && y > 0 ? Math.min(LOWER, 0.5 + y - half) : LOWER) * seq.height, except,
  );
  let { bottoms, cost } = withCaptionsAt(style?.y ?? 0);
  const usual = style && captionWish(project, seq, track!);
  if (style && usual !== null && !track!.captionSeat?.kept) {
    const lowest = clearHeight(project, seq, style, 0.5);
    const lower = withCaptionsAt(lowest);
    if (lower.cost + AWAY * (lowest - style.y) < cost - WORTH_IT) {
      bottoms = lower.bottoms;
      putCaptions(track!, usual, Math.min(lowest, Math.max(style.y, Math.max(...bottoms) / seq.height - 0.5 + half)));
    }
  }
  seats.forEach(({ clip: { transform }, cx, height, at }, i) => {
    transform.x = tidy(transform.x + (cx - at.x) / seq.width);
    transform.y = tidy(transform.y + (bottoms[i]! - height / 2 - at.y) / seq.height);
  });
}

const tidy = (v: number): number => Math.round(v * 10000) / 10000;

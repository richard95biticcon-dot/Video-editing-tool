/**
 * Two timelines side by side, also when one of them was in another program and came back. Its file could not hold everything, and nobody changed what is
 * missing for that reason. So the other one is compared as it would be after the same journey, and what is different then is what somebody did.
 */
import { runCommand } from '../commands';
import { CommandError } from '../commands/define';
import type { OpenedTimelines } from '../commands/timelines';
import { atRate, compare, type Comparison, type Difference } from '../compare';
import { sampleKeyframes } from '../ease';
import { readProperty, writeProperty } from '../properties';
import { exactFps } from '../time';
import { allClips, sourceSpan } from '../timeline';
import type { Asset, Clip, Project, Sequence, Track } from '../types';
import { same } from '../unlike';
import { clone } from '../util';
import type { TimelineFormat } from './foreign';
import { MOVABLE } from './plain';
import { writeTimeline } from './write';

type Sequences = Project['sequences'];
interface Whole {
  seq: Sequence;
  /** With those that lie in it. */
  sequences: Sequences;
}

const byTime = (seq: Sequence) => [...allClips(seq)].sort((a, b) => a.clip.start - b.clip.start);

const what = (clip: Clip): string => clip.assetId ?? clip.sequenceId ?? clip.text?.text ?? clip.kind;

/** How many of these clips show something that some others show as well. */
function inBoth(clips: readonly Clip[], others: readonly Clip[], fps: number): number {
  const known = new Map<string, Clip[]>();
  for (const clip of others) known.set(what(clip), [...(known.get(what(clip)) ?? []), clip]);
  const ends = (clip: Clip): number => clip.sourceIn + sourceSpan(clip, fps);
  return clips.filter((a) => known.get(what(a))?.some((b) => a.sourceIn < ends(b) && b.sourceIn < ends(a))).length;
}

/** Without the number that it got because its name was taken. */
const bare = (name: string): string => name.replace(/ \d+$/, '').toLowerCase();

/** The timeline of the project that this one is another cut of, sharing most of its footage: one with its name, the open one, or any other. */
export function otherCutOf(seq: Sequence, { sequences, activeSequenceId }: Pick<Project, 'sequences' | 'activeSequenceId'>): Sequence | undefined {
  const footage = (s: Sequence): Clip[] => allClips(s).map(({ clip }) => clip).filter((clip) => clip.assetId);
  const own = footage(seq);
  const rank = (s: Sequence): number => (bare(s.name) === bare(seq.name) ? 0 : 2) + (s.id === activeSequenceId ? 0 : 1);
  return Object.values(sequences).filter((s) => s.id !== seq.id && !s.scene && own.length && inBoth(own, footage(s), seq.fps) * 2 >= own.length).sort((a, b) => rank(a) - rank(b))[0];
}

/** The timelines that lie in one, in the order in which they are seen. */
function inside(seq: Sequence, sequences: Sequences, found = new Set<Sequence>()): Set<Sequence> {
  for (const { clip } of byTime(seq)) {
    const inner = sequences[clip.sequenceId ?? ''];
    if (!inner || found.has(inner)) continue;
    found.add(inner);
    inside(inner, sequences, found);
  }
  return found;
}

/** Which of the timelines inside of one is which inside of the other, by id. A name that was taken here got a number. */
function partners(from: ReadonlySet<Sequence>, to: ReadonlySet<Sequence>): Map<string, string> {
  const clips = (seq: Sequence): Clip[] => allClips(seq).map(({ clip }) => clip);
  const likeness = (a: Sequence, b: Sequence): number => (a.name === b.name ? 0.5 : 0) + (bare(a.name) === bare(b.name) ? 1 : 0) + inBoth(clips(a), clips(b), a.fps) / Math.max(1, clips(a).length);
  const found = new Map<string, string>();
  const taken = new Set<string>();
  for (const { a, b } of [...from].flatMap((a) => [...to].map((b) => ({ a, b, alike: likeness(a, b) }))).filter(({ alike }) => alike >= 0.5).sort((p, q) => q.alike - p.alike)) {
    if (found.has(a.id) || taken.has(b.id)) continue;
    found.set(a.id, b.id);
    taken.add(b.id);
  }
  return found;
}

/** Whether nobody would notice. Quiet sounds are alike when both can hardly be heard, however many decibels lie between them. */
const alike = (path: string, a: number, b: number, close: number): boolean => Math.abs(a - b) <= close || (path === 'audio.volume' && Math.abs(10 ** (a / 20) - 10 ** (b / 20)) < 0.002);

/** Takes over every setting that is as good as the same. Other programs round their numbers, and set points where they need them. */
function near(was: Clip, is: Clip, rate: number): void {
  const head = was.assetId && was.speed && !was.reversed && !was.ramp ? Math.round(((is.sourceIn - was.sourceIn) * rate) / was.speed) : 0;
  for (const [path, close] of MOVABLE) {
    const [a, b] = [was.keyframes[path], is.keyframes[path]];
    const [first, second] = [readProperty(was, path), readProperty(is, path)];
    if (first === undefined || second === undefined) continue;
    const points = [...new Set([0, ...(a ?? []).map((k) => k.t - head), ...(b ?? []).map((k) => k.t), is.duration])].filter((t) => t >= 0 && t <= is.duration).sort((x, y) => x - y);
    const times = points.flatMap((t, i) => [0, 0.25, 0.5, 0.75].map((part) => t + ((points[i + 1] ?? t) - t) * part));
    if (!times.every((t) => alike(path, sampleKeyframes(a, t + head, first), sampleKeyframes(b, t, second), close * 2))) continue;
    writeProperty(was, path, second);
    if (b?.length) was.keyframes[path] = b.map((key) => ({ ...key, t: key.t + head }));
    else delete was.keyframes[path];
  }
  if (was.speed && Math.abs(is.speed / was.speed - 1) < 0.002) was.speed = is.speed;
  if (was.text && is.text && Math.abs(is.text.style.size / was.text.style.size - 1) < 0.015) was.text.style.size = is.text.style.size;
  for (const side of ['fadeIn', 'fadeOut'] as const) if (was.audio[side] && is.audio[side] && Math.abs(was.audio[side] - is.audio[side]) <= 1) was.audio[side] = is.audio[side];
  for (const side of ['transitionIn', 'transitionOut'] as const) {
    const [a, b] = [was[side], is[side]];
    if (a && b && a.type === b.type && a.align === b.align && Math.abs(a.duration - b.duration) <= 1 && same(a.params, b.params)) was[side] = clone(b);
  }
}

/** Finds out what is what, so that it has the same ids in both, and leaves only those differences that somebody would see or hear. */
function settle(own: Sequence, other: Sequence, project: Pick<Project, 'assets' | 'sequences'>, sequences: Sequences): void {
  const pairs = own.tracks.flatMap((a, i) => other.tracks.flatMap((b, k) => (a.kind === b.kind ? [{ a, b, alike: inBoth(a.clips, b.clips, other.fps), apart: Math.abs(i - k) }] : []))).filter(({ alike }) => alike);
  const taken = new Set<string>();
  for (const { a, b } of pairs.sort((p, q) => q.alike - p.alike || p.apart - q.apart)) {
    if (taken.has(a.id) || taken.has(b.id)) continue;
    a.id = b.id;
    taken.add(b.id);
  }
  const rate = exactFps(other.fps);
  const place = (track: Track, clip: Clip): string => `${track.id} ${clip.start} ${what(clip)}`;
  // What stands where it stood is the same one. Everything else is found by what it shows.
  const stood = new Map(allClips(other).map(({ track, clip }) => [place(track, clip), clip]));
  for (const { track, clip } of allClips(own)) {
    const now = stood.get(place(track, clip));
    if (now && now.duration === clip.duration && Math.abs(now.sourceIn - clip.sourceIn) * rate < 1) clip.id = now.id;
  }
  const there = new Map(allClips(other).map(({ clip }) => [clip.id, clip]));
  const { became } = compare(own, other, project, own, { sequences });
  for (const { clip } of allClips(own)) {
    const now = there.get(became.get(clip.id)?.[0] ?? '');
    if (now?.kind !== clip.kind) continue;
    near(clip, now, rate);
    // Of two that were joined, only one can be the same.
    if (there.delete(now.id)) clip.id = now.id;
  }
}

const pathOf = ({ id, name, linkedPath }: Asset): string => linkedPath ?? `/media/${id}/${name}`;

/** What a timeline is after it was written in a format and opened again, beside another one that came back in it: what is the same in both has the same ids. */
function journey(seq: Sequence, project: Project, format: TimelineFormat, other: Whole): Whole | null {
  try {
    const { project: after, output } = runCommand(project, 'open_timeline', { name: seq.name, text: writeTimeline(format, project, seq, pathOf).text, ...(format === 'edl' ? { fps: seq.fps } : {}) });
    const back = after.sequences[(output as OpenedTimelines).sequenceIds[0]!]!;
    const inner = inside(back, after.sequences);
    const ids = partners(inner, inside(other.seq, other.sequences));
    const copies = [back, ...inner].map((from) => {
      const copy = clone(from);
      copy.id = ids.get(copy.id) ?? copy.id;
      for (const { clip } of allClips(copy)) if (clip.sequenceId) clip.sequenceId = ids.get(clip.sequenceId) ?? clip.sequenceId;
      return atRate(copy, (copy.id === back.id ? other.seq : (other.sequences[copy.id] ?? copy)).fps);
    });
    const sequences = Object.fromEntries(copies.map((s) => [s.id, s]));
    for (const copy of copies) {
      const partner = copy.id === back.id ? other.seq : other.sequences[copy.id];
      if (partner) settle(copy, partner, { assets: project.assets, sequences: other.sequences }, sequences);
    }
    return { seq: copies[0]!, sequences };
  } catch (error) {
    // A list of cuts cannot be made of titles alone.
    if (error instanceof CommandError) return null;
    throw error;
  }
}

/** What is different in the timelines that lie in both, each as one difference of the clip that shows them. */
function within(then: Whole, now: Whole, project: Pick<Project, 'assets' | 'sequences'>): Difference[] {
  const moment = ({ start, duration }: Clip) => ({ at: start, duration });
  const old = new Map(byTime(then.seq).reverse().map(({ clip }) => [clip.sequenceId, clip]));
  const met = new Set<string>();
  return byTime(now.seq).flatMap(({ track, clip }): Difference[] => {
    const [was, is] = [then.sequences[clip.sequenceId ?? ''], now.sequences[clip.sequenceId ?? '']];
    if (!was || !is || met.has(is.id)) return [];
    met.add(is.id);
    const { length } = compare(was, is, project, was, then).differences;
    return length ? [{ id: `inside-${is.id}`, kind: 'look', what: is.name, how: `is different inside (${length} change${length === 1 ? '' : 's'})`, track: track.name, then: moment(old.get(is.id) ?? clip), now: moment(clip), along: [], clipIds: [clip.id], back: 'Open both timelines and change it by hand.' }] : [];
  });
}

export interface Compared {
  comparison: Comparison;
  /** What was compared, with the timelines that lie in it. This is what a difference is taken back from. */
  then: Whole;
  now: Whole;
  /** One of them came from another program, and the other one was compared as its file would hold it. */
  returned: boolean;
}

const originOf = (seq: Sequence): string | undefined => seq.madeFrom ?? seq.variant?.parentId;
/** Two states of one timeline, or copies of it that were made here. */
const isKin = (a: Sequence, b: Sequence): boolean => [b.id, originOf(b)].includes(originOf(a) ?? a.id) || originOf(b) === a.id;

/**
 * What is different in `now`, seen from `then`. `now` is in `project`, and `then` in `from`. When only `then` came from another program, nothing can be taken
 * back: `now` holds more than what it was compared as.
 */
export function compareTimelines(then: Sequence, now: Sequence, project: Project, from: Project = project): Compared {
  const format = isKin(then, now) ? undefined : (now.cameFrom ?? then.cameFrom);
  const [there, here]: [Whole, Whole] = [{ seq: format && !now.cameFrom ? atRate(then, now.fps) : then, sequences: from.sequences }, { seq: now, sequences: project.sequences }];
  const travelled = format && (now.cameFrom ? journey(then, from, format, here) : journey(now, project, format, there));
  if (!travelled) return { comparison: compare(then, now, project, then, from), then: there, now: here, returned: false };
  const [was, is] = now.cameFrom ? [travelled, here] : [there, travelled];
  const after = { assets: project.assets, sequences: { ...project.sequences, ...is.sequences } };
  const comparison = compare(was.seq, is.seq, after, was.seq, was);
  const differences = [...comparison.differences, ...within(was, is, after)];
  if (now.cameFrom) return { comparison: { ...comparison, differences }, then: was, now: is, returned: true };
  // The clips of the timeline that is open have other ids.
  const own = new Map([...compare(now, is.seq, after).became].flatMap(([id, ids]) => ids.map((other): [string, string] => [other, id])));
  const byHand = differences.map((d) => ({ ...d, clipIds: d.clipIds.flatMap((id) => own.get(id) ?? []), back: 'What came in lacks everything that a file cannot hold, so change it here by hand.' }));
  return { comparison: { ...comparison, differences: byHand }, then: was, now: is, returned: true };
}

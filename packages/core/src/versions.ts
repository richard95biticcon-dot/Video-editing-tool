/** Which timelines belong together, and what of one can go into another. */
import { fieldKey, fieldsOf } from './fill';
import { clipEnd, sequenceDuration } from './timeline';
import type { Edition, Project, Sequence } from './types';

type Timelines = Pick<Project, 'sequences'>;
type Frame = Pick<Sequence, 'width' | 'height'>;

export const sameShape = (a: Frame, b: Frame): boolean => Math.abs(a.width / a.height - b.width / b.height) < 0.01;

/** The frame at which the opening ends: as far as clips marked as the hook cover the main track from the start. 0 without one. */
export function openingEnd({ tracks }: Pick<Sequence, 'tracks'>): number {
  let end = 0;
  for (const clip of tracks.find((t) => t.role === 'main')?.clips ?? []) {
    if (clip.beat !== 'hook' || clip.start !== end) break;
    end = clipEnd(clip);
  }
  return end;
}

/** A name that no other timeline has: "Pan", then "Pan 2". Files and ad accounts know a timeline by nothing else. */
export function freeName({ sequences }: Timelines, name: string, sign = ' '): string {
  const taken = new Set(Object.values(sequences).map((s) => s.name.toLowerCase()));
  let free = name;
  for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${name}${sign}${n}`;
  return free;
}

/** The number of the next ad with this name: "Pan", then "Pan v2". One above the highest there is, so that a higher number is always the newer ad. */
export function nextVersion({ sequences }: Timelines, name: string): number {
  const numbers = Object.values(sequences).map((s) => (s.name.toLowerCase().startsWith(name.toLowerCase()) ? /^(?: v(\d+))?$/.exec(s.name.slice(name.length)) : null));
  return Math.max(0, ...numbers.map((found) => (found ? Number(found[1] ?? 1) : 0))) + 1;
}

/** "Pan 9:16" is "Pan 4:5" in that shape. A name that does not say its shape stays as it is. */
export function inShape(name: string, from: string, to: string): string {
  const [across, down] = from.split(':');
  return name.replace(new RegExp(`(?<!\\d)${across}([:x])${down}(?!\\d)`, 'g'), (_, sign: string) => to.replace(':', sign));
}

const sameRow = (a: Sequence, b: Sequence): boolean => JSON.stringify(a.row) === JSON.stringify(b.row);
const sameTag = ({ variant: a }: Sequence, { variant: b }: Sequence): boolean => a?.scriptId === b?.scriptId && a?.hookId === b?.hookId;
/** What goes from one into the other would be said in the wrong language. */
const otherLanguage = (a: Sequence, b: Sequence): string | null => (a.language === b.language ? null : `"${a.name}" and "${b.name}" are in different languages.`);

/** This one, the one it was copied from, and so on back to the first, for as long as `on` says. Copies of something deleted still share its id. */
function lineOf({ sequences }: Timelines, seq: Sequence, on: (copy: Sequence, parent: Sequence) => boolean = () => true): string[] {
  const line = [seq.id];
  for (let at = seq; ; ) {
    const id = at.madeFrom ?? at.variant?.parentId;
    if (id === undefined || line.includes(id)) return line;
    const parent = sequences[id];
    if (parent && !on(at, parent)) return line;
    line.push(id);
    if (!parent) return line;
    at = parent;
  }
}

/** A copy in another shape is the same video. A copy in the same shape is a try of its own, such as a shorter one. */
function sameVideo(project: Timelines, a: Sequence, b: Sequence): boolean {
  const first = (seq: Sequence) => lineOf(project, seq, (copy, parent) => !sameShape(copy, parent) && sameRow(copy, parent)).at(-1)!;
  // The shapes that were built in one go have no original among them, only the same hook and script.
  const built = (id: string) => project.sequences[id]?.variant?.scriptId !== undefined && lineOf(project, project.sequences[id]!).length === 1;
  return first(a) === first(b) || (built(first(a)) && built(first(b)) && sameTag(a, b));
}

const openings = new WeakMap<Sequence, string>();
/** What people see and hear first, to tell a new opening from a copy that still has the old one. */
function opening(seq: Sequence): string {
  const known = openings.get(seq);
  if (known !== undefined) return known;
  const hooks = seq.tracks.flatMap((t) => t.clips.filter((c) => c.beat === 'hook').map((c) => [c.kind, c.assetId, Math.round(c.sourceIn * 10), c.text?.text, c.card?.fields, c.fill, c.duration]));
  openings.set(seq, JSON.stringify(hooks));
  return openings.get(seq)!;
}

const PARTS = ['opening', 'body', 'card'] as const satisfies (keyof Edition)[];
type Part = (typeof PARTS)[number];

/** Whether this part stands in both as it was built from the same plan, perhaps in one after the other. */
function asPlanned(a: Sequence, b: Sequence, part: Part): boolean {
  const [p, q] = [a.built?.from, b.built?.from];
  if (!p || !q || a.put || p.music !== q.music || p.captions !== q.captions) return false;
  const untouched = ({ built }: Sequence) => built!.handed !== true && !built!.worked?.[part] && (part !== 'card' || !built!.handed);
  const planned = part === 'card' ? 'body' : part;
  return untouched(a) && untouched(b) && JSON.stringify(p[planned]) === JSON.stringify(q[planned]);
}

/**
 * Whether `seq` has all by now that is in `from`, in its body or in all of it, or lacks what was changed there last. In another shape or with another row
 * of a table it is an edition of its own, and knows which one of `from` it was made after. Null when nobody knows, because it was not noted yet.
 */
function stepOf(from: Sequence, seq: Sequence, which: 'body' | 'all'): 'same' | 'behind' | 'other' | null {
  if (![from, seq].some((s) => s.edition || s.built?.took)) return null;
  const has = sameShape(from, seq) && sameRow(from, seq) ? seq.edition : seq.built?.took;
  // Without a number it is as it was when the first copy was made.
  const ahead = (part: Part) => (from.edition?.[part] ?? 0) - (has?.[part] ?? 0);
  // One end card for all of them is fitted to each shape, and there is nothing in it that another one would have to be made after.
  const holdsCard = from.edition?.card !== undefined && from.edition.card === seq.edition?.card;
  const unlike = PARTS.filter((part) => (part !== 'opening' || which === 'all') && ahead(part) !== 0 && !(part === 'card' && holdsCard) && !asPlanned(from, seq, part));
  if (!unlike.length) return 'same';
  return unlike.some((part) => ahead(part) > 0) ? 'behind' : 'other';
}

/** Whether there are others that were made from this one, or from the same as it. */
export const hasVersions = (all: readonly Sequence[], seq: Sequence): boolean =>
  all.some((s) => s !== seq && !s.scene && (s.madeFrom === seq.id || seq.madeFrom === s.id || (seq.variant?.scriptId !== undefined && s.variant?.scriptId === seq.variant.scriptId)));

/** Whether somebody has put things in their place for the shape of `to`, so that they stay there when it is updated from `from`. */
export const keepsPlaces = (from: Sequence, to: Sequence): boolean => !sameShape(from, to) || (to.row !== undefined && from.row === undefined);

/**
 * The same video as `from` in the shape of `to`, when it has all that is in `from`. Other openings in that shape take their body from it, so that what
 * somebody has put in its place there has to be done only once.
 */
export function wayInto(project: Timelines, from: Sequence, to: Sequence): Sequence | undefined {
  if (sameShape(from, to)) return undefined;
  return Object.values(project.sequences).find((seq) => seq.id !== to.id && !seq.scene && sameShape(seq, to) && !whyNoBody(seq, to) && sameVideo(project, from, seq) && stepOf(from, seq, 'body') === 'same' && !seq.built?.worked?.body);
}

/** Why the body of `from` cannot go into `to`, or null when it can. */
export function whyNoBody(from: Sequence, to: Sequence): string | null {
  if (otherLanguage(from, to)) return otherLanguage(from, to);
  const end = openingEnd(from);
  if (!end) return `"${from.name}" has no opening: the first clip on its main track is not marked as a hook.`;
  if (sequenceDuration(from) <= end) return `"${from.name}" has nothing after its opening.`;
  if (!openingEnd(to)) return `"${to.name}" has no opening to keep: the first clip on its main track is not marked as a hook.`;
  return sameRow(from, to) ? null : `"${from.name}" and "${to.name}" hold different rows of a table.`;
}

/** Why `to` cannot be made again from `from`, or null when it can. */
export function whyNotAgain(project: Timelines, from: Sequence, to: Sequence): string | null {
  if (otherLanguage(from, to)) return otherLanguage(from, to);
  // It is filled in again with its own row, so the shape does not matter.
  if (to.row && !from.row) {
    if (!lineOf(project, to).includes(from.id)) return `"${to.name}" was not filled from "${from.name}".`;
    const places = new Set(fieldsOf(from, project).map((f) => fieldKey(f.name)));
    const lost = Object.entries(to.row).find(([name, value]) => value && !places.has(fieldKey(name)));
    return lost ? `"${lost[1]}" would be lost in "${to.name}", because "${from.name}" has no place for {${lost[0]}} any more. Write it into a text there, in "Fill from a table".` : null;
  }
  if (!sameRow(from, to)) return `"${from.name}" and "${to.name}" hold different rows of a table.`;
  if (sameShape(from, to)) return `"${to.name}" has the same shape as "${from.name}", so it would only become a copy of it.`;
  return from.variant && to.variant && !sameTag(from, to) ? `"${to.name}" is another ad, not another shape of "${from.name}".` : null;
}

export interface Version {
  seq: Sequence;
  /** What to take over: everything after the opening, or all of it. Null when neither is possible. */
  part: 'body' | 'all' | null;
  /** Why nothing can be taken over. */
  reason: string;
  /** Made from the same one, or from the same script. */
  related: boolean;
  /** An update of this one is what people expect. The others only get one when somebody asks for it. */
  expected: boolean;
  /** 'same': it has everything already that would go into it. 'behind': not what was changed last. 'other': it has changes of its own, or of a third one. Null when nobody knows. */
  step: 'same' | 'behind' | 'other' | null;
}

/** What this one was made from, when that has another shape and is still there, or the first of the shapes that were built in one go. What all shapes should have is changed in that one. */
export function originalShape(project: Timelines, seq: Sequence): Sequence | undefined {
  const built = (s: Sequence) => s.variant?.scriptId !== undefined && lineOf(project, s).length === 1;
  const original = project.sequences[seq.madeFrom ?? ''] ?? (built(seq) ? Object.values(project.sequences).find((s) => !s.scene && built(s) && sameTag(s, seq) && sameRow(s, seq)) : undefined);
  return original && !sameShape(original, seq) && sameRow(original, seq) && original.language === seq.language ? original : undefined;
}

/** What a change in `from` means for one other timeline. `offshoot`: `from` is itself another shape of something. */
function versionOf(project: Timelines, from: Sequence, seq: Sequence, offshoot: boolean): Version {
  const [body, again] = [whyNoBody(from, seq), whyNotAgain(project, from, seq)];
  const same = sameVideo(project, from, seq);
  const filled = seq.row !== undefined && from.row === undefined;
  const script = from.variant?.scriptId;
  const related = same || lineOf(project, seq).at(-1) === lineOf(project, from).at(-1) || (script !== undefined && seq.variant?.scriptId === script);
  const part = again === null && (same || filled || body !== null) ? 'all' : body === null ? 'body' : null;
  // Whoever works on the square copy does so for that shape, and not for the video it was made from.
  const goes = !offshoot || (part === 'body' ? sameShape(from, seq) : lineOf(project, seq).includes(from.id));
  return {
    seq, part, reason: part ? '' : (body ?? again)!, related, step: part && stepOf(from, seq, part),
    expected: goes && (part === 'all' ? same || filled : part === 'body' && related && opening(from) !== opening(seq)),
  };
}

const others = ({ sequences }: Timelines, seq: Sequence): Sequence[] => Object.values(sequences).filter((s) => s.id !== seq.id && !s.scene);

/** Every other timeline, with what a change in this one means for it. Those that belong to it come first. */
export function versionsOf(project: Timelines, from: Sequence): Version[] {
  const offshoot = originalShape(project, from) !== undefined;
  return others(project, from).map((seq) => versionOf(project, from, seq, offshoot)).sort((a, b) => Number(b.expected) - Number(a.expected) || a.seq.createdAt - b.seq.createdAt);
}

/** The timelines whose last changes this one does not have although it should, the latest first, with what this one is to them. */
export function newsFor(project: Timelines, seq: Sequence): { from: Sequence; version: Version }[] {
  const last = ({ edition }: Sequence) => Math.max(...PARTS.map((part) => edition?.[part] ?? 0));
  const has = (part: Part) => Math.min(seq.edition?.[part] ?? 0, seq.built?.took?.[part] ?? 0);
  return others(project, seq).flatMap((from) => {
    if (PARTS.every((part) => (from.edition?.[part] ?? 0) <= has(part))) return [];
    const version = versionOf(project, from, seq, originalShape(project, from) !== undefined);
    return version.expected && version.step === 'behind' ? [{ from, version }] : [];
  }).sort((a, b) => last(b.from) - last(a.from));
}

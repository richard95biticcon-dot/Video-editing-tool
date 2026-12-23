/** Which timelines belong together, and what of one can go into another. */
import { fieldKey, fieldsOf } from './fill';
import { clipEnd, sequenceDuration } from './timeline';
import type { Project, Sequence } from './types';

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

/** What people see and hear first, to tell a new opening from a copy that still has the old one. */
const opening = (seq: Sequence): string =>
  JSON.stringify(seq.tracks.flatMap((t) => t.clips.filter((c) => c.beat === 'hook').map((c) => [c.kind, c.assetId, Math.round(c.sourceIn * 10), c.text?.text, c.card?.fields, c.fill, c.duration])));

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
}

/** Every other timeline, with what a change in this one means for it. Those that belong to it come first. */
export function versionsOf(project: Timelines, from: Sequence): Version[] {
  const script = from.variant?.scriptId;
  const first = lineOf(project, from).at(-1);
  return Object.values(project.sequences).filter((s) => s.id !== from.id && !s.scene).map((seq): Version => {
    const [body, again] = [whyNoBody(from, seq), whyNotAgain(project, from, seq)];
    const same = sameVideo(project, from, seq);
    const filled = seq.row !== undefined && from.row === undefined;
    const related = same || lineOf(project, seq).at(-1) === first || (script !== undefined && seq.variant?.scriptId === script);
    const part = again === null && (same || filled || body !== null) ? 'all' : body === null ? 'body' : null;
    return { seq, part, reason: part ? '' : (body ?? again)!, related, expected: part === 'all' ? same || filled : part === 'body' && related && opening(from) !== opening(seq) };
  }).sort((a, b) => Number(b.expected) - Number(a.expected) || a.seq.createdAt - b.seq.createdAt);
}

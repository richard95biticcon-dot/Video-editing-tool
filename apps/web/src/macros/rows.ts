/** What the last steps offer for a macro: every entry of the history as a line to tick, with what it did and what keeps it out. */
import { findClip, macroOf, stepWords, type Clip, type HistoryEntry, type Made, type SavedStep } from '@cutroom/core';
import { activeSequence } from '../state/project';
import { plural } from '../lib/format';

export interface Row {
  key: string;
  title: string;
  detail: string;
  /** What it was made on, for people. */
  on: string;
  /** The same as ids. A picture and its linked sound count as one. */
  units: string[];
  ai: boolean;
  made: Made[];
  /** Why it only belongs where it was made. */
  why: string | null;
  /** The entry it is a part of, when that cannot be taken as a whole. */
  within?: string;
}

const clipsOf = ({ input, before }: Made): Clip[] => {
  const { clipId, clipIds = [] } = (input ?? {}) as { clipId?: string; clipIds?: string[] };
  return (clipId ? [clipId] : clipIds).flatMap((id) => findClip(activeSequence(before), id)?.clip ?? []);
};
/** One of every linked pair, the picture where there is one. */
const pairs = (clips: Clip[]): Map<string, Clip> => {
  const found = new Map<string, Clip>();
  for (const clip of clips) if (!found.has(clip.linkId ?? clip.id) || clip.kind !== 'audio') found.set(clip.linkId ?? clip.id, clip);
  return found;
};

const filesOf = (made: readonly Made[]) => made.at(-1)?.before.assets ?? {};
export const detailOf = (steps: readonly SavedStep[], made: readonly Made[]): string => [...new Set(steps.map((step) => stepWords(step, filesOf(made)).detail).filter(Boolean))].join('; ');

function rowOf(key: string, title: string, made: Made[], ai: boolean, kept?: true): Row {
  const { steps, why } = macroOf([{ made, ...(kept ? { kept } : {}) }]);
  const on = pairs(made.flatMap(clipsOf));
  const [first] = on.values();
  return { key, title, ai, made, why: why[0]!, units: [...on.keys()], on: on.size > 1 ? plural(on.size, 'clip') : (first?.name ?? ''), detail: steps.length > 3 ? plural(steps.length, 'step') : detailOf(steps, made) };
}

/** Oldest first. An entry of several edits that does not work as a whole is taken apart, because some of them may. */
export const rowsOf = (past: readonly HistoryEntry[]): Row[] => past.flatMap((entry) => {
  const whole = rowOf(String(entry.id), entry.title, entry.made ?? [], entry.actor === 'ai', entry.kept);
  if (!whole.why || whole.made.length < 2) return [whole];
  return whole.made.map((one, i) => ({ ...rowOf(`${entry.id}.${i}`, stepWords({ name: one.name, input: {} }).title, [one], whole.ai), within: entry.title }));
});

/** The newest ones that were made on the same clip: most often what somebody wants to keep when they come here. */
export function suggested(rows: readonly Row[]): string[] {
  const good = rows.filter((row) => !row.why).reverse();
  const on = good.find((row) => row.units.length)?.units.join();
  const end = good.findIndex((row) => row.units.length > 0 && row.units.join() !== on);
  return good.slice(0, end < 0 ? undefined : end).map((row) => row.key);
}

/** The chosen lines as one macro. `why` has the lines that do not go together with the others. */
export function stepsOf(rows: readonly Row[], chosen: ReadonlySet<string>): { steps: SavedStep[]; why: Map<string, string> } {
  const picked = rows.filter((row) => chosen.has(row.key));
  const { steps, why } = macroOf(picked);
  return { steps, why: new Map(picked.flatMap((row, i) => (why[i] ? [[row.key, why[i]]] : []))) };
}

/** What a macro of these steps could be called: "Colour, trim and blur". */
export function nameFor(steps: readonly SavedStep[]): string {
  const titles = [...new Set(steps.map((step) => stepWords(step).title))].map((title, i) => (i ? title.charAt(0).toLowerCase() + title.slice(1) : title));
  const shown = titles.slice(0, 3);
  return titles.length > 3 ? `${shown.join(', ')} and more` : shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : (shown[0] ?? 'Macro');
}

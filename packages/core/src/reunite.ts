/**
 * One project open in two windows. What each of them did goes together as long as they did not change the same thing: one timeline, the scripts, the name
 * of a file. Where they did, only a person can say which one is right.
 */
import { EDITABLE_ASSET_FIELDS } from './api';
import { orphans, sharesPart, withOpen, type History, type HistoryEntry } from './history';
import { asLine, readLog } from './log';
import type { Asset, Project } from './types';

/** Equal in all they hold. What two versions share is not looked into, and a field that is empty is one that is missing, as it is in a file. */
function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return Object.keys(x).every((key) => equal(x[key], y[key])) && Object.keys(y).every((key) => key in x || y[key] === undefined);
}

/** Parts in which every thing stands for itself. */
const MANY = ['sequences', 'bins', 'searches', 'textStyles', 'fixes', 'people', 'voices', 'pauses', 'knownFaces', 'pages', 'ad', 'clip'] as const satisfies readonly (keyof Project)[];
/** Says nothing about what somebody has worked on. */
const ASIDE: ReadonlySet<string> = new Set(['assets', 'log', 'updatedAt', 'activeSequenceId', ...MANY]);

export interface Reunion {
  project: Project;
  /** The parts that come from the other window, named as in the history: "sequences/seq_1", "brand". */
  taken: string[];
  /** Whether this window has done something the other one does not know of. */
  own: boolean;
}

/** What people say about a file. The rest are facts, and they are the same for all windows. */
const saidOf = (asset: Asset | undefined): Partial<Asset> | undefined => asset && Object.fromEntries(EDITABLE_ASSET_FIELDS.flatMap((field) => (asset[field] === undefined ? [] : [[field, asset[field]]])));

/** The project with the work of both windows. `base` is the last state that both had. Null where both have changed the same thing. */
export function reunite(base: Project, mine: Project, theirs: Project): Reunion | null {
  const taken: string[] = [];
  let [own, clash] = [false, false];
  const pick = <T>(part: string, was: T, a: T, b: T): T => {
    if (equal(a, b)) return a;
    if (equal(was, a)) {
      taken.push(part);
      return b;
    }
    if (!equal(was, b)) clash = true;
    own = true;
    return a;
  };
  const each = (part: string, was: object = {}, a: object = {}, b: object = {}): object => {
    const [x, y, z] = [was, a, b] as Record<string, unknown>[] as [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>];
    return Object.fromEntries(Object.keys({ ...y, ...z }).flatMap((key) => {
      // Going to another step of a studio is no work.
      const value = key === 'step' ? y[key] : pick(`${part}/${key}`, x[key], y[key], z[key]);
      return value === undefined ? [] : [[key, value]];
    }));
  };
  const assets = Object.keys({ ...mine.assets, ...theirs.assets }).flatMap((id) => {
    const [a, b] = [mine.assets[id], theirs.assets[id]];
    // A file that has come in is there for both. One of them may only not have heard of it yet.
    const added = !base.assets[id] && (a ?? b);
    const said = added && !(a && b) ? saidOf(added) : pick(`assets/${id}`, saidOf(base.assets[id]), saidOf(a), saidOf(b));
    if (!said) return [];
    const facts = Object.fromEntries(Object.entries((b ?? a)!).filter(([field]) => !(EDITABLE_ASSET_FIELDS as readonly string[]).includes(field)));
    return [[id, { ...facts, ...said }]];
  });
  const others = Object.keys({ ...mine, ...theirs }).filter((key) => !ASIDE.has(key)) as (keyof Project)[];
  const joined = {
    ...Object.fromEntries(others.flatMap((key) => { const value = pick(key, base[key], mine[key], theirs[key]); return value === undefined ? [] : [[key, value]]; })),
    ...Object.fromEntries(MANY.flatMap((key) => (mine[key] || theirs[key] ? [[key, each(key, base[key], mine[key], theirs[key])]] : []))),
    assets: Object.fromEntries(assets), activeSequenceId: mine.activeSequenceId, updatedAt: Math.max(mine.updatedAt, theirs.updatedAt),
  } as Project;
  const project = withOpen(joined, mine);
  // One of them has deleted what the other one has just used.
  if (clash || orphans(project) > Math.max(orphans(mine), orphans(theirs))) return null;
  return { project, taken, own };
}

/** The steps of this window after parts of the project have come from another one. Those that changed these parts cannot be undone any more, and no older one that they build on. */
export function rejoin(history: History, taken: readonly string[], log: unknown): History {
  const gone: HistoryEntry[] = [];
  const left = (steps: readonly HistoryEntry[]): HistoryEntry[] => {
    const parts = new Set(taken);
    return steps.filter((step) => {
      if (!sharesPart(step.parts, parts)) return true;
      gone.push(step);
      for (const part of step.parts) parts.add(part);
      return false;
    });
  };
  const past = left([...history.past].reverse()).reverse();
  const lost = gone.splice(0).reverse();
  const future = left(history.future);
  const known = new Set([...(history.before ?? []), ...history.past].map(({ at }) => at));
  const before = [...(history.before ?? []), ...lost.map(asLine), ...readLog(log).filter(({ at }) => !known.has(at))].sort((a, b) => a.at - b.at);
  return { ...history, past, future, ...(before.length ? { before } : {}), ...(lost.length ? { forgot: true } : {}) };
}

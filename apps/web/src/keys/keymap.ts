/** Which keys are really set: the person's own changes over a ready-made set over the standard. */
import { ACTIONS, actionOf, type KeyAction } from './catalog';
import { KEY_SETS } from './sets';

/** A person's own keys, by action. An empty list means that it has none. */
export type OwnKeys = Readonly<Record<string, readonly string[]>>;
export type Keymap = ReadonlyMap<string, readonly string[]>;

export interface KeyChoice {
  /** "standard" or the id of a ready-made set. */
  set: string;
  own: OwnKeys;
}

export const STANDARD: KeyChoice = { set: 'standard', own: {} };

/** Whether one key cannot mean both. The source viewer may use a key of the timeline for itself: only one of them listens. */
export const meet = (a: KeyAction, b: KeyAction): boolean => a.id !== b.id && (a.places.includes('app') || b.places.includes('app') || a.places.some((p) => b.places.includes(p)));

const listOf = (keys: string): string[] => keys.split(' ').filter(Boolean);

/** What works in text fields too must not sit on a key that writes something. */
export const suits = (action: KeyAction, key: string): boolean => !action.always || /^(mod|ctrl|alt)\+|(^|\+)f\d{1,2}$/.test(key);

/** Combinations a browser keeps for its tabs and windows. They only arrive when the app has a window of its own. */
export const keptByBrowser = (key: string, mac: boolean): boolean => /^mod\+(shift\+)?[ntw]$/.test(key) || (mac && /^mod\+[qhm]$/.test(key));

/** What a ready-made set says about an action. Undefined when it says nothing. */
function inSet(set: string, id: string, mac: boolean): string[] | undefined {
  const keys = KEY_SETS.find((s) => s.id === set)?.keys[id];
  return keys === undefined ? undefined : listOf(typeof keys === 'string' ? keys : mac ? keys.mac : keys.other);
}

/** A key goes to the first of these that asks for it, so a lower layer loses what a higher one needs. */
export function keymap({ set, own }: KeyChoice, mac: boolean): Keymap {
  const layers: ((action: KeyAction) => readonly string[] | undefined)[] = [
    (a) => (a.fixed ? a.keys : undefined),
    (a) => own[a.id],
    (a) => inSet(set, a.id, mac),
    (a) => a.keys,
  ];
  const result = new Map<string, readonly string[]>();
  const holders = new Map<string, KeyAction[]>();
  for (const keysOf of layers) {
    for (const action of ACTIONS) {
      const wanted = result.has(action.id) ? undefined : keysOf(action);
      if (!wanted) continue;
      const free = [...new Set(wanted)].filter((key) => suits(action, key) && !holders.get(key)?.some((other) => meet(action, other)));
      for (const key of free) holders.set(key, [...(holders.get(key) ?? []), action]);
      result.set(action.id, free);
    }
  }
  return result;
}

/** The other actions a key already belongs to where this one works. */
export function clashes(map: Keymap, id: string, key: string): KeyAction[] {
  const action = actionOf(id);
  return action ? ACTIONS.filter((other) => meet(action, other) && map.get(other.id)?.includes(key)) : [];
}

const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((key, i) => key === b[i]);

/** Keeps only what differs from the set underneath, so that a better set reaches everything the person left alone. */
function tidy({ set, own }: KeyChoice, mac: boolean): KeyChoice {
  const base = keymap({ set, own: {} }, mac);
  const left = Object.entries(own).filter(([id, keys]) => actionOf(id) && !actionOf(id)!.fixed && !same(keys, base.get(id) ?? []));
  return { set, own: Object.fromEntries(left) };
}

/** Another ready-made set underneath. The person's own changes stay on top. */
export const startFrom = (choice: KeyChoice, set: string, mac: boolean): KeyChoice => tidy({ set, own: choice.own }, mac);

/**
 * Gives an action these keys and takes them from whatever else had them there. What only lost a usual key is not written
 * down: `keymap` sees to that, and with another set underneath it gets its own keys back.
 */
export function assign(choice: KeyChoice, id: string, keys: readonly string[], mac: boolean): KeyChoice {
  const map = keymap(choice, mac);
  const own: Record<string, readonly string[]> = { ...choice.own, [id]: [...new Set(keys)] };
  for (const key of keys) {
    for (const other of clashes(map, id, key)) if (choice.own[other.id]) own[other.id] = own[other.id]!.filter((k) => k !== key);
  }
  return tidy({ set: choice.set, own }, mac);
}

/** The keys an action has in the chosen set, before any change by the person. */
export const usualKeys = (set: string, id: string, mac: boolean): readonly string[] => keymap({ set, own: {} }, mac).get(id) ?? [];

/** Takes back a person's change. The usual keys return, also from an action that had been given one of them. */
export const putBack = (choice: KeyChoice, id: string, mac: boolean): KeyChoice => assign(choice, id, usualKeys(choice.set, id, mac), mac);

// ---------------------------------------------------------------------------------------------------------------------
// The keys as a file

const KIND = 'cutroom-keys';

export const writeKeys = ({ set, own }: KeyChoice): string => `${JSON.stringify({ kind: KIND, version: 1, set, own }, null, 2)}\n`;

const isKey = (key: unknown): key is string => typeof key === 'string' && key.length > 0 && key.length < 40 && !/\s/.test(key);

/** Reads a file of keys. Throws in words a person can act on. `unknown` counts functions this version does not have. */
export function readKeys(text: string, mac: boolean): { choice: KeyChoice; unknown: number } {
  let file: { kind?: unknown; set?: unknown; own?: unknown };
  try {
    file = JSON.parse(text) as typeof file;
  } catch {
    throw new Error('This file cannot be read. Choose one that was saved here with "Save as a file".');
  }
  if (file?.kind !== KIND || typeof file.own !== 'object' || file.own === null) throw new Error('This file holds no keys. Choose one that was saved here with "Save as a file".');
  const set = file.set === 'standard' || KEY_SETS.some((s) => s.id === file.set) ? (file.set as string) : 'standard';
  const entries = Object.entries(file.own as Record<string, unknown>).filter((entry): entry is [string, string[]] => Array.isArray(entry[1]) && entry[1].every(isKey));
  const known = entries.filter(([id]) => actionOf(id));
  return { choice: tidy({ set, own: Object.fromEntries(known) }, mac), unknown: entries.length - known.length };
}

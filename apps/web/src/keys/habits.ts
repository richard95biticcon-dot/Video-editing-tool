/** Two habits of hands: keys from another editor, and words typed beside the field they were meant for. */
import { ACTIONS, type KeyAction } from './catalog';
import type { Keymap } from './keymap';
import { KEY_SETS, type KeySet } from './sets';

const spelled = (keys: KeySet['keys'][string], mac: boolean): string[] => (typeof keys === 'string' ? keys : mac ? keys.mac : keys.other).split(' ');

/** What a key that does nothing here does in other editors: the function most of them agree on, and who they are. */
export function knownElsewhere(combo: string, map: Keymap, mac: boolean): { action: KeyAction; editors: string[] } | null {
  if ([...map.values()].some((keys) => keys.includes(combo))) return null;
  const found = new Map<string, string[]>();
  for (const { name, keys } of KEY_SETS) {
    for (const [id, set] of Object.entries(keys)) if (spelled(set, mac).includes(combo)) found.set(id, [...(found.get(id) ?? []), name]);
  }
  const [best] = [...found].sort((a, b) => b[1].length - a[1].length);
  const action = best && ACTIONS.find((a) => a.id === best[0]);
  return action ? { action, editors: best[1] } : null;
}

/** Milliseconds between two letters of somebody who types fast, and of somebody who does not. */
const FAST = 220;
const SLOW = 450;
const LETTERS = 3;
/** Shuttling back and forth looks the same as typing. */
const SHUTTLE = /^[jkl]$/;

/** Notices when single letters come like a word and not like commands. */
export class Typing {
  private letters: { key: string; at: number; known: boolean }[] = [];
  /** Set once for each word. */
  noticed = false;

  /** `known`: something here listens to this key. Answers whether it is part of a word. */
  add(key: string, at: number, known: boolean): boolean {
    const last = this.letters.at(-1);
    // A space plays the video, except between two words.
    if (key === ' ' && !(this.noticed && at - last!.at <= SLOW)) return false;
    if (!last || at - last.at > SLOW) {
      this.letters = [];
      this.noticed = false;
    }
    this.letters.push({ key: key.toLowerCase(), at, known });
    if (this.noticed) return true;
    const word = this.letters.filter((l) => !SHUTTLE.test(l.key));
    if (new Set(word.map((l) => l.key)).size < LETTERS) return false;
    const pace = (at - this.letters[0]!.at) / (this.letters.length - 1);
    return (this.noticed = pace < FAST || word.some((l) => !l.known));
  }

  /** Nothing was typed right before this key. */
  get first(): boolean {
    return this.letters.length === 1;
  }
}

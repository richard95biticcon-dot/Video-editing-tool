import { matches } from '../editor/panels/match';
import { keyWords } from '../lib/shortcuts';
import type { KeyAction } from './catalog';
import type { Keymap } from './keymap';

/** By name, by what other editors call it, or by its key, however somebody types that: "⌘Z", "ctrl+z", "command z". */
export const foundBy = (query: string, action: KeyAction, map: Keymap): boolean =>
  matches(query, action.group, action.label, action.words, ...(map.get(action.id) ?? []).map(keyWords));

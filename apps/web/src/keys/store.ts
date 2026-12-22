/** The keys of the person at this computer. They are kept in this browser and never belong to a project. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mac } from '../lib/platform';
import { ACTIONS, isAction, type Place } from './catalog';
import { keptByBrowser, keymap, STANDARD, type KeyChoice, type Keymap } from './keymap';

export const useKeyChoice = create<KeyChoice>()(persist((): KeyChoice => STANDARD, { name: 'cutroom.keys', version: 1 }));

let last: { choice: KeyChoice; map: Keymap } | null = null;
/** Worked out once per change: every key press and every tooltip asks for it. */
export function currentKeys(choice: KeyChoice = useKeyChoice.getState()): Keymap {
  if (last?.choice !== choice) last = { choice, map: keymap(choice, mac) };
  return last.map;
}

export const keysOf = (id: string): readonly string[] => currentKeys().get(id) ?? [];

/** What a key does in a place, or everywhere. */
export const actionAt = (place: Place, combo: string): string | undefined => ACTIONS.find((a) => a.places.includes(place) && keysOf(a.id).includes(combo))?.id;

/** The combination to print for a shortcut: an action's first key that arrives in a browser tab too, or the combination itself. Null when the action has no key. */
export function shownKey(shortcut: string, map: Keymap = currentKeys()): string | null {
  if (!isAction(shortcut)) return shortcut;
  const keys = map.get(shortcut) ?? [];
  return keys.find((key) => !keptByBrowser(key, mac)) ?? keys[0] ?? null;
}

export const useShownKey = (shortcut: string): string | null => shownKey(shortcut, currentKeys(useKeyChoice()));

/** True while the settings wait for a key to be pressed. It must reach nothing else. */
export const recording = { on: false };

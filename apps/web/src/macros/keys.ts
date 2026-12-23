/** Which macro is on which key. That is kept in this browser, as every choice of keys is; the macros themselves are on the shelf. */
import type { ShelfItem, ShelfItemOf } from '@cutroom/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { shownKey } from '../keys/store';
import { printCombo } from '../lib/shortcuts';

export type Macro = ShelfItemOf<'macro'>;
/** The keys "edit.macro-1" to "edit.macro-9". */
export const MACRO_KEYS = 9;

/** By the id of the macro. Two may have one number: those of two clients, because no project offers both. */
export const useMacroKeys = create<{ numbers: Record<string, number> }>()(persist(() => ({ numbers: {} }), { name: 'cutroom.macros', version: 1 }));
const numbers = (): Record<string, number> => useMacroKeys.getState().numbers;

type Named = Pick<ShelfItem, 'id'>;
/** `here` are the macros that can be used in the open project. */
export const onNumber = <T extends Named>(here: readonly T[], number: number): T | undefined => here.find((m) => numbers()[m.id] === number);

export function giveNumber(id: string, number: number | null, here: readonly Named[]): void {
  const { [id]: _old, ...rest } = numbers();
  const kept = Object.entries(rest).filter(([other, its]) => its !== number || !here.some((m) => m.id === other));
  useMacroKeys.setState({ numbers: { ...Object.fromEntries(kept), ...(number === null ? {} : { [id]: number }) } });
}

/** A new macro gets the first free key, and one that takes the place of another gets the key of that one. */
export function firstKey(id: string, replaced: string | undefined, here: readonly Named[]): void {
  const old = replaced === undefined ? undefined : numbers()[replaced];
  const free = Array.from({ length: MACRO_KEYS }, (_, i) => i + 1).find((number) => !onNumber(here, number));
  giveNumber(id, old ?? (replaced === undefined ? (free ?? null) : null), here);
}

export const actionFor = (number: number): string => `edit.macro-${number}`;
/** "⌥1", or null when it has none. */
export function printedKey(id: string): string | null {
  const number = numbers()[id];
  const key = number === undefined ? null : shownKey(actionFor(number));
  return key && printCombo(key);
}

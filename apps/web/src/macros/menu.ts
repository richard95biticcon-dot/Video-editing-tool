/** What the menu of the selected clips offers for doing it again. */
import { short } from '../ai/agent/tool';
import type { MenuEntry } from '../ui';
import { actionFor, useMacroKeys } from './keys';
import { doAgain, macrosHere, openMacroWindow, runMacro, whyNotAgain } from './run';

export function againEntries(): MenuEntry[] {
  const why = whyNotAgain();
  const macros = macrosHere();
  const { numbers } = useMacroKeys.getState();
  return [
    { label: 'Do the last edit again', shortcut: 'edit.again', disabled: why !== undefined, ...(why ? { why } : {}), run: doAgain },
    { label: 'Macros', items: [
      ...macros.map((macro): MenuEntry => ({ label: short(macro.name), ...(numbers[macro.id] ? { shortcut: actionFor(numbers[macro.id]!) } : {}), run: () => void runMacro(macro) })),
      macros.length > 0 && 'line',
      { label: 'Make one from your last steps…', run: () => openMacroWindow({ type: 'make' }) },
      { label: 'All macros and their keys…', run: () => openMacroWindow({ type: 'all' }) },
    ] },
  ];
}

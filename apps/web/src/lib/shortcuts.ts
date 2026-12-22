/** One table for every key: the handler reads it and the help window prints it. */
export interface Shortcut {
  keys: string;
  label: string;
  group: string;
  run: (event: KeyboardEvent) => void;
  /** Also works while typing in a field. */
  always?: boolean;
  /** Extra keys that do the same but need no mention. */
  also?: string[];
}

const NAMES: Record<string, string> = { ' ': 'space', arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down', escape: 'esc', backspace: 'del', delete: 'del' };

const mac = /Mac|iPhone|iPad/.test(navigator.platform);

/** "mod+shift+z". `mod` is Command on a Mac and Control elsewhere. */
export function comboOf(event: KeyboardEvent): string {
  const key = event.key.toLowerCase();
  const name = NAMES[key] ?? (event.code === 'Space' ? 'space' : /^Digit\d$/.test(event.code) && event.shiftKey ? event.code.slice(5) : event.altKey && /^Key[A-Z]$/.test(event.code) ? event.code.slice(3).toLowerCase() : key);
  const parts = [];
  if (mac ? event.metaKey : event.ctrlKey) parts.push('mod');
  if (mac && event.ctrlKey) parts.push('ctrl');
  if (event.altKey) parts.push('alt');
  // Shift is already part of characters like "?" and "+".
  if (event.shiftKey && (name.length > 1 || /[a-z0-9]/.test(name))) parts.push('shift');
  parts.push(name);
  return parts.join('+');
}

const PRINT: Record<string, string> = { mod: mac ? '⌘' : 'Ctrl', shift: mac ? '⇧' : 'Shift', alt: mac ? '⌥' : 'Alt', ctrl: 'Ctrl', left: '←', right: '→', up: '↑', down: '↓', space: 'Space', del: '⌫', esc: 'Esc', enter: '↵', home: 'Home', end: 'End' };
export const printKeys = (keys: string): string[] => keys.split('+').map((k) => PRINT[k] ?? k.toUpperCase());
/** "⌘Z" on a Mac, "Ctrl+Z" elsewhere. */
export const printCombo = (keys: string): string => printKeys(keys).join(mac ? '' : '+');

const typing = (target: EventTarget | null): boolean => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) && !(target instanceof HTMLInputElement && /^(checkbox|radio|button|range)$/.test(target.type));

/** Listens until the returned function is called. */
export function listen(shortcuts: Shortcut[]): () => void {
  const table = new Map(shortcuts.flatMap((s) => [s.keys, ...(s.also ?? [])].map((keys) => [keys, s] as const)));
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) return;
    const shortcut = table.get(comboOf(event));
    if (!shortcut || (!shortcut.always && typing(event.target))) return;
    // Menus and dialogs have their own use for arrows, Enter and Escape.
    if (!shortcut.always && document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"]')) return;
    event.preventDefault();
    shortcut.run(event);
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}

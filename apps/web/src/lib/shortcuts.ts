import { actionOf } from '../keys/catalog';
import { Typing } from '../keys/habits';
import { keysOf, recording, shownKey } from '../keys/store';
import { mac } from './platform';

/** What an action of keys/catalog.ts does here. Its keys are looked up at every press, because a person can change them. */
export interface Shortcut {
  id: string;
  run: () => void;
  /** Also inside a window or a text field, where the action does not work otherwise. */
  always?: boolean;
  /** Only then. At other times its key belongs to whatever comes after it in the list. */
  when?: () => boolean;
}

const NAMES: Record<string, string> = { ' ': 'space', arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down', escape: 'esc', backspace: 'del', delete: 'del' };
/** What Option turns into a special character on a Mac: "alt+[" would arrive as a quotation mark. */
const PLACES: Record<string, string> = { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'", Minus: '-', Equal: '=', Backquote: '`' };

const plain = ({ altKey, code }: KeyboardEvent): string | undefined => (altKey ? (/^Key[A-Z]$/.test(code) ? code.slice(3).toLowerCase() : /^Digit\d$/.test(code) ? code.slice(5) : mac ? PLACES[code] : undefined) : undefined);

/**
 * Many keyboards outside of America have [ ] { } and \ behind Option: "[" is Option+5 on a German Mac. Then the character is
 * what was meant. In America Option writes none of these, so nothing is lost there.
 */
const written = ({ key, altKey, metaKey, ctrlKey }: KeyboardEvent): string[] => (mac && altKey && !metaKey && !ctrlKey && /^[!-/:-@[-`{-~]$/.test(key) ? [key] : []);

/** What a press can mean, the likeliest first. */
const combosOf = (event: KeyboardEvent): string[] => [...written(event), pressed(event)];
/** "mod+shift+z". `mod` is Command on a Mac and Control elsewhere. */
export const comboOf = (event: KeyboardEvent): string => combosOf(event)[0]!;

function pressed(event: KeyboardEvent): string {
  const key = event.key.toLowerCase();
  const name = NAMES[key] ?? (event.code === 'Space' ? 'space' : (plain(event) ?? key));
  const parts = [];
  if (mac ? event.metaKey : event.ctrlKey) parts.push('mod');
  if (mac && event.ctrlKey) parts.push('ctrl');
  // The key belongs to the system there, so no action has it. Without its name it would pass for the bare letter.
  if (!mac && event.metaKey) parts.push('meta');
  if (event.altKey) parts.push('alt');
  // Shift is already part of characters like "?" and "+".
  if (event.shiftKey && (name.length > 1 || /[a-z0-9]/.test(name))) parts.push('shift');
  parts.push(name);
  return parts.join('+');
}

const PRINT: Record<string, string> = { mod: mac ? '⌘' : 'Ctrl', shift: mac ? '⇧' : 'Shift', alt: mac ? '⌥' : 'Alt', ctrl: 'Ctrl', left: '←', right: '→', up: '↑', down: '↓', space: 'Space', del: '⌫', esc: 'Esc', enter: '↵', home: 'Home', end: 'End', pageup: 'Page up', pagedown: 'Page down' };
const SPOKEN: Record<string, string> = { mod: mac ? 'cmd command' : 'ctrl control', alt: 'alt option', del: 'delete backspace', esc: 'escape', enter: 'return enter' };
/** The key "+" is written like the sign between two keys. */
const partsOf = (keys: string): string[] => (keys === '+' ? ['+'] : keys.endsWith('++') ? [...keys.slice(0, -2).split('+'), '+'] : keys.split('+'));
export const printKeys = (keys: string): string[] => partsOf(keys).map((k) => PRINT[k] ?? k.toUpperCase());
/** "⌘Z" on a Mac, "Ctrl+Z" elsewhere. */
export const printCombo = (keys: string): string => printKeys(keys).join(mac ? '' : '+');
/** For sentences: " with I and O", the keys that are really set. Empty when one of the actions has none. */
export function withKeys(...ids: string[]): string {
  const keys = ids.map((id) => shownKey(id));
  return keys.every((key) => key !== null) ? ` with ${keys.map(printCombo).join(' and ')}` : '';
}
/** How people type a combination when they look for it. */
export const keyWords = (keys: string): string => `${printCombo(keys)} ${partsOf(keys).map((k) => SPOKEN[k] ?? k).join(' ')}`;

const typing = (target: EventTarget | null): boolean => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) && !(target instanceof HTMLInputElement && /^(checkbox|radio|button|range)$/.test(target.type));

/** Menus and dialogs have their own use for arrows, Enter and Escape. */
export const somethingOpen = (): boolean => document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"]') !== null;

export interface Listener {
  /** A single key was pressed after a pause: from here on it may become a word. */
  first?(): void;
  /** Letters came like a word, though no field was open for them. The next ones do nothing until there is a pause. */
  word?(): void;
  /** Nothing here listens to this key. */
  unknown?(combo: string): void;
}

/** Listens until the returned function is called. */
export function listen(shortcuts: readonly Shortcut[], { first, word, unknown }: Listener = {}): () => void {
  const letters = new Typing();
  const on = (always: boolean) => (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || recording.on) return;
    const combos = combosOf(event);
    const shortcut = combos.flatMap((combo) => shortcuts.find((s) => (s.always ?? actionOf(s.id)?.always ?? false) === always && keysOf(s.id).includes(combo) && (s.when?.() ?? true)) ?? [])[0];
    if (!always && (typing(event.target) || somethingOpen())) return;
    if (!always && word && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const before = letters.noticed;
      if (letters.add(event.key, event.timeStamp, !!shortcut)) {
        // A space would press the button that was clicked last.
        event.preventDefault();
        return before ? undefined : word();
      }
      if (letters.first) first?.();
    }
    if (!shortcut) return always ? undefined : unknown?.(combos[0]!);
    event.preventDefault();
    shortcut.run();
  };
  // Many fields keep their keys to themselves. What works inside of them too has to be caught before it gets there.
  const [everywhere, elsewhere] = [on(true), on(false)];
  window.addEventListener('keydown', everywhere, true);
  window.addEventListener('keydown', elsewhere);
  return () => {
    window.removeEventListener('keydown', everywhere, true);
    window.removeEventListener('keydown', elsewhere);
  };
}

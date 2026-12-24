import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const kept = new Map<string, string>();
  Object.assign(globalThis, {
    HTMLElement: class {}, localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value), removeItem: (key: string) => kept.delete(key) },
    document: { querySelector: () => null, addEventListener() {} },
  });
});
vi.mock('./platform', () => ({ mac: true }));

const { comboOf, listen } = await import('./shortcuts');

const heard = new Set<(event: KeyboardEvent) => void>();
beforeEach(() => vi.stubGlobal('window', { addEventListener: (_: string, on: (event: KeyboardEvent) => void) => heard.add(on), removeEventListener: (_: string, on: (event: KeyboardEvent) => void) => heard.delete(on) }));
afterEach(() => vi.unstubAllGlobals());

const press = (key: string, code: string, held: Partial<KeyboardEvent> = {}): KeyboardEvent =>
  ({ key, code, altKey: false, shiftKey: false, metaKey: false, ctrlKey: false, defaultPrevented: false, isComposing: false, target: null, timeStamp: 0, preventDefault() {}, ...held }) as KeyboardEvent;

it('reads the keys of a Mac by where they are, because Option writes other characters', () => {
  expect(comboOf(press('©', 'KeyG', { altKey: true }))).toBe('alt+g');
  expect(comboOf(press('∞', 'Digit5', { altKey: true }))).toBe('alt+5');
  expect(comboOf(press('“', 'BracketLeft', { altKey: true }))).toBe('alt+[');
  expect(comboOf(press('z', 'KeyZ', { metaKey: true, shiftKey: true }))).toBe('mod+shift+z');
  // The key that says "delete" on a MacBook.
  expect(comboOf(press('Backspace', 'Backspace', { shiftKey: true }))).toBe('shift+del');
});

it('takes a character that needs Option on this keyboard for what was meant, and the keys for it otherwise', () => {
  const done: string[] = [];
  const stop = listen([{ id: 'edit.trim-start', run: () => done.push('trim') }, { id: 'edit.macro-3', run: () => done.push('macro 3') }, { id: 'edit.macro-5', run: () => done.push('macro 5') }]);
  const type = (event: KeyboardEvent) => { for (const on of heard) on(event); };
  type(press('[', 'Digit5', { altKey: true })); // German
  type(press('#', 'Digit3', { altKey: true })); // British, where "#" does nothing by itself
  type(press('∞', 'Digit5', { altKey: true })); // American
  expect(done).toEqual(['trim', 'macro 3', 'macro 5']);
  stop();
  expect(heard.size).toBe(0);
});

it('goes to the start with Command and an arrow, where a MacBook has no key for it', () => {
  const done: string[] = [];
  listen([{ id: 'edit.start', run: () => done.push('start') }, { id: 'edit.end', run: () => done.push('end') }]);
  for (const on of heard) {
    on(press('ArrowLeft', 'ArrowLeft', { metaKey: true }));
    on(press('ArrowRight', 'ArrowRight', { metaKey: true }));
  }
  expect(done).toEqual(['start', 'end']);
});

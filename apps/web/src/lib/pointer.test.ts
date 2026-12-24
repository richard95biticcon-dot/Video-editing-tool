import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { dragPointer, type Handlers } from './pointer';

type Listener = (event: Event) => void;
const heard = new Map<string, Set<Listener>>();

beforeEach(() => {
  heard.clear();
  vi.stubGlobal('window', {
    addEventListener: (type: string, listener: Listener) => heard.set(type, (heard.get(type) ?? new Set()).add(listener)),
    removeEventListener: (type: string, listener: Listener) => heard.get(type)?.delete(listener),
  });
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => vi.unstubAllGlobals());

const held = new EventTarget();
/** Whether somebody kept the browser from doing what it does by itself. */
function fire(type: string, clientX = 0): boolean {
  let stopped = false;
  for (const listener of [...(heard.get(type) ?? [])]) listener({ type, pointerId: 1, clientX, clientY: 0, target: held, preventDefault: () => { stopped = true; } } as unknown as Event);
  return stopped;
}
const down = (handlers: Handlers) => dragPointer({ clientX: 0, clientY: 0, pointerId: 1, currentTarget: held }, handlers);

it('tells a click from a drag', () => {
  const seen: string[] = [];
  const handlers: Handlers = { start: () => void seen.push('start'), move: ({ dx }) => seen.push(`move ${dx}`), end: () => seen.push('end'), click: () => seen.push('click') };
  down(handlers);
  fire('pointermove', 2);
  fire('pointerup', 2);
  down(handlers);
  fire('pointermove', 9);
  fire('pointerup', 12);
  expect(seen).toEqual(['click', 'start', 'move 12', 'end']);
});

it('marks no text of the page and lets the browser drag nothing away, until it is over', () => {
  down({ move: () => {} });
  expect([fire('selectstart'), fire('dragstart')]).toEqual([true, true]);
  fire('pointerup');
  expect([fire('selectstart'), fire('dragstart')]).toEqual([false, false]);
});

import { beforeEach, expect, it, vi } from 'vitest';
import { keepDrafts } from './keep';

const kept = new Map<string, string>();
let room = Infinity;
const setItem = vi.fn((name: string, value: string) => {
  if (value.length > room) throw new DOMException('Full', 'QuotaExceededError');
  kept.set(name, value);
});
vi.stubGlobal('localStorage', { getItem: (name: string) => kept.get(name) ?? null, removeItem: (name: string) => kept.delete(name), setItem });
beforeEach(() => {
  kept.clear();
  setItem.mockClear();
  room = Infinity;
});

const drafts = { old: 'x'.repeat(400), middle: 'x'.repeat(400), new: 'x'.repeat(400) };
const saved = () => Object.keys(JSON.parse(kept.get('dub') ?? '{"state":{"drafts":{}}}').state.drafts);

it('gives up the oldest drafts when the browser has no room left', () => {
  room = 1000;
  keepDrafts().setItem('dub', { state: { drafts }, version: 1 });
  expect(saved()).toEqual(['middle', 'new']);
});

it('goes on without a word when not even one fits', () => {
  room = 100;
  const storage = keepDrafts();
  expect(() => storage.setItem('dub', { state: { drafts }, version: 1 })).not.toThrow();
  expect(saved()).toEqual([]);
  room = 0;
  expect(() => storage.setItem('dub', { state: { drafts: { ...drafts } }, version: 1 })).not.toThrow();
});

it('writes only when a draft has changed, and reads back what it wrote', () => {
  const storage = keepDrafts();
  storage.setItem('dub', { state: { drafts }, version: 1 });
  storage.setItem('dub', { state: { drafts }, version: 1 });
  expect(setItem).toHaveBeenCalledTimes(1);
  expect(storage.getItem('dub')).toEqual({ state: { drafts }, version: 1 });
  expect(storage.getItem('nothing')).toBeNull();
});

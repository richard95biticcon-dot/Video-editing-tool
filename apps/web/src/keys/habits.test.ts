import { describe, expect, it } from 'vitest';
import { Typing, knownElsewhere } from './habits';
import { STANDARD, keymap } from './keymap';

describe('a key from another editor', () => {
  const map = keymap(STANDARD, false);
  it('says what it does there, when it does nothing here', () => {
    expect(knownElsewhere('mod+b', map, false)).toMatchObject({ action: { id: 'edit.split' }, editors: ['DaVinci Resolve', 'Final Cut Pro', 'CapCut'] });
    expect(knownElsewhere('mod+k', map, false)).toBeNull();
    expect(knownElsewhere('mod+alt+y', map, false)).toBeNull();
  });
  it('says nothing once those keys are chosen', () => expect(knownElsewhere('mod+b', keymap({ set: 'capcut', own: {} }, false), false)).toBeNull());
});

describe('typing beside a field', () => {
  const type = (text: string, gap: number, unknown = '#06') => {
    const typing = new Typing();
    return [...text].findIndex((key, i) => typing.add(key, 1000 + i * gap, !unknown.includes(key)));
  };
  it('is noticed at the third different letter when it is fast', () => {
    expect(type('brighter', 150)).toBe(2);
    // L is one of the keys for shuttling.
    expect(type('hello', 200)).toBe(4);
  });
  it('is noticed when it is slow, as soon as a sign comes that is no command', () => expect(type('#fff6e5', 400)).toBe(4));
  it('is not mistaken for commands: the same key again and again, shuttling, a cut now and then', () => {
    expect(type('qqqqqqqq', 100)).toBe(-1);
    expect(type('jjkllkj', 120)).toBe(-1);
    expect(type('sqwsqw', 700)).toBe(-1);
    expect(type('vsq', 300)).toBe(-1);
  });
  it('takes the space between two words with it, and leaves any other one to the player', () => {
    const typing = new Typing();
    expect(typing.add(' ', 0, true)).toBe(false);
    expect([...'cat sat'].map((key, i) => typing.add(key, 1000 + i * 100, true))).toEqual([false, false, true, true, true, true, true]);
    expect(typing.add(' ', 3000, true)).toBe(false);
  });
  it('goes on until there is a pause, then commands work again', () => {
    const typing = new Typing();
    expect([...'cat'].map((key, i) => typing.add(key, i * 100, true))).toEqual([false, false, true]);
    expect(typing.add('s', 500, true)).toBe(true);
    expect(typing.add('s', 1200, true)).toBe(false);
    expect(typing.first).toBe(true);
  });
});

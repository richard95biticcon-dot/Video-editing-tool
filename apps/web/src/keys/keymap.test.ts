import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACTIONS, actionOf, isAction } from './catalog';
import { assign, clashes, keptByBrowser, keymap, meet, putBack, readKeys, STANDARD, startFrom, suits, writeKeys, type KeyChoice, type Keymap } from './keymap';
import { KEY_SETS } from './sets';

const choice = (set: string, own: KeyChoice['own'] = {}): KeyChoice => ({ set, own });
const everySet = ['standard', ...KEY_SETS.map((s) => s.id)].flatMap((set) => [true, false].map((mac) => ({ set, mac })));

/** Two actions on one key where both would listen: only one of them could ever work. */
const doubled = (map: Keymap): string[] =>
  ACTIONS.flatMap((a, i) => ACTIONS.slice(i + 1).flatMap((b) => (meet(a, b) ? (map.get(a.id) ?? []).filter((key) => map.get(b.id)?.includes(key)).map((key) => `${key}: ${a.id} and ${b.id}`) : [])));

describe('the ready-made sets', () => {
  it('only name functions this app has', () => {
    expect(KEY_SETS.flatMap((s) => Object.keys(s.keys).filter((id) => !isAction(id)).map((id) => `${s.id}: ${id}`))).toEqual([]);
  });

  it('give every key exactly what they promise, without a clash of their own', () => {
    for (const { set, mac } of everySet.filter((s) => s.set !== 'standard')) {
      const map = keymap(choice(set), mac);
      const lost = Object.entries(KEY_SETS.find((s) => s.id === set)!.keys).flatMap(([id, keys]) =>
        (typeof keys === 'string' ? keys : mac ? keys.mac : keys.other).split(' ').filter((key) => key && !map.get(id)?.includes(key)).map((key) => `${set}: ${id} lost ${key}`));
      expect(lost).toEqual([]);
    }
  });

  it.each(everySet)('$set (Mac: $mac) never gives one key two meanings in one place', ({ set, mac }) => {
    expect(doubled(keymap(choice(set), mac))).toEqual([]);
  });

  it.each(everySet)('$set (Mac: $mac) keeps the everyday functions on some key', ({ set, mac }) => {
    const map = keymap(choice(set), mac);
    const bare = ['edit.play', 'edit.split', 'edit.trim-start', 'edit.trim-end', 'edit.delete', 'edit.ripple-delete', 'edit.copy', 'edit.paste', 'edit.mark-in', 'edit.mark-out', 'edit.tool-select', 'edit.tool-blade', 'edit.zoom-in', 'edit.zoom-out', 'edit.zoom-fit', 'viewer.insert', 'viewer.overwrite', 'app.search', 'app.ask', 'app.undo', 'app.redo', 'app.export', 'app.keys'].filter((id) => !map.get(id)?.length);
    expect(bare).toEqual([]);
  });

  it('leaves the arrows, Enter and Escape of lists and text fields alone', () => {
    for (const { set, mac } of everySet) for (const a of ACTIONS) if (a.fixed) expect(keymap(choice(set), mac).get(a.id)).toEqual(a.keys);
  });
});

describe('layers', () => {
  it('puts a person\'s own key above the set, and the set above the standard', () => {
    expect(keymap(choice('premiere'), false).get('edit.split')).toEqual(['mod+k']);
    expect(keymap(choice('premiere', { 'edit.split': ['h'] }), false).get('edit.split')).toEqual(['h']);
    // The set says nothing about playing backwards, so the standard stays.
    expect(keymap(choice('premiere'), false).get('edit.backwards')).toEqual(['j']);
  });

  it('takes a standard key away from what is less important than the set', () => {
    // In Premiere, mod+D is the transition. Duplicate has nothing left there, and says so instead of fighting for it.
    const map = keymap(choice('premiere'), false);
    expect(map.get('edit.transition')).toEqual(['mod+d']);
    expect(map.get('edit.duplicate')).toEqual([]);
  });

  it('lets the source viewer use a key of the timeline, because only one of them listens', () => {
    const map = keymap(STANDARD, false);
    expect(map.get('viewer.insert')).toEqual([',']);
    expect(map.get('edit.slip-back')).toEqual([',']);
    expect(clashes(map, 'viewer.insert', ',')).toEqual([]);
  });

  it('writes the keys of a Mac and of other computers where they differ', () => {
    expect(keymap(choice('premiere'), true).get('edit.nudge-back')).toEqual(['mod+left']);
    expect(keymap(choice('premiere'), false).get('edit.nudge-back')).toEqual(['alt+left']);
  });
});

describe('changing a key', () => {
  it('takes the key from what had it, and says beforehand what that is', () => {
    expect(clashes(keymap(STANDARD, false), 'edit.duplicate', 's').map((a) => a.id)).toEqual(['edit.split']);
    const next = assign(STANDARD, 'edit.duplicate', ['s'], false);
    const map = keymap(next, false);
    expect(map.get('edit.duplicate')).toEqual(['s']);
    expect(map.get('edit.split')).toEqual(['c']);
    expect(doubled(map)).toEqual([]);
  });

  it('sees that a key of the whole app is taken in every place', () => {
    expect(clashes(keymap(STANDARD, false), 'app.search', 'k').map((a) => a.id).sort()).toEqual(['edit.pause', 'moments.keep', 'trim.here']);
  });

  it('remembers one change as one, so another set underneath keeps everything the person left alone', () => {
    const mine = assign(STANDARD, 'edit.duplicate', ['s'], false);
    expect(mine.own).toEqual({ 'edit.duplicate': ['s'] });
    const map = keymap(startFrom(mine, 'premiere', false), false);
    expect(map.get('edit.duplicate')).toEqual(['s']);
    expect(map.get('edit.split')).toEqual(['mod+k']);
    // Snapping sits on S in Premiere, and the person wanted S for something else.
    expect(map.get('edit.snapping')).toEqual([]);
    // What the new set does anyway is no change any more.
    expect(startFrom(assign(STANDARD, 'edit.split', ['mod+k'], false), 'premiere', false).own).toEqual({});
  });

  it('can leave an action without a key', () => {
    const map = keymap(assign(STANDARD, 'edit.freeze', [], false), false);
    expect(map.get('edit.freeze')).toEqual([]);
  });

  it('puts back the usual keys, also when another action had been given one of them', () => {
    const changed = assign(STANDARD, 'edit.duplicate', ['s'], false);
    const back = putBack(changed, 'edit.split', false);
    const map = keymap(back, false);
    expect(map.get('edit.split')).toEqual(['s', 'c']);
    expect(map.get('edit.duplicate')).toEqual([]);
    expect(putBack(back, 'edit.duplicate', false)).toEqual(STANDARD);
  });

  it('remembers only what differs, so a change and back leaves nothing behind', () => {
    const there = assign(choice('resolve'), 'edit.marker', ['h'], false);
    expect(there.own).toEqual({ 'edit.marker': ['h'] });
    expect(assign(there, 'edit.marker', ['m'], false)).toEqual(choice('resolve'));
  });

  it('never takes a key from a list or a text field', () => {
    const next = assign(STANDARD, 'app.ask', ['enter'], false);
    expect(clashes(keymap(STANDARD, false), 'app.ask', 'enter').every((a) => a.fixed)).toBe(true);
    expect(keymap(next, false).get('library.add')).toEqual(['enter']);
    expect(keymap(next, false).get('app.ask')).toEqual([]);
  });
});

describe('keys that cannot work', () => {
  it('are bare letters on what also works in text fields: nobody could type any more', () => {
    const search = actionOf('app.search')!;
    expect(['k', 'shift+k', 'space', '/'].filter((key) => suits(search, key))).toEqual([]);
    expect(['mod+k', 'alt+k', 'mod+shift+k', 'f2', 'shift+f2', 'alt+space'].filter((key) => !suits(search, key))).toEqual([]);
    expect(suits(actionOf('edit.split')!, 'k')).toBe(true);
    // Also not from a file that somebody wrote by hand.
    expect(keymap(choice('standard', { 'app.search': ['k', 'mod+g'] }), false).get('app.search')).toEqual(['mod+g']);
  });

  it('are the ones a browser keeps for its tabs', () => {
    expect(['mod+t', 'mod+w', 'mod+shift+n'].every((key) => keptByBrowser(key, false))).toBe(true);
    expect(['t', 'mod+k', 'mod+h', 'mod+alt+t'].some((key) => keptByBrowser(key, false))).toBe(false);
    expect(keptByBrowser('mod+h', true)).toBe(true);
  });
});

describe('keys as a file', () => {
  it('come back as they were', () => {
    const mine = assign(assign(choice('capcut'), 'edit.freeze', ['h'], false), 'edit.marker', ['f8'], false);
    expect(readKeys(writeKeys(mine), false)).toEqual({ choice: mine, unknown: 0 });
  });

  it('skip functions this version does not have, and count them', () => {
    const text = JSON.stringify({ kind: 'cutroom-keys', version: 1, set: 'something newer', own: { 'edit.freeze': ['h'], 'edit.teleport': ['j'] } });
    expect(readKeys(text, false)).toEqual({ choice: choice('standard', { 'edit.freeze': ['h'] }), unknown: 1 });
  });

  it('say what is wrong with any other file', () => {
    expect(() => readKeys('PK\u0003', false)).toThrow('cannot be read');
    expect(() => readKeys('{"kind":"something else","own":{}}', false)).toThrow('holds no keys');
    expect(() => readKeys('null', false)).toThrow('holds no keys');
    expect(readKeys(JSON.stringify({ kind: 'cutroom-keys', own: { 'edit.freeze': 'h', 'edit.marker': [7], 'edit.split': ['a b'] } }), false).choice).toEqual(STANDARD);
  });
});

describe('the whole app', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) && !f.name.includes('.test.') ? [join(dir, f.name)] : []));
  const text = files(join(import.meta.dirname, '..')).map((file) => readFileSync(file, 'utf8')).join('\n');

  it('only names actions that exist', () => {
    const named = [...text.matchAll(/['"]((?:edit|trim|viewer|library|transcript|copilot|moments|review|hooks|app)\.[a-z][a-z-]*[a-z])['"]/g)].map((m) => m[1]!);
    expect(named.length).toBeGreaterThan(50);
    expect([...new Set(named)].filter((id) => !actionOf(id))).toEqual([]);
  });

  it('does something with every key it lists', () => {
    const idle = ACTIONS.filter((a) => !a.fixed && !new RegExp(`['"]${a.id.replace('.', '\\.')}['"]`).test(text.replace(/export const KEY_SETS[\s\S]*?\n\];/, ''))).map((a) => a.id);
    expect(idle).toEqual([]);
  });
});

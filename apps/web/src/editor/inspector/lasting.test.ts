import { expect, it } from 'vitest';
import { Editor } from '../../../../../packages/core/src/commands/testing';
import { endTogether, lengthEdits, lengthOf } from './lasting';

/** A closing card: a colour, a line over all of it and one that comes a second later, and beside them two photos in a row. */
function ad() {
  const e = new Editor();
  const photos = [0, 1].map(() => e.run('add_clip', { assetId: 'ast_still', duration: 3 }).clipId as string);
  const card = e.run('add_solid', { color: '#123456', at: 6, duration: 3, role: 'overlay', mode: 'place' }).clipId as string;
  const [whole, late] = ([[6, 3], [7, 2]] as const).map(([at, duration]) => e.run('add_text', { text: 'Shop now', at, duration }).clipId as string) as [string, string];
  const type = (ids: string[], seconds: number) => {
    for (const { name, input } of lengthEdits(e.project, ids.map((id) => e.clip(id)), seconds, false)) e.run(name as 'trim_clip', input as never);
    return ids.map((id) => [e.clip(id).start / 30, (e.clip(id).start + e.clip(id).duration) / 30]);
  };
  return { e, photos, card, whole, late, type, of: (...ids: string[]) => ids.map((id) => e.clip(id)) };
}

it('knows one length for what ends together, and none for clips that differ', () => {
  const { photos, card, whole, late, of } = ad();
  expect(endTogether(of(card, whole, late))).toBe(true);
  expect(lengthOf(of(late, card, whole))).toBe(90);
  expect(endTogether(of(...photos))).toBe(false);
  expect(lengthOf(of(...photos))).toBe(90);
  expect(lengthOf(of(photos[0]!, late))).toBeNull();
  expect(endTogether(of(card))).toBe(false);
});

it('moves the end of what ends together', () => {
  const { card, whole, late, type } = ad();
  expect(type([late, whole, card], 4.5)).toEqual([[7, 10.5], [6, 10.5], [6, 10.5]]);
});

it('gives each of several others this length, and leaves no gap between them', () => {
  const { photos, type } = ad();
  expect(type(photos, 1.5)).toEqual([[0, 1.5], [1.5, 3]]);
  expect(type(photos, 2)).toEqual([[0, 2], [2, 4]]);
});

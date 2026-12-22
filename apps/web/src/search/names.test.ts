import { EFFECTS, LOOKS, TITLE_PRESETS } from '@cutroom/core';
import { expect, it } from 'vitest';
import { SHAPES } from '../editor/panels/elements/build';
import { ALSO } from './names';

it('gives other names only to things that exist', () => {
  const ids = new Set(([['effect', EFFECTS], ['look', LOOKS], ['title', TITLE_PRESETS], ['element', SHAPES]] as [string, readonly { id: string }[]][]).flatMap(([kind, list]) => list.map(({ id }) => `${kind}.${id}`)));
  expect(Object.keys(ALSO).filter((id) => !ids.has(id))).toEqual([]);
});

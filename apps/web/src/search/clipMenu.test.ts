import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { CLIP_MENU } from './clipMenu';

it('names only what the menu of a clip really has', () => {
  const menu = readFileSync(join(import.meta.dirname, '../editor/timeline/menus.ts'), 'utf8');
  // The speeds are written there as numbers.
  const missing = Object.keys(CLIP_MENU).map((label) => label.split(': ').at(-1)!).filter((label) => !/^\d+%$/.test(label) && !menu.includes(`'${label}'`));
  expect(missing).toEqual([]);
});

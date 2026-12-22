import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { CLIP_MENU } from './clipMenu';

it('names only what the menu of a clip really has', () => {
  const menu = ['timeline/menus.ts', 'cameras/actions.ts', 'cameraScreen.ts'].map((file) => readFileSync(join(import.meta.dirname, '../editor', file), 'utf8')).join();
  // The speeds are written there as numbers.
  const missing = Object.keys(CLIP_MENU).map((label) => label.split(': ').at(-1)!).filter((label) => !/^\d+%$/.test(label) && !menu.includes(`'${label}'`));
  expect(missing).toEqual([]);
});

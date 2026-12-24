import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { CLIP_MENU, TRACK_MENU } from './clipMenu';

const written = (...files: string[]): string => files.map((file) => readFileSync(join(import.meta.dirname, '../editor', file), 'utf8')).join();

it('names only what the menu of a clip really has', () => {
  const menu = written('timeline/menus.ts', 'timeline/leads.ts', 'cameras/actions.ts', 'cameraScreen.ts', 'splitScreen.ts', 'titleStyles.ts', 'behind.ts', 'inside.ts', 'tidy.ts', 'musicFit.ts', 'studioVoice.ts', 'inspector/doors.tsx');
  // The speeds are written there as numbers.
  const missing = Object.keys(CLIP_MENU).map((label) => label.split(': ').at(-1)!).filter((label) => !/^\d+%$/.test(label) && !menu.includes(`'${label}'`) && !menu.includes(`'${label}…'`));
  expect(missing).toEqual([]);
});

it('names only what the menu of a track really has', () => {
  const menu = written('timeline/TrackHeader.tsx');
  expect(Object.keys(TRACK_MENU).filter((label) => !menu.includes(`'${label}'`))).toEqual([]);
});

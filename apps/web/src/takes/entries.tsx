/** The way to other takes, in menus. */
import { isPictured, type Asset, type Clip } from '@cutroom/core';
import { Columns2 } from 'lucide-react';
import { getProject } from '../state/project';
import type { MenuEntry } from '../ui';
import { openTakes, openTakesOf } from './store';
import { canStand, LEAST, MOST, versionsOf } from './which';

/** How many takes of a shot there are, with this one, and with those that stay with its clip. */
export const takesKnown = (asset: Asset, clip?: Clip): number => (canStand(asset) ? versionsOf(getProject().assets, asset, clip).length : 0);

export function clipTakes(clip: Clip, asset: Asset | undefined): MenuEntry {
  if (!asset || !isPictured(asset) || clip.kind === 'audio') return null;
  const known = takesKnown(asset, clip);
  return { label: known >= LEAST ? `Compare takes (${known})` : 'Compare with another take…', disabled: !canStand(asset), why: 'Its file is not ready.', run: () => openTakesOf(asset, clip.id) };
}

export function fileTakes(files: readonly Asset[]): MenuEntry {
  const icon = <Columns2 size={14} />;
  const [first, ...others] = files.filter(canStand);
  if (!first) return null;
  if (others.length) return { label: 'Compare side by side', icon, disabled: others.length >= MOST, why: `${MOST} at once is the most.`, run: () => openTakes([first, ...others].map((a) => a.id)) };
  const known = takesKnown(first);
  return known >= LEAST ? { label: `Compare takes (${known})`, icon, run: () => openTakesOf(first) } : null;
}

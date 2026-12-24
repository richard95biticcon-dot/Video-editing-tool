/** Puts things where they can be seen and read: the parts of a card, words, captions. The menu of a clip and the search share it. */
import { shotAt, shotParts, type Clip } from '@cutroom/core';
import { getProject, getSequence, run } from '../state/project';
import type { MenuEntry } from '../ui';
import { hasOthers, onEndCard, openSharing } from './endCard/sharing';
import { secondsOf } from './timeline/view';

const middle = (clip: Clip): number => clip.start + Math.floor(clip.duration / 2);

/** The card, or the shot with a logo, words or a button on it, that all of these clips are parts of. */
function shotOf(clips: Clip[]) {
  const shot = clips[0] && shotAt(getProject(), getSequence(), middle(clips[0]));
  if (!shot) return null;
  const card = shot.ground.kind === 'solid';
  const parts = new Set([...shotParts(shot), ...(card ? [shot.ground] : [])].map((c) => c.id));
  return parts.size > (card ? 1 : 0) && clips.every((c) => parts.has(c.id)) ? { at: shot.ground.start, card } : null;
}

export const makeReadable = (clipIds?: string[]): void => void run('make_readable', clipIds ? { clipIds } : {});
export const clearCaptions = (): void => void run('place_captions', {});
export const arrangeCards = (): void => void run('arrange_shot', {});

const shown = (): Clip[] => getSequence().tracks.flatMap((t) => (t.kind === 'video' && !t.hidden ? t.clips.filter((c) => c.enabled) : []));
export const wordsHere = (): boolean => shown().some((c) => c.text || c.caption);
export const captionsHere = (): boolean => shown().some((c) => c.caption);
export const cardsHere = (): boolean => shown().some((c) => c.kind === 'solid' && !!shotOf([c]));

/** For the menu of one or several clips. */
export function tidyEntries(clips: Clip[]): MenuEntry[] {
  const shot = shotOf(clips);
  const ids = clips.map((c) => c.id);
  return [
    shot && { label: shot.card ? 'Arrange this card' : 'Arrange what lies on this shot', run: () => void run('arrange_shot', { at: secondsOf(shot.at) }) },
    hasOthers() && onEndCard(ids) && { label: 'Same end card in other videos', run: () => openSharing() },
    clips.length > 0 && clips.every((c) => c.text || c.caption) && { label: 'Make it readable', run: () => makeReadable(ids) },
    clips.length > 0 && clips.every((c) => c.caption) && { label: 'Put captions in the clear', run: clearCaptions },
  ];
}

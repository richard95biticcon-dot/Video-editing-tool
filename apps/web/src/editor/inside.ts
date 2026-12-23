/** Layers that are seen through one another: what lies above a clip, and the way to put something inside another one. The menu, the search and the Inspector share it. */
import { clipEnd, findClip, seenThrough, trackAbove, windowsOver, type Clip, type Sequence } from '@cutroom/core';
import { pickAsset } from '../kit';
import { showError } from '../state/app';
import { getSequence, run } from '../state/project';
import type { MenuEntry } from '../ui';

const HOLLOW: ReadonlySet<Clip['kind']> = new Set(['text', 'shape', 'image', 'card']);
/** Something with an outline that a picture can fill. */
export const takesPicture = (clip: Clip): boolean => HOLLOW.has(clip.kind) && !clip.inside;

export interface Through {
  /** What the clips are seen through, and what is seen through them. */
  windows: Clip[];
  shown: Clip[];
  /** Whose place is meant. A title is linked with what fills it, so both are mostly selected together, and the title is the window then. */
  meant: Clip[];
  /** The one that a picture can be put in. */
  hollow?: Clip | undefined;
  /** Something lies right above what is meant, whether it serves as a window or not. */
  above: boolean;
}

export function throughOf(seq: Sequence, ids: readonly string[]): Through {
  const found = ids.flatMap((id) => findClip(seq, id) ?? []);
  const windows = [...new Set(found.flatMap(({ clip, track }) => windowsOver(seq, clip, track)))];
  const shown = [...new Set(found.flatMap(({ clip, track }) => seenThrough(seq, clip, track)))];
  const meant = found.filter(({ clip }) => !windows.includes(clip));
  const holes = found.length > 1 ? found.filter(({ clip }) => windows.includes(clip)) : found;
  return {
    windows, shown, meant: meant.map(({ clip }) => clip), hollow: holes.length === 1 && takesPicture(holes[0]!.clip) ? holes[0]!.clip : undefined,
    above: meant.length > 0 && meant.every(({ clip, track }) => !!trackAbove(seq, track)?.clips.some((c) => c.enabled && c.start < clipEnd(clip) && clipEnd(c) > clip.start)),
  };
}

export const letGo = (shown: readonly Clip[]): void => void run('show_inside', { clipIds: shown.map((c) => c.id), by: 'off' });

/** Asks for a video or a picture, and shows it inside a title, a shape or a logo. */
export const fillWith = (clip: Clip): Promise<void> => pickAsset({ title: `What should show inside "${clip.name}"?`, about: 'It fills the shape for as long as that is on screen.', kinds: ['video', 'image'], fits: (a) => a.id !== clip.assetId })
  .then((assetId) => void (assetId && run('fill_letters', { clipId: clip.id, assetId })), showError);

/** For the menu of one or several clips. */
export function insideEntries(clips: Clip[]): MenuEntry[] {
  if (!clips.length || clips.some((c) => c.kind === 'audio' || c.kind === 'caption')) return [];
  const { shown, meant, hollow, above } = throughOf(getSequence(), clips.map((c) => c.id));
  const on = meant.every((c) => c.inside);
  return [
    hollow && { label: shown.length ? 'Put something else in it…' : 'Put a picture or video in it…', run: () => void fillWith(hollow) },
    (on || (above && !meant.every((c) => c.text))) && { label: 'Show only inside the layer above', checked: on, run: () => void run('show_inside', { clipIds: meant.map((c) => c.id), by: on ? 'off' : 'shape' }) },
    shown.length > 0 && !on && { label: 'Show nothing through it any more', run: () => letGo(shown) },
  ];
}

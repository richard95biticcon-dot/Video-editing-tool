/** Masks drawn by hand: what one is at the playhead, and the one that is being drawn. */
import { findClip, type Clip, type MaskPoint } from '@cutroom/core';
import { create } from 'zustand';
import { toast } from '../../state/app';
import { perProject } from '../../state/perProject';
import { getSequence, type Edit } from '../../state/project';
import { currentSeconds, pauseOn } from '../../state/transport';
import { setView } from '../../state/view';
import { valueNow } from '../properties';
import type { Place } from './trace';

/** The box of a clip's mask as fractions of the clip, at the playhead. */
export function maskNow(clip: Clip): Record<'x' | 'y' | 'width' | 'height' | 'rotation', number> {
  const value = (key: string) => Number(valueNow(clip, `mask.${key}`));
  return { x: value('x'), y: value('y'), width: value('width'), height: value('height'), rotation: value('rotation') };
}

/** The clip on which an outline is being drawn, and its points so far as fractions of what is drawn of the clip. */
export const useDrawing = create<{ clipId: string; places: Place[] }>(() => ({ clipId: '', places: [] }));
perProject(useDrawing);

/** Waits for an outline on the picture, at the playhead or at the closest moment the clip is on screen. */
export function startDrawing(clipId: string): void {
  const clip = findClip(getSequence(), clipId)?.clip;
  if (!clip) return;
  if (clip.surface) return void toast('An outline cannot be drawn on something that lies on a surface.', { detail: 'Take it off the surface, draw the outline, and lay it back.' });
  pauseOn(clip);
  useDrawing.setState({ clipId, places: [] });
  setView({ overlay: 'draw' });
}

const within = (v: number): number => Math.min(2, Math.max(-1, v));
/** The edits that give a clip this outline. Its points are fractions of what is drawn of the clip. */
export const outlineEdits = (clipId: string, points: readonly MaskPoint[]): Edit[] => [
  { name: 'draw_mask', input: { clipId, at: currentSeconds(), points: points.map(({ x, y, round }) => ({ x: within(x), y: within(y), ...(round ? { round } : {}) })) } },
];

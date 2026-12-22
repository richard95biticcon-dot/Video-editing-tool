/**
 * What is being dragged inside the app. Browsers hide a drag's contents until it is dropped, but the timeline has to
 * show where a clip would land while it is still in the air, so the payload travels here instead.
 */
import type { Clip } from '@cutroom/core';
import type { DragEvent as ReactDragEvent } from 'react';

export type DragPayload =
  | { type: 'assets'; ids: string[] }
  /** A stretch of one file: what is marked in the source viewer, or a subclip. */
  | { type: 'part'; assetId: string; name: string; from: number; to: number; use: 'both' | 'picture' | 'sound' }
  | { type: 'transition'; id: string }
  | { type: 'effect'; id: string }
  | { type: 'look'; id: string }
  | { type: 'motion'; id: string; slot?: 'in' | 'out' | 'loop' }
  /** Anything else that changes the picture clip it is dropped on. */
  | { type: 'dress'; name: string; use: (clip: Clip) => void }
  | { type: 'text'; preset: string }
  | { type: 'shape'; shape: string }
  | { type: 'adjustment' }
  | { type: 'sequence'; id: string }
  /** Anything that makes its own clips where it is let go: a title with words, a ready combination, stock that is fetched first. */
  | { type: 'build'; kind: 'video' | 'audio'; seconds: number; build: (place: { at: number; trackId?: string; mode: 'place' | 'insert' | 'overwrite' }) => void };

let current: DragPayload | null = null;
export const dragged = (): DragPayload | null => current;

export function startDrag(event: ReactDragEvent, payload: DragPayload, label?: string): void {
  current = payload;
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData('text/plain', label ?? '');
  if (label) {
    const chip = document.createElement('div');
    chip.textContent = label;
    chip.style.cssText = 'position:fixed;top:-100px;left:0;padding:5px 10px;border-radius:6px;background:#d7f64a;color:#171c05;font:600 12px Inter Variable,sans-serif;max-width:220px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis';
    document.body.append(chip);
    event.dataTransfer.setDragImage(chip, 12, 14);
    setTimeout(() => chip.remove());
  }
}

export const endDrag = (): void => {
  current = null;
};

export const hasFiles = (event: { dataTransfer: DataTransfer | null }): boolean => !!event.dataTransfer?.types.includes('Files');

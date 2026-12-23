/** Marking something in the picture with a box, for whatever wants to follow it. */
import { findClip, type Box } from '@cutroom/core';
import { create } from 'zustand';
import type { Marked } from '../../ai/seeing';
import { getSequence, useProjectStore } from '../../state/project';
import { pauseOn } from '../../state/transport';
import { setView } from '../../state/view';

interface Marking {
  /** Null while nothing is being marked. It ends with the overlay. */
  mark: Marked | null;
  /** Whether the box is where someone wants it, or only waits in the middle of the picture. */
  placed: boolean;
  /** The clip whose settings asked for it. It may lie above the footage in which something is marked. */
  by: string;
  /** What follows it already and only needs more frames: the id of an effect, or "mask". */
  goOn?: string | undefined;
}

export const useMark = create<Marking>(() => ({ mark: null, placed: false, by: '' }));

/** Shows a box, in the middle of the picture unless one is given, at the playhead or the closest moment the clip is on screen. */
export function startMark(clipId: string, { by = clipId, goOn, box }: { by?: string; goOn?: string | undefined; box?: Box | undefined } = {}): void {
  const seq = getSequence();
  const clip = findClip(seq, clipId)?.clip;
  if (!clip) return;
  const frame = pauseOn(clip);
  const side = Math.min(seq.width, seq.height) * 0.3;
  useMark.setState({ mark: { clipId, frame, box: box ?? { cx: seq.width / 2, cy: seq.height / 2, width: side, height: side, rotation: 0 } }, placed: box !== undefined, by, goOn });
  setView({ overlay: 'mark' });
}

export const endMark = (): void => void setView({ overlay: 'transform' });

/** For what follows something: whether what is moved by hand is put right everywhere, or only from the playhead on. Meant for the clips that are selected now. */
export const useCorrections = create<{ onwards: boolean }>(() => ({ onwards: false }));
useProjectStore.subscribe((now, before) => {
  if (now.selection !== before.selection && now.selection.join() !== before.selection.join()) useCorrections.setState({ onwards: false });
});

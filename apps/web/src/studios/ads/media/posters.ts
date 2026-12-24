/** Small pictures of timelines, drawn one after the other. */
import { exactFps, sequenceDuration, type Project, type Sequence } from '@cutroom/core';
import { renderStills } from '@cutroom/engine';
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { mediaUrl } from '../../../lib/api';
import { drawnFrom, keptPictures } from '../../../lib/drawn';
import { getProject, useProject } from '../../../state/project';

/** Far enough in for the words of the hook to stand on the picture. */
const MOMENT = 0.9;
const WIDTH = 200;

const drawn = keptPictures<string>();
let queue: Promise<void> = Promise.resolve();

/** Drawing waits for its turn, so that a page full of pictures stays quick. */
export const inTurn = (work: () => Promise<void>): void => void (queue = queue.then(work).catch(() => {}));

/** The address of a picture, or null when there is none to draw. */
export async function drawFrame(project: Project, seq: Sequence, frame: number, width = WIDTH): Promise<string | null> {
  const last = Math.max(0, sequenceDuration(seq) - 1);
  const [blob] = await renderStills({ project, sequenceId: seq.id, mediaUrl, frames: [Math.min(frame, last)], width, height: Math.round((width * seq.height) / seq.width / 2) * 2, type: 'image/webp', quality: 0.86 });
  return blob ? URL.createObjectURL(blob) : null;
}

/** Null until it is drawn. The old picture stays while a changed ad is drawn again. */
export function usePoster(sequenceId: string, tracks: Project['sequences'][string]['tracks'] | undefined): string | null {
  const from = useProject(useShallow((p) => (tracks ? drawnFrom(p, tracks) : [])));
  const [url, setUrl] = useState(() => drawn.get(from) ?? null);
  useEffect(() => {
    if (!from.length) return;
    const known = drawn.get(from);
    if (known) return setUrl(known);
    let wanted = true;
    const draw = async () => {
      const project = getProject();
      const seq = project.sequences[sequenceId];
      if (!wanted || !seq) return;
      const made = await drawFrame(project, seq, Math.round(MOMENT * exactFps(seq.fps)));
      if (!made) return;
      drawn.set(from, made);
      if (wanted) setUrl(made);
    };
    const timer = setTimeout(() => inTurn(draw), 300);
    return () => {
      wanted = false;
      clearTimeout(timer);
    };
  }, [sequenceId, from]);
  return url;
}

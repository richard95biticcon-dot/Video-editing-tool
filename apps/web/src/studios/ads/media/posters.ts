/** Small pictures of the built ads, drawn one after the other. */
import { exactFps, sequenceDuration, type Project } from '@cutroom/core';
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
      const frame = Math.min(Math.round(MOMENT * exactFps(seq.fps)), Math.max(0, sequenceDuration(seq) - 1));
      const [blob] = await renderStills({ project, sequenceId, mediaUrl, frames: [frame], width: WIDTH, height: Math.round((WIDTH * seq.height) / seq.width / 2) * 2, type: 'image/webp', quality: 0.86 });
      if (!blob) return;
      const made = URL.createObjectURL(blob);
      drawn.set(from, made);
      if (wanted) setUrl(made);
    };
    const timer = setTimeout(() => (queue = queue.then(draw).catch(() => {})), 300);
    return () => {
      wanted = false;
      clearTimeout(timer);
    };
  }, [sequenceId, from]);
  return url;
}

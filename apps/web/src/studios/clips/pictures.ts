/** Small pictures of finished clips, drawn one after the other and never while something plays. */
import type { Sequence } from '@cutroom/core';
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { drawnFrom, keptPictures } from '../../lib/drawn';
import { useProject } from '../../state/project';
import { getPlayer, useTransport } from '../../state/transport';

/** Halfway through the first caption: that says more about a clip than its very first frame. */
export function posterOf(seq: Sequence): number {
  const first = seq.tracks.find((t) => t.role === 'captions')?.clips[0];
  return first ? first.start + Math.floor(first.duration / 2) : 0;
}

const drawn = keptPictures<{ width: number; height: number; url: string }>();
const pictureOf = (seq: Sequence, from: Sequence['tracks'][]): string | null => {
  const known = drawn.get(from);
  return known?.width === seq.width && known.height === seq.height ? known.url : null;
};
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let queue: Promise<void> = Promise.resolve();

/** Null until there is one. After an edit the old picture stays until the new one is ready. */
export function usePicture(seq: Sequence): string | null {
  const from = useProject(useShallow((p) => drawnFrom(p, seq.tracks)));
  const [url, setUrl] = useState(() => pictureOf(seq, from));
  useEffect(() => {
    const known = pictureOf(seq, from);
    if (known) {
      setUrl(known);
      return;
    }
    let wanted = true;
    const draw = async () => {
      while (wanted && useTransport.getState().playing) await wait(400);
      const [blob] = (wanted && await getPlayer()?.stills([posterOf(seq)], { width: 160, type: 'image/webp', quality: 0.86 }, seq.id)) || [];
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      drawn.set(from, { width: seq.width, height: seq.height, url });
      if (wanted) setUrl(url);
    };
    // Dragging and typing change a clip many times in a row. Without a picture the recording's own stays in its place.
    const timer = setTimeout(() => (queue = queue.then(draw).catch(() => {})), 500);
    return () => {
      wanted = false;
      clearTimeout(timer);
    };
  }, [from, seq.width, seq.height]);
  return url;
}

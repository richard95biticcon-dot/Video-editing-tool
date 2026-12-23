import { type Project } from '@cutroom/core';
import { renderStills } from '@cutroom/engine';
import { useEffect, useRef, useState } from 'react';
import { mediaUrl } from '../../lib/api';
import { drawnFrom } from '../../lib/drawn';

export interface Paper {
  /** May hold timelines that exist only here. */
  project: Project;
  sequenceId: string;
}

let queue: Promise<void> = Promise.resolve();

/** A picture of a timeline at a frame, null until it is drawn. The old one stays while a changed one is on its way. */
export function useStill({ project, sequenceId }: Paper, frame: number, width: number): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const seq = project.sequences[sequenceId]!;
  // Trying a row again gives new objects with the same content.
  const content = JSON.stringify([drawnFrom(project, seq.tracks), seq.background]);
  const latest = useRef(project);
  latest.current = project;
  useEffect(() => {
    const stop = new AbortController();
    const draw = async () => {
      if (stop.signal.aborted) return;
      const [blob] = await renderStills({ project: latest.current, sequenceId, mediaUrl, frames: [frame], width, height: Math.round((width * seq.height) / seq.width / 2) * 2, type: 'image/webp', quality: 0.86, signal: stop.signal });
      if (blob && !stop.signal.aborted) setUrl(URL.createObjectURL(blob));
    };
    const timer = setTimeout(() => (queue = queue.then(draw).catch(() => {})), 250);
    return () => {
      stop.abort();
      clearTimeout(timer);
    };
  }, [sequenceId, content, frame, width]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return url;
}

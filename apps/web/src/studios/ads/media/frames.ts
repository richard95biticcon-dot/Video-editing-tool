/** Frames of an ad that only exists on paper, for the cards of the storyboard: what is seen there is what comes out. The same picture is drawn once. */
import { clipEnd, exactFps, frameKey, sequenceDuration } from '@cutroom/core';
import { renderStills } from '@cutroom/engine';
import { useEffect, useMemo, useReducer, useRef } from 'react';
import { mediaUrl } from '../../../lib/api';
import type { Draft } from './draft';

export interface Moment {
  id: string;
  /** In the ad. */
  seconds: number;
}

export interface Shown {
  /** Null until it is drawn. */
  url: string | null;
  /** The ad only has a note there that says what to film. */
  empty: boolean;
}

const WIDTH = 320;
/** More than any storyboard has. The oldest go first. */
const KEPT = 200;
const drawn = new Map<string, string>();
let queue: Promise<void> = Promise.resolve();

function keep(key: string, picture: Blob): void {
  drawn.set(key, URL.createObjectURL(picture));
  for (const [old, url] of drawn) {
    if (drawn.size <= KEPT) return;
    drawn.delete(old);
    URL.revokeObjectURL(url);
  }
}

function wantedOf({ project, sequenceId }: Draft, moments: readonly Moment[]) {
  const seq = project.sequences[sequenceId]!;
  return moments.map(({ id, seconds }) => {
    const frame = Math.max(0, Math.min(Math.round(seconds * exactFps(seq.fps)), sequenceDuration(seq) - 1));
    return { id, frame, key: frameKey(project, seq, frame), empty: seq.tracks.some((t) => t.clips.some((c) => c.note === 'shot-needed' && c.start <= frame && clipEnd(c) > frame)) };
  });
}

/** By the name of the moment. The old picture stays while a changed one is on its way. */
export function useFrames(draft: Draft | null, moments: readonly Moment[]): ReadonlyMap<string, Shown> {
  const wanted = useMemo(() => (draft ? wantedOf(draft, moments) : []), [draft, moments]);
  const [, drawAgain] = useReducer((n: number) => n + 1, 0);
  const last = useRef(new Map<string, string>());
  const keys = wanted.map((w) => w.key).join();
  useEffect(() => {
    const stop = new AbortController();
    const draw = async () => {
      const missing = [...new Map(wanted.filter((w) => !w.empty && !drawn.has(w.key)).map((w) => [w.key, w.frame]))];
      if (!draft || !missing.length || stop.signal.aborted) return;
      const pictures = await renderStills({ ...draft, mediaUrl, frames: missing.map(([, frame]) => frame), width: WIDTH, type: 'image/webp', quality: 0.86, signal: stop.signal });
      pictures.forEach((picture, i) => keep(missing[i]![0], picture));
      drawAgain();
    };
    // Somebody may be in the middle of a word.
    const timer = setTimeout(() => (queue = queue.then(draw).catch(() => {})), 250);
    return () => {
      stop.abort();
      clearTimeout(timer);
    };
  }, [keys]);
  return new Map(wanted.map(({ id, key, empty }) => {
    const url = drawn.get(key) ?? last.current.get(id) ?? null;
    if (url) last.current.set(id, url);
    return [id, { url, empty }];
  }));
}

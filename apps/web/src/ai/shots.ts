/** Where the camera changes in recordings that are worked on by their words: cuts land on these places, and people are told apart shot by shot. */
import { withoutGlimpses, type Range } from '@cutroom/core';
import { useEffect } from 'react';
import { getProject, getSequence, useProject, useProjectStore } from '../state/project';
import { measure } from './actions';

/** Shorter recordings are seldom filmed with more than one camera, so nothing is measured before somebody needs it. */
const LONG = 60;

/** Those that could not be measured stay here as well: the task list has said why, and everything works without it. */
const asked = new Map<string, Promise<unknown>>();

/** Waits for something that others need as well: whoever stops only stops waiting. */
export const orStopped = <T>(work: Promise<T>, signal?: AbortSignal): Promise<T> =>
  (signal ? Promise.race([work, new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true }))]) : work);

/** Makes sure that it is known. Free, and never fails: nothing depends on it so much. */
export async function ensureShots(assetIds: readonly string[], signal?: AbortSignal): Promise<void> {
  const { assets } = getProject();
  await orStopped(Promise.all(assetIds.filter((id) => assets[id]?.hasVideo && !assets[id].scenes).map((id) => {
    if (!asked.has(id)) asked.set(id, measure(id, ['scenes']).catch(() => {}));
    return asked.get(id);
  })), signal);
}

/** What to cut out of the open sequence so that no frame of another shot is left beside a change of camera, like every edit that cuts speech. Seconds. */
export const cleanly = (ranges: readonly Range[]): Range[] => withoutGlimpses(getProject(), getSequence(), useProjectStore.getState().transcripts, ranges);

/** Finds it out in the background while these recordings are worked on. */
export function useShots(assetIds: readonly string[]): void {
  const missing = useProject((p) => assetIds.filter((id) => (p.assets[id]?.duration ?? 0) >= LONG && !p.assets[id]!.scenes).join(' '));
  useEffect(() => {
    if (missing) void ensureShots(missing.split(' '));
  }, [missing]);
}

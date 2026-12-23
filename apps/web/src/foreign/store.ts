/** Timelines of other programs that wait to be opened, and whether somebody is looking for missing files. */
import { TIMELINE_FILES, timelineFormat, timelineName, type Asset, type TimelineFile } from '@cutroom/core';
import { create } from 'zustand';
import { readTextFile } from '../lib/table';
import { perProject } from '../state/perProject';
import { getProject } from '../state/project';

interface Foreign {
  /** The first one is on the screen, the others follow one by one. */
  waiting: TimelineFile[];
  /** How many of them came before that one. */
  done: number;
  /** The window that looks for missing files. */
  finding: boolean;
}

export const useForeign = create<Foreign>(() => ({ waiting: [], done: 0, finding: false }));
const { setState: set } = useForeign;
perProject(useForeign);

export const openTimelines = (files: readonly TimelineFile[]): void => set(({ waiting }) => ({ waiting: [...waiting, ...files] }));
export const nextTimeline = (): void => set(({ waiting: [, ...waiting], done }) => ({ waiting, done: waiting.length ? done + 1 : 0 }));

/** One that is here but cannot be read is no missing file. */
export const missingFiles = (assets = getProject().assets): Asset[] => Object.values(assets).filter((a) => a.status === 'offline');
export const findMissing = (): void => set({ finding: true });
export const stopFinding = (): void => set({ finding: false });

/** More than a timeline of many hours takes. */
const MOST_BYTES = 120e6;

/** A timeline of another program, or null for any other file. `folder` is what the file lies in when a whole folder was dropped. */
export async function timelineIn(file: File, folder?: string): Promise<TimelineFile | null> {
  if (!TIMELINE_FILES.test(file.name) || file.size > MOST_BYTES) return null;
  const text = await readTextFile(file).catch(() => '');
  const name = timelineName(file.name, folder);
  return timelineFormat(name, text) ? { name, text } : null;
}

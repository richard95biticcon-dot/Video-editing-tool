/**
 * What cutting to music goes by: where a song has its beats and bars and how full it is there, which seconds of a film are its best, and where in its
 * picture something moves. It is found out once for each file, is free and takes some seconds.
 */
import { musicOn, soundGroup, type AnalysisKind, type Asset, type Project } from '@cutroom/core';
import { getProject, useProjectStore } from '../state/project';
import { measure } from './actions';
import { orStopped } from './shots';

/** Seconds. What is longer is no song, and to look through such a film would take minutes. */
const LONGEST = 1200;
/** Files that are looked at together. The server takes two at a time, so that there is always one waiting. */
const TOGETHER = 3;

const isUsable = ({ status, duration }: Asset): boolean => status === 'ready' && duration > 0 && duration <= LONGEST;

/** What nobody knows yet about a file and could find out. */
export function unknownIn(asset: Asset): AnalysisKind[] {
  if (!isUsable(asset)) return [];
  if (asset.kind === 'video') return [...(asset.worth?.along ? [] : ['worth' as const]), ...(asset.scenes ? [] : ['scenes' as const])];
  if (asset.kind !== 'audio' || asset.beats?.length === 0) return [];
  return [...(asset.beats && asset.drive ? [] : ['beats' as const]), ...(asset.repeats ? [] : ['repeats' as const])];
}

/** By the file and what is asked. One that could not be measured stays here as well: the task list has said why. */
const asked = new Map<string, Promise<unknown>>();

function once({ id, files }: Asset, kinds: AnalysisKind[]): Promise<unknown> {
  const key = `${id} ${files.audio ?? files.proxy ?? ''} ${kinds.join()}`;
  if (!asked.has(key)) asked.set(key, measure(id, kinds).catch(() => {}));
  return asked.get(key)!;
}

/** Makes sure that it is known as far as it can be. Never fails: what stays unknown is cut without it. */
export async function ensureRhythm(ids: Iterable<string>, { signal, onDone }: { signal?: AbortSignal; onDone?: () => void } = {}): Promise<void> {
  const { assets } = getProject();
  const waiting = [...new Set(ids)].flatMap((id) => (assets[id] && unknownIn(assets[id]).length ? assets[id] : []));
  const work = async () => {
    for (let next = waiting.shift(); next && !signal?.aborted; next = waiting.shift()) {
      await once(next, unknownIn(next));
      onDone?.();
    }
  };
  await orStopped(Promise.all(Array.from({ length: TOGETHER }, work)), signal);
}

/** The songs on the open timeline that nobody has listened to, or not for all of it. */
const unheard = (project: Project): Asset[] => {
  const seq = project.sequences[project.activeSequenceId]!;
  return [...new Set(musicOn(project, seq).flatMap(({ track, asset }) => (unknownIn(asset).length && soundGroup(track, asset) === 'music' ? asset : [])))];
};

/** Listens to a song as soon as it lies on the timeline, so that its beats can be seen there and edges stick to them. Goes on until the returned function is called. */
export function watchSongs(): () => void {
  const look = (project: Project | null): void => (project ? unheard(project) : []).forEach((song) => void once(song, unknownIn(song)));
  look(useProjectStore.getState().project);
  return useProjectStore.subscribe(({ project }, { project: before }) => {
    if (project?.sequences !== before?.sequences || project?.assets !== before?.assets || project?.activeSequenceId !== before?.activeSequenceId) look(project);
  });
}

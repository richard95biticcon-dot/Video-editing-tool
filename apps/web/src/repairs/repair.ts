/** Repairs the footage of clips: makes the version that is missing, says how far it is, and puts it into the clips when it is there. */
import { allClips, findClip, type Asset, type Clip, type Job, type Project, type Sequence } from '@cutroom/core';
import { useMemo } from 'react';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { make } from '../ai/generate';
import { ApiFailure } from '../lib/api';
import { plural } from '../lib/format';
import { showError, toast, useApp } from '../state/app';
import { onOtherPlace } from '../state/perProject';
import { getProject, getSequence, importAssets, run, runTogether, useProjectStore, type RunOptions } from '../state/project';
import { callOff } from '../state/tasks';
import { whenUsable } from '../state/uploads';
import { giveVersion } from '../takes/clip';
import { covers, newIn, partsOf, rateFor, requestFor, routeTo, same, shownOf, sizeFor, versionOf, whyNot, wishOf, type Change, type Placed, type Repairs, type Step, type Version } from './plan';

/** The clips among these that show footage, with what was done to it. */
export function placesOf(clips: readonly Clip[], assets: Project['assets']): Placed[] {
  return clips.flatMap((clip) => {
    const file = clip.kind === 'video' && clip.assetId ? assets[clip.assetId] : undefined;
    return file ? [{ clip, version: versionOf(file, assets) }] : [];
  });
}

/** The other clips of a timeline that show the same footage and may be changed. */
export function othersOf(places: readonly Placed[], seq: Sequence, assets: Project['assets']): Placed[] {
  const roots = new Set(places.map((p) => p.version.root.id));
  const own = new Set(places.map((p) => p.clip.id));
  return placesOf(allClips(seq).flatMap(({ clip, track }) => (own.has(clip.id) || track.locked ? [] : [clip])), assets).filter(({ version }) => roots.has(version.root.id) && !whyNot(version.root));
}

// ---------------------------------------------------------------------------------------------------------------------
// On its way

export interface Repairing {
  id: number;
  /** Clips that get the result. One that is given another wish meanwhile is taken out. */
  clipIds: readonly string[];
  /** Everything that is done to their footage in the end. */
  wish: Repairs;
  /** What was started for them so far, and how many there will be. */
  jobIds: readonly string[];
  total: number;
}

export interface Started {
  /** The version was there, and is in the clips. */
  atOnce: boolean;
  clips: number;
  /** Seconds of footage that are worked on. */
  seconds: number;
  /** How many clips show the result in the end. */
  done: Promise<number>;
}

const useRepairing = create<{ list: readonly Repairing[] }>(() => ({ list: [] }));
const running = new Map<number, { stop: AbortController; started?: Started }>();
let nextId = 1;
// What is being made is still finished when another project is opened, and waits in the library of the first one.
onOtherPlace(() => {
  running.clear();
  useRepairing.setState({ list: [] });
});

const update = (id: number, patch: (r: Repairing) => Partial<Repairing>): void => useRepairing.setState(({ list }) => ({ list: list.map((r) => (r.id === id ? { ...r, ...patch(r) } : r)) }));
const entry = (id: number): Repairing | undefined => useRepairing.getState().list.find((r) => r.id === id);
const statusOf = (jobId: string): Job['status'] | undefined => useApp.getState().jobs[jobId]?.status;

export function stopRepair(id: number): void {
  const jobs = entry(id)?.jobIds ?? [];
  running.get(id)?.stop.abort();
  running.delete(id);
  useRepairing.setState(({ list }) => ({ list: list.filter((r) => r.id !== id) }));
  for (const jobId of jobs) if (statusOf(jobId) === 'queued' || statusOf(jobId) === 'running') void callOff(jobId).catch(showError);
}

/** These clips get something else. Whatever was on its way for them alone is no longer needed. */
function leave(clipIds: readonly string[]): void {
  for (const { id, clipIds: before } of useRepairing.getState().list) {
    const left = before.filter((clipId) => !clipIds.includes(clipId));
    if (!left.length) stopRepair(id);
    else if (left.length < before.length) update(id, () => ({ clipIds: left }));
  }
}

const shareOf = (job: Job | undefined): number => (job?.status === 'done' ? 1 : job?.status === 'running' ? (job.progress ?? 0) : 0);

/** What is on its way for any of these clips, how far it is from 0 to 1, and what is being done. */
export function useRepair(clips: readonly Clip[]): { on: Repairing; share: number; message: string } | null {
  const list = useRepairing((s) => s.list);
  const on = useMemo(() => list.find((r) => clips.some((c) => r.clipIds.includes(c.id))), [list, clips]);
  const jobs = useApp(useShallow((s) => on?.jobIds.map((id) => s.jobs[id]) ?? []));
  if (!on) return null;
  const now = jobs.find((job) => job?.status === 'running');
  return { on, share: jobs.reduce((sum, job) => sum + shareOf(job), 0) / Math.max(1, on.total), message: now ? (now.message ?? 'Being made') : 'Waiting for its turn' };
}

// ---------------------------------------------------------------------------------------------------------------------
// Making and putting in

const nameOf = (root: Asset): string => `"${root.name}"`;
const SAYS: Record<Step, (name: string) => string> = { noise: (name) => `${name} has less noise now.`, light: (name) => `The light in ${name} is steady now.`, smooth: (name) => `${name} plays smoothly now.` };
const TITLES: Record<Step, string> = { noise: 'Less noise', light: 'No flicker', smooth: 'Smooth slow motion' };
const BACK = 'Take the repair back';

/** Repaired versions are reached through the clips that show them. In the library they lie in a folder of their own, not between the footage. */
function folder(): string {
  const id = 'bin_repaired';
  if (!getProject().bins[id]) importAssets([], [{ id, name: 'Repaired', parentId: null }]);
  return id;
}

type Versions = ReadonlyMap<string, Version>;

/**
 * Puts versions into the clips they were made for, on the timeline those are on, and says which ones have theirs now. Leaves out clips that
 * show something else by now, or more than was repaired.
 */
function putIn(sequenceId: string, places: readonly Placed[], versions: Versions, title: string, how?: RunOptions): Placed[] {
  const { activeSequenceId, sequences } = getProject();
  const seq = sequences[sequenceId];
  const fitting = places.filter(({ clip: { id }, version }) => {
    const [clip, next] = [seq && findClip(seq, id)?.clip, versions.get(id)];
    return clip?.assetId === version.file.id && next && next.file.id !== version.file.id && covers(next, shownOf(clip, version, seq!.fps));
  });
  const swap = (options: RunOptions) => {
    if (activeSequenceId !== sequenceId) run('activate_sequence', { sequenceId }, options);
    for (const { clip, version } of fitting) giveVersion(clip.id, version.file.id, versions.get(clip.id)!.file.id, options);
    if (activeSequenceId !== sequenceId) run('activate_sequence', { sequenceId: activeSequenceId }, options);
  };
  if (!fitting.length) return [];
  if (how) swap(how);
  return how || runTogether(title, swap) ? fitting : [];
}

interface Group {
  places: Placed[];
  wish: Repairs;
}

/** Clips of one piece of footage that are to end up alike. */
function bring({ places, wish }: Group, how?: RunOptions): Started {
  const { assets, id: projectId } = getProject();
  const seq = getSequence();
  const { root, done: had } = places[0]!.version;
  const step = newIn(had, wish);
  const title = step ? TITLES[step] : BACK;
  const known = Object.values(assets).filter((a) => a.status === 'ready' || (a.status === 'processing' && a.duration > 0)).map((a) => versionOf(a, assets)).filter((v) => v.root.id === root.id);
  if (!known.some((v) => v.file.id === root.id)) throw new ApiFailure('offline', `${nameOf(root)} cannot be read at the moment.`, 'It is what a repair begins with. Bring the file back in the library first.', 422);

  const versions = new Map<string, Version>();
  const open = places.filter(({ clip, version }) => {
    const { from, steps } = routeTo(known, wish, { shown: shownOf(clip, version, seq.fps), rate: rateFor(clip, seq.fps) });
    if (!steps.length) versions.set(clip.id, from);
    return steps.length > 0;
  });
  if (!open.length) return { atOnce: true, clips: places.length, seconds: 0, done: Promise.resolve(putIn(seq.id, places, versions, title, how).length) };

  const parts = partsOf(open, root, seq.fps).map((part) => ({ part, route: routeTo(known, wish, part) }));
  const size = sizeFor(open.map((p) => p.clip), root, seq);
  const id = nextId++;
  const stop = new AbortController();
  const stillHere = (): void => {
    stop.signal.throwIfAborted();
    // What was made waits in the library of the project it was made for.
    if (useProjectStore.getState().project?.id !== projectId) throw new DOMException('Another project was opened', 'AbortError');
  };
  const makePart = async ({ part, route }: (typeof parts)[number]): Promise<void> => {
    let { from } = route;
    for (const next of route.steps) {
      // Shown as soon as its length is known, but read by the next step only when all of it is there.
      await whenUsable(from.file.id, stop.signal, (file) => file.status === 'ready');
      stillHere();
      const request = requestFor(next, from, wish, part, size);
      // It is free, so nobody is asked and nobody can say no.
      const made = (await make({ ...request, binId: folder() }, { quiet: true }))!;
      update(id, ({ jobIds }) => ({ jobIds: [...jobIds, made.jobId] }));
      const file = await made.done;
      from = { file, root, at: from.at + Number(request.params?.from ?? 0), done: { ...from.done, [next]: wish[next] } };
    }
    for (const clipId of part.clipIds) versions.set(clipId, from);
  };
  const work = async (): Promise<number> => {
    await Promise.all(parts.map(makePart));
    stillHere();
    const wanted = places.filter((p) => entry(id)?.clipIds.includes(p.clip.id));
    const shown = putIn(seq.id, wanted, versions, title);
    const left = wanted.length - shown.length;
    const others = left ? ` ${plural(left, 'more has', 'more have')} changed meanwhile and ${left === 1 ? 'stays as it is' : 'stay as they are'}.` : '';
    if (shown.length) {
      toast(step ? SAYS[step](nameOf(root)) : `${nameOf(root)} is as it was before.`, {
        tone: 'ok', life: 9000, detail: `${plural(shown.length, 'clip shows', 'clips show')} it.${others}`,
        action: { label: 'Put it back', run: () => putIn(seq.id, shown.map(({ clip }) => ({ clip, version: versions.get(clip.id)! })), new Map(shown.map(({ clip, version }) => [clip.id, version])), BACK) },
      });
    } else if (wanted.length) toast(`The repaired version of ${nameOf(root)} is in your library.`, { detail: 'The clips it was made for show something else by now, so they stay as they are.' });
    return shown.length;
  };
  const failed = (error: unknown): number => {
    const jobs = entry(id)?.jobIds ?? [];
    const gone = stop.signal.aborted || (error instanceof DOMException && error.name === 'AbortError');
    // A task that did not finish says so itself.
    if (!gone && !jobs.some((jobId) => statusOf(jobId) === 'failed' || statusOf(jobId) === 'cancelled')) showError(error);
    return 0;
  };
  running.set(id, { stop });
  useRepairing.setState(({ list }) => ({ list: [...list, { id, clipIds: places.map((p) => p.clip.id), wish, jobIds: [], total: parts.reduce((n, { route }) => n + route.steps.length, 0) }] }));
  // Whatever else was started for this is of no use when one part of it did not work.
  const done = work().catch(failed).finally(() => stopRepair(id));
  const started = { atOnce: false, clips: places.length, seconds: parts.reduce((sum, { part }) => sum + part.made.end - part.made.start, 0), done };
  running.set(id, { stop, started });
  return started;
}

/**
 * Repairs what these clips show, or takes a repair back. Returns once it is known what has to be made. Until that is there the clips go on
 * showing what they show. `how` is for what can be put in right away, such as taking a repair back.
 */
export function repair(clipIds: readonly string[], change: Change, how?: RunOptions): Started[] {
  const places = placesOf(clipIds.flatMap((id) => findClip(getSequence(), id)?.clip ?? []), getProject().assets);
  if (!places.length) throw new ApiFailure('invalid', 'None of these clips shows footage.', 'Pick clips with a video in them.', 422);
  const why = places.map((p) => whyNot(p.version.root)).find(Boolean);
  if (why) throw new ApiFailure('invalid', why, undefined, 422);
  const groups: Group[] = [];
  const onTheWay = new Set<Started>();
  for (const place of places) {
    // What is on its way for a clip is part of what it is to be.
    const coming = useRepairing.getState().list.find((r) => r.clipIds.includes(place.clip.id));
    const wish = wishOf(coming?.wish ?? place.version.done, change);
    const started = coming && same(coming.wish, wish) ? running.get(coming.id)?.started : undefined;
    const group = groups.find((g) => g.places[0]!.version.root.id === place.version.root.id && same(g.wish, wish));
    if (started) onTheWay.add(started);
    else if (group) group.places.push(place);
    else groups.push({ places: [place], wish });
  }
  leave(groups.flatMap((g) => g.places.map((p) => p.clip.id)));
  return [...onTheWay, ...groups.map((group) => bring(group, how))];
}

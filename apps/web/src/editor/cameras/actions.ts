/** What the menus and the Inspector offer for recordings of the same event. */
import { alongside, clipEnd, entrances, findClip, jumpsToHide, knownMatch, ranWith, type Asset, type Clip, type CommandInput, type Jump } from '@cutroom/core';
import { useMemo } from 'react';
import { ensureSubjects } from '../../ai/framing';
import { lineUp, recordingsIn, sureness } from '../../ai/together';
import { plural } from '../../lib/format';
import { showError, toast } from '../../state/app';
import { getProject, getSequence, run, select, undo, useProject, useProjectStore, useSequence, type RunOptions } from '../../state/project';
import { currentFrame } from '../../state/transport';
import type { MenuEntry } from '../../ui';
import { startWork } from '../inspector/work';
import { secondsOf } from '../timeline/view';
import { openCameras } from './CamerasDialog';

/** Lines up the selected recordings, says how sure it is, and offers to switch off what is heard twice now. */
export async function lineUpNow(clipIds: string[]): Promise<void> {
  try {
    const { moved, fits, apart, clipIds: laid, doubled, notes } = await lineUp(clipIds);
    select(laid);
    // The last note says what was moved, those before it what was not.
    const left = apart.map((a) => `"${a.name}" does not fit and stayed where it was.`);
    const cameras = new Set(doubled.map((id) => findClip(getSequence(), id)?.clip.assetId)).size;
    toast(notes.at(-1)!, {
      tone: moved ? 'ok' : 'info', life: 14_000, detail: [moved && sureness(fits), ...notes.slice(0, -1), ...left].filter(Boolean).join(' '),
      ...(doubled.length ? { action: { label: `Switch off the sound of the ${cameras > 1 ? 'cameras' : 'camera'}`, run: () => void run('set_audio', { clipIds: doubled, muted: true }) } } : {}),
    });
  } catch (error) {
    showError(error);
  }
}

export interface Camera {
  asset: Asset;
  /** It is what the clip shows. */
  on: boolean;
  /** It ran during the clip, or during a part of it. */
  ran: boolean;
}

/** The cameras that filmed the event of this clip, in the order in which they were lined up. Empty when there is only one. */
export function camerasOf(clip: Clip): Camera[] {
  const project = getProject();
  if (clip.kind !== 'video' || !clip.assetId) return [];
  const { fps } = getSequence();
  const cameras = ranWith(project, clip.assetId).flatMap(({ assetId }): Camera[] => {
    const asset = project.assets[assetId]!;
    if (asset.kind !== 'video') return [];
    return [{ asset, on: assetId === clip.assetId, ran: Boolean(alongside(clip, clip, knownMatch(project, clip.assetId!, assetId)!, asset.duration, fps)) }];
  });
  return cameras.length > 1 ? cameras : [];
}

type Step = Pick<RunOptions, 'group' | 'groupTitle'>;

/** Where nobody has looked for faces yet, a new picture shows its middle. This looks for them, and moves it to whoever speaks. */
export function frameLater(clipIds: string[], how: Step, seq = getSequence()): void {
  const shows = new Map(clipIds.map((id) => [id, findClip(seq, id)!.clip.assetId!]));
  toast(`Looking for whoever is in ${[...new Set(shows.values())].map((id) => `"${getProject().assets[id]!.name}"`).join(' and ')}`, { detail: 'The shot shows the middle of its picture until then. After that it goes with whoever speaks.' });
  startWork(`camera ${clipIds[0]!}`, async (signal) => {
    await ensureSubjects(seq, clipIds, signal);
    for (const [id, assetId] of shows) {
      const place = getProject().sequences[seq.id];
      const clip = place && findClip(place, id)?.clip;
      // It may be gone by then, or show somebody else.
      if (clip?.assetId === assetId) run('auto_reframe', { clipIds: [id], zoom: Math.min(3, Math.max(1, clip.transform.scale)) }, { ...how, on: seq.id });
    }
  });
}

/** Shows another camera for whole clips, or only from a frame on. The change is there at once. */
export function showCamera(assetId: string, clipIds: string[], from?: number): void {
  const how = { group: `camera ${Date.now()}`, groupTitle: 'Show another camera' };
  const done = run('show_camera', { assetId, clipIds, ...(from === undefined ? {} : { from: secondsOf(from) }) }, how);
  if (!done?.output.clipIds.length) return;
  if (useProjectStore.getState().selection.length) select(done.output.clipIds);
  if (done.output.inTheMiddle) frameLater(done.output.inTheMiddle, how);
}

/** The jumps of the open sequence that another camera can hide. */
export function useJumpsToHide(): Jump[] {
  const [project, seq, transcripts] = [useProject((p) => p), useSequence((s) => s), useProjectStore((s) => s.transcripts)];
  return useMemo(() => jumpsToHide(project, { ...seq, tracks: seq.tracks.filter((t) => !t.locked) }, transcripts), [project, seq, transcripts]);
}

/** Hides them that way. Without clips on the whole timeline. */
export function coverJumps(how: Omit<CommandInput<'cover_jumps'>, 'missing'> = {}): void {
  const step = { group: `camera ${Date.now()}`, groupTitle: 'Hide the jumps with another camera' };
  const done = run('cover_jumps', how, step);
  if (!done) return;
  const { hidden, left, inTheMiddle: middle } = done.output;
  toast(`${plural(hidden, 'jump')} hidden with another camera.`, {
    tone: 'ok', action: { label: 'Undo', run: undo }, ...(left ? { detail: `${plural(left, 'jump')} stayed: no other camera shows whoever speaks there, or the shot is too short.` } : {}),
  });
  if (middle) frameLater(middle, step);
}

/** At how many cuts of the open sequence somebody else begins to speak, and at how many of these the voice comes before the picture. */
export function useEntrances(): { cuts: number; led: number } {
  const [project, seq, transcripts] = [useProject((p) => p), useSequence((s) => s), useProjectStore((s) => s.transcripts)];
  return useMemo(() => {
    const found = entrances(project, seq, transcripts).filter((cut) => !cut.track.locked);
    return { cuts: found.length, led: found.filter((cut) => cut.after.start > cut.sound).length };
  }, [project, seq, transcripts]);
}

/** From the search, where the panel that would show it may be closed. */
export function voicesFirst(seconds: number): void {
  const done = run('voice_first', { seconds });
  if (done) toast(`The voice comes first at ${plural(done.output.cuts, 'cut')} now.`, { tone: 'ok', detail: `The picture follows ${seconds} s after the first word. How long that is can be set in Cuts, under Rhythm.`, action: { label: 'Undo', run: undo } });
}

/** The recordings that these clips come from, and those that are known to have run with them. */
function around(clipIds: string[]): Asset[] {
  const project = getProject();
  const own = clipIds.flatMap((id) => findClip(getSequence(), id)?.clip.assetId ?? []);
  return [...new Set([...own, ...own.flatMap((id) => ranWith(project, id).map((r) => r.assetId))])].flatMap((id) => project.assets[id] ?? []).filter((a) => a.hasAudio);
}

export function recordingEntries(clip: Clip, ids: string[]): MenuEntry[] {
  const cameras = camerasOf(clip);
  const recordings = around(ids);
  const at = currentFrame();
  const inside = ids.length === 1 && at > clip.start && at < clipEnd(clip);
  const again: MenuEntry = { label: 'Cut between these cameras…', run: () => openCameras(recordings.map((a) => a.id)) };
  // The command search lists these without the menu around them, so every name says all of it.
  const show = ({ asset, on, ran }: Camera, say: string, from?: number): MenuEntry => ({ label: `${say} ${asset.name}`, checked: on, disabled: !ran, why: 'It did not run at this moment.', run: () => showCamera(asset.id, ids, from) });
  return [
    recordingsIn(ids) > 1 && { label: 'Line up by sound', run: () => void lineUpNow(ids) },
    cameras.length > 0 && { label: 'Cameras', items: [
      ...cameras.map((c) => show(c, 'Show')), 'line',
      ...(inside ? [...cameras.filter((c) => !c.on).map((c) => show(c, 'From the playhead on, show', at)), 'line' as const] : []),
      again,
    ] },
    !cameras.length && recordings.filter((a) => a.kind === 'video').length > 1 && again,
  ];
}

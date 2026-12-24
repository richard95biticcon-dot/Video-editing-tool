/** What the menus and the Inspector offer for recordings of the same event. */
import { alongside, clipEnd, findClip, knownMatch, ranWith, type Asset, type Clip } from '@cutroom/core';
import { ensureSubjects } from '../../ai/framing';
import { lineUp, recordingsIn, sureness } from '../../ai/together';
import { showError, toast } from '../../state/app';
import { getProject, getSequence, run, select, useProjectStore } from '../../state/project';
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

/** Shows another camera for whole clips, or only from a frame on. The change is there at once; where nobody has looked for faces yet, the picture goes to them afterwards. */
export function showCamera(assetId: string, clipIds: string[], from?: number): void {
  const how = { group: `camera ${Date.now()}`, groupTitle: 'Show another camera' };
  const done = run('show_camera', { assetId, clipIds, ...(from === undefined ? {} : { from: secondsOf(from) }) }, how);
  if (!done?.output.clipIds.length) return;
  if (useProjectStore.getState().selection.length) select(done.output.clipIds);
  const { inTheMiddle: middle } = done.output;
  if (!middle) return;
  const seq = getSequence();
  toast(`Looking for whoever is in "${getProject().assets[assetId]!.name}"`, { detail: 'The shot shows the middle of its picture until then. After that it goes with whoever speaks.' });
  startWork(`camera ${assetId} ${middle[0]!}`, async (signal) => {
    await ensureSubjects(seq, middle, signal);
    for (const id of middle) {
      const place = getProject().sequences[seq.id];
      const clip = place && findClip(place, id)?.clip;
      // It may be gone by then, or show somebody else.
      if (clip?.assetId === assetId) run('auto_reframe', { clipIds: [id], zoom: Math.min(3, Math.max(1, clip.transform.scale)) }, { ...how, on: seq.id });
    }
  });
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

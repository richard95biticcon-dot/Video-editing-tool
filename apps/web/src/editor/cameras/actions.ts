/** What the menus and the Inspector offer for recordings of the same event. */
import {
  alongside, clipEnd, entrances, exactFps, findClip, jumpsToHide, knownMatch, MOST_AT_ONCE, ranWith, splitOf, type Asset, type Clip, type CommandInput, type Jump,
} from '@cutroom/core';
import { useMemo } from 'react';
import { lineUp, recordingsIn, sureness } from '../../ai/together';
import { plural } from '../../lib/format';
import { showError, toast } from '../../state/app';
import { getProject, getSequence, run, select, undo, useProject, useProjectStore, useSequence } from '../../state/project';
import { currentFrame } from '../../state/transport';
import type { MenuEntry } from '../../ui';
import { secondsOf } from '../timeline/view';
import { openCameras } from './CamerasDialog';
import { frameLater } from './later';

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

/** The shots that are seen together with a clip, itself among them, from the first part of the frame to the last. */
export const frameWith = (clip: Clip): Clip[] => splitOf(getProject(), getSequence(), clip.id)?.parts.map((p) => p.clip) ?? [clip];

/** Changes which cameras are seen, for whole clips or only from a frame on. The change is there at once. Whoever had a shot selected has it after that too. */
function change(name: 'show_camera' | 'hide_camera', groupTitle: string, input: CommandInput<'show_camera'>, chosen: (made: readonly Clip[]) => readonly Clip[]): void {
  const how = { group: `camera ${Date.now()}`, groupTitle };
  const { selection } = useProjectStore.getState();
  const done = run(name, input, how);
  if (!done?.output.clipIds.length) return;
  const seq = getSequence();
  if (selection.length) select(chosen(done.output.clipIds.flatMap((id) => findClip(seq, id)?.clip ?? [])).map((c) => c.id));
  if (done.output.inTheMiddle) frameLater(done.output.inTheMiddle, how);
}

const since = (from: number | undefined): { from?: number } => (from === undefined ? {} : { from: secondsOf(from) });

/** Shows a camera in place of what these clips show. Where all shots of a frame are among them it has the frame for itself then. */
export const showCamera = (assetId: string, clipIds: string[], from?: number): void =>
  change('show_camera', 'Show another camera', { assetId, clipIds, ...since(from) }, (made) => made);

/** Shows a camera next to what these clips show. */
export function showBeside(assetId: string, clipIds: string[], from?: number): void {
  const seen = new Set(clipIds.map((id) => findClip(getSequence(), id)?.clip.assetId));
  change('show_camera', 'Show a camera beside another', { assetId, clipIds, beside: true, ...since(from) }, (made) => made.flatMap(frameWith).filter((c) => seen.has(c.assetId)));
}

/** Takes a camera out of the frames that these clips are in. Those that are left get its room. */
export const hideCamera = (assetId: string, clipIds: string[], from?: number): void =>
  change('hide_camera', 'Take a camera out of the frame', { assetId, clipIds, ...since(from) }, (made) => made);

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

/** After something was cut out at this second, or changed up to another one: where the picture jumps now and another camera ran, offers to show that one for a moment. */
export function offerCamera(from: number, to = from, title = 'The picture jumps where the words were.'): void {
  const seq = getSequence();
  const [first, last] = [from, to].map((second) => Math.round(second * exactFps(seq.fps))) as [number, number];
  const tracks = seq.tracks.filter((t) => !t.locked).map((t) => ({ ...t, clips: t.clips.filter((c) => c.start <= last + 1 && clipEnd(c) >= first - 1) }));
  const jumps = jumpsToHide(getProject(), { ...seq, tracks }, useProjectStore.getState().transcripts, true).filter(({ hidden }) => !hidden);
  if (!jumps.length) return;
  const clipIds = jumps.flatMap(({ from, to }) => [from.id, to.id]);
  toast(title, { tone: 'info', life: 12_000, detail: 'Another camera ran at that moment.', action: { label: 'Show the other camera', run: () => coverJumps({ clipIds }) } });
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
  const frame = cameras.length ? frameWith(clip) : [clip];
  const seen = new Set(frame.map((c) => c.assetId));
  const recordings = around(ids);
  const at = currentFrame();
  const inside = ids.length === 1 && at > clip.start && at < clipEnd(clip);
  const again: MenuEntry = { label: 'Cut between these cameras…', run: () => openCameras(recordings.map((a) => a.id)) };
  // The command search lists these without the menu around them, so every name says all of it.
  const show = ({ asset, ran }: Camera, say: string, from?: number) => ({ label: `${say} ${asset.name}`, disabled: !ran, why: 'It did not run at this moment.', run: () => showCamera(asset.id, ids, from) });
  const together: MenuEntry[] = [
    ...(frame.length < MOST_AT_ONCE ? cameras.filter((c) => !seen.has(c.asset.id)) : [])
      .map(({ asset, ran }) => ({ label: `Show ${asset.name} beside it`, disabled: !ran, why: 'It did not run at this moment.', run: () => showBeside(asset.id, ids) })),
    ...(frame.length > 1 ? cameras.filter((c) => seen.has(c.asset.id)) : []).map(({ asset }) => ({ label: `Only ${asset.name}`, run: () => showCamera(asset.id, frame.map((c) => c.id)) })),
  ];
  return [
    recordingsIn(ids) > 1 && { label: 'Line up by sound', run: () => void lineUpNow(ids) },
    cameras.length > 0 && { label: 'Cameras', items: [
      ...cameras.map((c) => ({ ...show(c, 'Show'), checked: c.on })), 'line',
      ...(together.length ? [...together, 'line' as const] : []),
      ...(inside ? [...cameras.filter((c) => !c.on).map((c) => show(c, 'From the playhead on, show', at)), 'line' as const] : []),
      again,
    ] },
    !cameras.length && recordings.filter((a) => a.kind === 'video').length > 1 && again,
  ];
}

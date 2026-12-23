/** What keys, menus and the search do between the timeline and the source viewer. */
import { exactFps, findClip, makeLayer, nestedFrame, type Clip, type Subclip, type Track } from '@cutroom/core';
import { toast } from '../state/app';
import { getProject, getSequence, run, runTogether, select } from '../state/project';
import { currentFrame, seek } from '../state/transport';
import { openLeft } from '../state/view';
import { selectedIds } from './actions';
import { openSource, places, setMedia, useMedia } from './panels/media/store';
import { scrollToFrame } from './timeline/view';
import { momentAt, nearestUse, shownAt, type Slot } from './where';

/** Opens the source viewer on a file, at a moment of it, and gives it the keyboard. */
export function showSource(assetId: string, moment = places.get(assetId) ?? 0): void {
  openLeft('media');
  setMedia({ tab: 'library' });
  openSource(assetId, moment);
}

/** Opens a file with one of its named parts marked. */
export function showSubclip(assetId: string, part: Subclip): void {
  setMedia((s) => ({ marks: { ...s.marks, [assetId]: { in: part.in, out: part.out } } }));
  showSource(assetId, part.in);
}

/** What of a file an edit uses. Without from and to it is the whole of it. */
export interface Part {
  assetId: string;
  name: string;
  from?: number;
  to?: number;
  use?: 'both' | 'picture' | 'sound';
}

/** What the source viewer holds between its marks. Null when it is closed. */
export function openPart(): Part | null {
  const { source, marks } = useMedia.getState();
  const asset = source ? getProject().assets[source] : undefined;
  if (!asset) return null;
  const range = asset.kind === 'image' ? undefined : marks[asset.id];
  return { assetId: asset.id, name: asset.name, ...(range?.in != null ? { from: range.in } : {}), ...(range?.out != null ? { to: range.out } : {}) };
}

/** The same as a track takes it: only the sound on a sound track. Null when the file has nothing for the track. */
export function partFor(track: Track): Part | null {
  const part = openPart();
  const asset = part && getProject().assets[part.assetId];
  if (!asset || track.role === 'captions') return null;
  if (track.kind === 'audio') return asset.hasAudio ? { ...part, use: 'sound' } : null;
  return asset.kind === 'audio' ? null : part;
}

/** Four-point edit: the footage takes exactly the place, by playing slower or faster. */
export function fitInto(slot: Slot, { assetId, from, to, use = 'both' }: Part): void {
  const rate = exactFps(getSequence().fps);
  let clipId = '';
  const done = runTogether('Fit to fill', (o) => {
    ({ clipId } = run('fit_to_fill', { assetId, start: slot.start / rate, end: slot.end / rate, part: use, ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }), ...(slot.trackId ? { trackId: slot.trackId } : {}) }, o).output);
    // The marks have done their job. Left there, they would send the next clip to the same place.
    if (slot.what === 'range') run('set_range', { in: null, out: null }, o);
  });
  if (!done) return;
  select([clipId]);
  seek(slot.end);
}

/** Opens the file of a clip at what it shows at a frame of the timeline. A nested sequence opens at that frame. False when there is nothing to open. */
export function openAt(clip: Clip, at: number): boolean {
  const seq = getSequence();
  const { assets, sequences } = getProject();
  const nested = sequences[clip.sequenceId ?? ''];
  const asset = assets[clip.assetId ?? ''];
  if (nested) {
    const frame = nestedFrame(makeLayer(clip, findClip(seq, clip.id)!.track, at, seq.fps), nested);
    if (run('activate_sequence', { sequenceId: nested.id })) seek(frame);
  } else if (asset) showSource(asset.id, asset.kind === 'image' ? 0 : momentAt(clip, at, seq.fps));
  return !!(nested ?? asset);
}

/** The same for what is seen at the playhead. */
export function matchFrame(): void {
  const at = currentFrame();
  const clip = shownAt(getSequence(), at, selectedIds());
  if (!clip || !openAt(clip, at)) toast('No footage at the playhead.', { detail: 'Put the playhead on a shot, a picture or a sound to see it in its file.' });
}

/** The other way: goes to where the timeline shows the frame that is open in the source viewer. */
export function matchBack(): void {
  const { source } = useMedia.getState();
  const { assets, sequences } = getProject();
  const asset = source ? assets[source] : undefined;
  if (!asset) {
    toast('Open a file in the source viewer first.');
    return;
  }
  const moment = asset.kind === 'image' ? null : (places.get(asset.id) ?? 0);
  const here = nearestUse(getSequence(), asset.id, moment, currentFrame());
  if (here) {
    // The large viewer covers the timeline, and a viewer that keeps the keyboard would play the file instead.
    setMedia({ large: false });
    (document.activeElement as HTMLElement | null)?.blur();
    select([here.clip.id]);
    seek(here.frame);
    scrollToFrame(here.frame);
    return;
  }
  const other = Object.values(sequences).find((s) => nearestUse(s, asset.id, moment, 0));
  toast('This moment is not on this timeline.', other ? { detail: `It is used in "${other.name}".`, action: { label: 'Go there', run: () => void (run('activate_sequence', { sequenceId: other.id }) && matchBack()) } } : { detail: 'No timeline of this project shows it yet.' });
}

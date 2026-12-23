/** What happens when something is let go over the timeline. */
import { clipEnd, exactFps, findClip, isEmptyPlace, isFootage, isFree, isKeptClosed, motionPreset, nearestCut, soundRole, transitionDef, type Clip, type Track } from '@cutroom/core';
import type { DragEvent } from 'react';
import { dragged, type DragPayload } from '../../lib/drag';
import { plural } from '../../lib/format';
import { printCombo } from '../../lib/shortcuts';
import { showError, toast } from '../../state/app';
import { getProject, getSequence, run, select } from '../../state/project';
import { currentFrame } from '../../state/transport';
import { importFiles, whenUsable, type PickedFile } from '../../state/uploads';
import { useView } from '../../state/view';
import { addToTimeline } from '../actions';
import { add, canPlace } from '../panels/media/actions';
import { fillPlaces, placeAt, shotsFrom } from '../places';
import { isReplaceable, replaceWith } from '../replace';
import { fitInto, type Part } from '../sourceLink';
import { fitWords, receiving, slotOn, type Slot } from '../where';
import { snap, snapPoints } from './geometry';
import { frameAt, ppf, trackAt, useDragUi } from './view';

export interface DropPlace {
  frame: number;
  /** Undefined lets the command pick a track that suits the media. */
  trackId?: string;
  newTrack?: 'video' | 'audio';
  mode: 'place' | 'insert' | 'overwrite';
  /** With both keys held: the place it is fitted into by its speed. Null where there is nothing to fill. */
  fill?: Slot | null;
  /** The empty place that takes it. */
  into?: Clip;
  /** The clip it takes the place of. */
  instead?: Clip;
}

const KEYS = `${printCombo('mod')} insert, ${printCombo('alt')} replace a clip or overwrite, both fit to fill`;

/** The one file in the air, for modes that need its length. */
function partOf(payload: DragPayload | null): Part | null {
  if (payload?.type === 'part') return payload;
  const asset = payload?.type === 'assets' && payload.ids.length === 1 ? getProject().assets[payload.ids[0]!] : undefined;
  return asset ? { assetId: asset.id, name: asset.name } : null;
}

/** Files that have no place on a timeline, such as documents and fonts. Null when there are others with them. */
function strangers(payload: DragPayload | null): string[] | null {
  const { assets } = getProject();
  return payload?.type === 'assets' && !payload.ids.some((id) => assets[id] && canPlace(assets[id])) ? payload.ids : null;
}

const clipUnder = (e: DragEvent): Clip | null => {
  const at = (e.target as HTMLElement).closest<HTMLElement>('[data-clip], [data-transition]')?.dataset;
  const id = at?.clip ?? at?.transition;
  return id ? (findClip(getSequence(), id)?.clip ?? null) : null;
};

/** Length and lane kind of what is in the air. Files from the desktop are unknown until they have been read. */
function measure(payload: DragPayload | null): { frames: number; kind: 'video' | 'audio' | null } {
  const { fps } = getSequence();
  const project = getProject();
  if (payload?.type === 'assets') {
    const assets = payload.ids.map((id) => project.assets[id]).filter((a) => a !== undefined);
    return {
      frames: Math.round(assets.reduce((sum, a) => sum + (a.kind === 'image' ? 3 : a.duration), 0) * exactFps(fps)) || Math.round(3 * fps),
      kind: assets.every((a) => a.kind === 'audio') ? 'audio' : 'video',
    };
  }
  if (payload?.type === 'build') return { frames: Math.round(payload.seconds * exactFps(fps)), kind: payload.kind };
  if (payload?.type === 'part') return { frames: Math.max(1, Math.round((payload.to - payload.from) * exactFps(fps))), kind: payload.use === 'sound' || project.assets[payload.assetId]?.kind === 'audio' ? 'audio' : 'video' };
  return { frames: Math.round(3 * fps), kind: payload ? 'video' : null };
}

/** Shows where a drop would land and returns it. */
export function ghostFor(e: DragEvent): DropPlace {
  const payload = dragged();
  if (payload && (strangers(payload) || payload.type === 'effect' || payload.type === 'look' || payload.type === 'motion' || payload.type === 'dress' || payload.type === 'transition')) {
    useDragUi.setState({ hint: { x: e.clientX, y: e.clientY, text: dropLabel(payload, e) }, ghost: null, guide: null });
    return { frame: frameAt(e.clientX), mode: 'place' };
  }
  const { frames, kind } = measure(payload);
  const seq = getSequence();
  const raw = frameAt(e.clientX);
  const under = trackAt(e.clientY);
  // The captions' own track is for captions: a title dropped there would sit between the spoken lines.
  const fits = typeof under === 'object' && !under.locked && under.role !== 'captions' && (kind === null || under.kind === kind);
  const part = partOf(payload);
  if (part && (e.ctrlKey || e.metaKey) && e.altKey) {
    const fill = fits ? slotOn(seq, under, raw) : null;
    const still = getProject().assets[part.assetId]?.kind === 'image';
    useDragUi.setState({
      guide: null, hint: { x: e.clientX, y: e.clientY, text: fill ? `Fit into ${fitWords(fill, still ? null : frames / exactFps(seq.fps), seq.fps)}` : 'Hold it over a gap or a clip to fit it in' },
      ghost: fill && { trackId: fill.trackId!, start: fill.start, duration: fill.end - fill.start },
    });
    return { frame: raw, mode: 'place', fill };
  }
  const instead = (part || !payload) && e.altKey && !e.shiftKey && fits ? clipUnder(e) : null;
  if (instead && isReplaceable(instead)) {
    useDragUi.setState({
      guide: null, hint: { x: e.clientX, y: e.clientY, text: `Instead of "${instead.name}"`, keys: `${printCombo('shift')} overwrites from here on` },
      ghost: { trackId: (under as Track).id, start: instead.start, duration: instead.duration },
    });
    return { frame: instead.start, mode: 'place', trackId: (under as Track).id, instead };
  }
  const into = fits && (!payload || payload.type === 'assets' || (payload.type === 'part' && payload.use === 'both')) && !(e.ctrlKey || e.metaKey || e.altKey) ? placeAt(under, raw) : undefined;
  if (into) {
    const places = shotsFrom(seq, into).slice(0, payload?.type === 'assets' ? payload.ids.length : 1).flat().length;
    useDragUi.setState({ guide: null, hint: { x: e.clientX, y: e.clientY, text: places > 1 ? `Fill ${places} places` : 'Fill this place' }, ghost: { trackId: (under as Track).id, start: into.start, duration: into.duration } });
    return { frame: into.start, mode: 'place', trackId: (under as Track).id, into };
  }
  const { delta, at } = useView.getState().snapping && !e.shiftKey ? snap([raw, raw + frames], 0, snapPoints(getProject(), seq, new Set(), currentFrame()), 9 / ppf()) : { delta: 0, at: null };
  // A track without gaps takes new clips between the others.
  const between = fits && !e.altKey && isKeptClosed(seq, under);
  const mode = e.ctrlKey || e.metaKey || between ? 'insert' : e.altKey ? 'overwrite' : 'place';
  const frame = between ? nearestCut(under, raw) : Math.max(0, raw + delta);
  const newTrack = kind && under === 'above' && kind === 'video' ? 'video' : kind && under === 'below' && kind === 'audio' ? 'audio' : undefined;
  const fallback = receiving(seq, kind ?? 'video') ?? seq.tracks.find((t) => t.kind === 'audio' && t.role === 'music');
  useDragUi.setState({
    guide: between ? null : at, hint: { x: e.clientX, y: e.clientY, text: mode === 'insert' ? 'Insert' : mode === 'overwrite' ? 'Overwrite' : newTrack ? 'New track' : 'Add', ...(part && !e.altKey && !(e.ctrlKey || e.metaKey) ? { keys: KEYS } : {}) },
    ghost: { trackId: newTrack ? `new-${newTrack}` : fits ? under.id : (fallback?.id ?? ''), start: frame, duration: frames },
  });
  return { frame, mode, ...(fits ? { trackId: under.id } : {}), ...(newTrack ? { newTrack } : {}) };
}

function dropLabel(payload: DragPayload, e: DragEvent): string {
  const others = strangers(payload);
  if (others) return others.length === 1 && getProject().assets[others[0]!]?.kind === 'document' ? 'Read it' : 'Not for the timeline';
  const clip = clipUnder(e);
  if (payload.type === 'transition') return clip ? `${transitionDef(payload.id)?.name ?? 'Transition'} ${nearStart(e, clip) ? 'at the start' : 'at the end'}` : 'Drop on a clip';
  return clip && clip.kind !== 'audio' ? `Use on "${clip.name}"` : 'Drop on a clip';
}

const nearStart = (e: DragEvent, clip: Clip): boolean => frameAt(e.clientX) - clip.start < clip.duration / 2;

export function dropPayload(payload: DragPayload, e: DragEvent, place: DropPlace): void {
  const others = strangers(payload);
  if (others) return add(others);
  const at = place.frame / exactFps(getSequence().fps);
  const on = place.trackId ? { trackId: place.trackId } : {};
  const part = partOf(payload);
  if (part && place.fill !== undefined) {
    if (place.fill) fitInto(place.fill, part);
    else toast('There is nothing to fill here.', { detail: 'Let it go over a gap between two clips, or over the clip it should replace.' });
    return;
  }
  if (place.instead && part) {
    void replaceWith([place.instead.id], part.assetId, part.from);
    return;
  }
  if (place.into) {
    if (payload.type === 'assets') fillPlaces(place.into, payload.ids);
    else if (payload.type === 'part') fillPlaces(place.into, [payload.assetId], payload.from);
    return;
  }
  switch (payload.type) {
    case 'part':
      withTrack(place, (trackId) => {
        const made = run('add_clip', { assetId: payload.assetId, name: payload.name, from: payload.from, to: payload.to, part: payload.use, at, mode: place.mode, ...(trackId ? { trackId } : {}) });
        if (made) select([made.output.clipId]);
      });
      return;
    case 'assets':
      withTrack(place, (trackId) => offerMusic(addToTimeline(payload.ids, place.mode, trackId, place.frame)));
      return;
    case 'build':
      withTrack(place, (trackId) => payload.build({ at, mode: place.mode, ...(trackId ? { trackId } : {}) }));
      return;
    case 'text': {
      const made = run('add_text', { text: 'Your text', preset: payload.preset, at, ...on });
      if (made) select([made.output.clipId]);
      return;
    }
    case 'shape': {
      const made = run('add_shape', { shape: payload.shape as 'rect', at, ...on });
      if (made) select([made.output.clipId]);
      return;
    }
    case 'adjustment': {
      const made = run('add_adjustment', { at, duration: 3 });
      if (made) select([made.output.clipId]);
      return;
    }
    case 'sequence':
      toast('Open a sequence from the list above the timeline to edit it.');
      return;
  }
  const clip = clipUnder(e);
  if (!clip || clip.kind === 'audio') {
    toast('Drop it on a picture clip.');
    return;
  }
  if (payload.type === 'effect') run('add_effect', { clipIds: [clip.id], type: payload.id });
  else if (payload.type === 'look') run('set_color', { clipIds: [clip.id], lut: payload.id });
  else if (payload.type === 'dress') payload.use(clip);
  else if (payload.type === 'motion') run('set_motion', { clipIds: [clip.id], [payload.slot ?? (motionPreset(payload.id)?.kind === 'inout' ? 'in' : 'loop')]: { id: payload.id } });
  else {
    // Dropped on the right half of a clip it belongs to the cut after it, which the next clip owns.
    const { track, index } = findClip(getSequence(), clip.id)!;
    const next = track.clips[index + 1];
    const joined = next && next.start === clipEnd(clip);
    if (nearStart(e, clip)) run('set_transition', { clipIds: [clip.id], type: payload.id });
    else if (joined) run('set_transition', { clipIds: [next.id], type: payload.id });
    else run('set_transition', { clipIds: [clip.id], type: payload.id, where: 'end' });
  }
}

function withTrack(place: DropPlace, work: (trackId: string | undefined) => void): void {
  if (!place.newTrack) {
    work(place.trackId);
    return;
  }
  const videos = getSequence().tracks.filter((t) => t.kind === 'video');
  const index = place.newTrack === 'video' && videos.at(-1)?.role === 'captions' ? { index: videos.length - 1 } : {};
  const made = run('add_track', { kind: place.newTrack, ...index });
  if (made) work(made.output.trackId);
}

/**
 * The track for voices is often the only one for sound that is in sight, so songs are dropped there. Music would then not go down while somebody speaks, and
 * nobody would look for its beat. It stays where the hand laid it, but the better place is one click away.
 */
function offerMusic(clipIds: string[]): void {
  const { assets } = getProject();
  const laid = clipIds.flatMap((id) => findClip(getSequence(), id) ?? []);
  const [first] = laid;
  const isSong = ({ track, clip }: (typeof laid)[number]) => track.role === 'voice' && (assets[clip.assetId ?? '']?.role ?? soundRole(assets[clip.assetId ?? '']!)) === 'music';
  const music = getSequence().tracks.find((t) => t.role === 'music' && !t.locked && laid.every(({ clip }) => isFree(t, clip.start, clipEnd(clip))));
  if (!first || !music || !laid.every(isSong)) return;
  toast(`${laid.length > 1 ? `${laid.length} songs lie` : `"${first.clip.name}" lies`} on "${first.track.name}".`, {
    life: 14_000,
    detail: `On "${music.name}" a song goes down by itself while somebody speaks, and its beats are marked.`,
    action: {
      label: `Move ${laid.length > 1 ? 'them' : 'it'} to "${music.name}"`,
      run: () => {
        const start = findClip(getSequence(), first.clip.id)?.clip.start;
        if (start !== undefined) run('move_clips', { clipIds, to: start / exactFps(getSequence().fps), trackId: music.id });
      },
    },
  });
}

/** Files dropped from the desktop: import them, then lay them down one after another where they were dropped. */
export async function dropFiles(files: PickedFile[], place: DropPlace): Promise<void> {
  const projectId = getProject().id;
  const assets = await importFiles(files);
  if (!assets.length) return;
  const sequenceId = getSequence().id;
  try {
    const media = assets.filter(isFootage);
    if (!media.length) return add(assets.map(({ id }) => id));
    // One file that turns out to be broken does not keep the others from their place.
    const looked = await Promise.allSettled(media.map(({ id }) => whenUsable(id)));
    const ready = looked.flatMap((found) => (found.status === 'fulfilled' ? [found.value] : []));
    looked.forEach((found, i) => { if (found.status === 'rejected') showError(found.reason, `"${media[i]!.name}" cannot go on the timeline.`); });
    if (!ready.length || getProject().id !== projectId || getSequence().id !== sequenceId) return;
    const sound = ready.every((a) => a.kind === 'audio');
    const track = place.trackId ? getSequence().tracks.find((t) => t.id === place.trackId) : undefined;
    const suits = track && (track.kind === 'audio') === sound;
    // Reading a long file takes a while. Somebody may have filled the place in the meantime.
    const into = place.into && findClip(getSequence(), place.into.id)?.clip;
    const instead = place.instead && findClip(getSequence(), place.instead.id)?.clip;
    if (instead && suits) {
      await replaceWith([instead.id], ready[0]!.id);
      if (ready.length > 1) toast(`${plural(ready.length - 1, 'more file')} found no place.`, { detail: 'You find them in the media library.' });
    } else if (into && suits && isEmptyPlace(into)) fillPlaces(into, ready.map((a) => a.id));
    else offerMusic(addToTimeline(ready.map((a) => a.id), place.mode, suits ? track.id : undefined, place.frame));
  } catch (error) {
    showError(error);
  }
}


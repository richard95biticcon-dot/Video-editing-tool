/** What happens when something is let go over the timeline. */
import { clipEnd, exactFps, findClip, motionPreset, transitionDef, type Clip } from '@cutroom/core';
import type { DragEvent } from 'react';
import { dragged, type DragPayload } from '../../lib/drag';
import { showError, toast } from '../../state/app';
import { getProject, getSequence, run, select } from '../../state/project';
import { currentFrame } from '../../state/transport';
import { importFiles, whenUsable, type PickedFile } from '../../state/uploads';
import { useView } from '../../state/view';
import { addToTimeline } from '../actions';
import { snap, snapPoints } from './geometry';
import { frameAt, ppf, trackAt, useDragUi } from './view';

export interface DropPlace {
  frame: number;
  /** Undefined lets the command pick a track that suits the media. */
  trackId?: string;
  newTrack?: 'video' | 'audio';
  mode: 'place' | 'insert' | 'overwrite';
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
  return { frames: Math.round(3 * fps), kind: payload ? 'video' : null };
}

/** Shows where a drop would land and returns it. */
export function ghostFor(e: DragEvent): DropPlace {
  const payload = dragged();
  if (payload && (payload.type === 'effect' || payload.type === 'look' || payload.type === 'motion' || payload.type === 'transition')) {
    useDragUi.setState({ hint: { x: e.clientX, y: e.clientY, text: dropLabel(payload, e) }, ghost: null, guide: null });
    return { frame: frameAt(e.clientX), mode: 'place' };
  }
  const { frames, kind } = measure(payload);
  const seq = getSequence();
  const raw = frameAt(e.clientX);
  const { delta, at } = useView.getState().snapping && !e.shiftKey ? snap([raw, raw + frames], 0, snapPoints(getProject(), seq, new Set(), currentFrame()), 9 / ppf()) : { delta: 0, at: null };
  const frame = Math.max(0, raw + delta);
  const under = trackAt(e.clientY);
  const mode = e.ctrlKey || e.metaKey ? 'insert' : e.altKey ? 'overwrite' : 'place';
  // The captions' own track is for captions: a title dropped there would sit between the spoken lines.
  const fits = typeof under === 'object' && !under.locked && under.role !== 'captions' && (kind === null || under.kind === kind);
  const newTrack = kind && under === 'above' && kind === 'video' ? 'video' : kind && under === 'below' && kind === 'audio' ? 'audio' : undefined;
  const fallback = seq.tracks.find((t) => t.kind === (kind ?? 'video') && t.role === (kind === 'audio' ? 'music' : 'main'));
  useDragUi.setState({
    guide: at, hint: { x: e.clientX, y: e.clientY, text: mode === 'insert' ? 'Insert' : mode === 'overwrite' ? 'Overwrite' : newTrack ? 'New track' : 'Add' },
    ghost: { trackId: newTrack ? `new-${newTrack}` : fits ? under.id : (fallback?.id ?? ''), start: frame, duration: frames },
  });
  return { frame, mode, ...(fits ? { trackId: under.id } : {}), ...(newTrack ? { newTrack } : {}) };
}

function dropLabel(payload: DragPayload, e: DragEvent): string {
  const clip = clipUnder(e);
  if (payload.type === 'transition') return clip ? `${transitionDef(payload.id)?.name ?? 'Transition'} ${nearStart(e, clip) ? 'at the start' : 'at the end'}` : 'Drop on a clip';
  return clip && clip.kind !== 'audio' ? `Use on "${clip.name}"` : 'Drop on a clip';
}

const nearStart = (e: DragEvent, clip: Clip): boolean => frameAt(e.clientX) - clip.start < clip.duration / 2;

export function dropPayload(payload: DragPayload, e: DragEvent, place: DropPlace): void {
  const at = place.frame / exactFps(getSequence().fps);
  const on = place.trackId ? { trackId: place.trackId } : {};
  switch (payload.type) {
    case 'assets':
      withTrack(place, (trackId) => void addToTimeline(payload.ids, place.mode, trackId, place.frame));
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

/** Files dropped from the desktop: import them, then lay them down one after another where they were dropped. */
export async function dropFiles(files: PickedFile[], place: DropPlace): Promise<void> {
  const projectId = getProject().id;
  const assets = await importFiles(files);
  if (!assets.length) return;
  const sequenceId = getSequence().id;
  try {
    const ready = [];
    for (const asset of assets) if (asset.kind === 'video' || asset.kind === 'audio' || asset.kind === 'image') ready.push(await whenUsable(asset.id));
    if (!ready.length || getProject().id !== projectId || getSequence().id !== sequenceId) return;
    const sound = ready.every((a) => a.kind === 'audio');
    const track = place.trackId ? getSequence().tracks.find((t) => t.id === place.trackId) : undefined;
    const suits = track && (track.kind === 'audio') === sound;
    addToTimeline(ready.map((a) => a.id), place.mode, suits ? track.id : undefined, place.frame);
  } catch (error) {
    showError(error);
  }
}


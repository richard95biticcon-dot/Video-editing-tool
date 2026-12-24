/** What the keyboard, the toolbar and the menus do. Each action works out what the user means from the selection and playhead. */
import {
  allClips, canBeOne, clipEnd, copyOf, exactFps, findClip, framesToSeconds, goesOnWith, mainTrack, nestedIn, sequenceDuration, shotAt, soundWithin, withPartners, type Clip, type CommandInput, type Project,
  type Sequence,
} from '@cutroom/core';
import { toast } from '../state/app';
import { getProject, getSequence, run, runTogether, select, setFocus, undo, useProjectStore } from '../state/project';
import { clipUnderPlayhead, currentFrame, currentSeconds, seek, useTransport } from '../state/transport';
import { useView } from '../state/view';
import { alongside, meant, toCopy, withOwn, type Meant } from './pairs';
import type { Cut } from './panels/transitions/cuts';
import { HEADER, MAX_ZOOM, MIN_ZOOM } from './timeline/geometry';
import { nameMarker } from './timeline/naming';
import { getScroller } from './timeline/view';
import { canPart, cutAt, trimEdit } from './trim/cut';
import { showPassing } from './trim/store';

export const selectedIds = (): string[] => useProjectStore.getState().selection;

/** The selection, or the clip under the playhead when nothing is selected. */
export function targets(): string[] {
  const ids = selectedIds();
  if (ids.length) return ids;
  const clip = clipUnderPlayhead();
  return clip ? [clip.id] : [];
}

/** The same as clips, in which the sound of a shot goes without saying. */
export const meantNow = (): Meant => meant(getProject(), targets(), useProjectStore.getState().apart);

/** Picked with Alt, clips are changed without what they are linked to. */
const alone = (): { alone?: true } => (useProjectStore.getState().apart ? { alone: true } : {});

const seconds = (frames: number, seq: Sequence = getSequence()): number => framesToSeconds(frames, seq.fps);

/** The selected clips at a frame. Whoever has cut one of them and goes on along it still means that one, though only the part before the cut is selected. */
function chosenAt(seq: Sequence, at: number): Clip[] {
  return selectedIds().flatMap((id) => {
    const { clip, track, index } = findClip(seq, id)!;
    const next = track.clips[index + 1];
    if (at > clip.start && at < clipEnd(clip)) return clip;
    return next && at >= next.start && at < clipEnd(next) && goesOnWith(clip, next, seq.fps) ? next : [];
  });
}

export function split(everything = false): void {
  const at = currentFrame();
  const { selection, apart } = useProjectStore.getState();
  const chosen = chosenAt(getSequence(), at).map((c) => c.id);
  if (everything || !chosen.length) run('split_clip', { at: seconds(at) });
  else if (run('split_clip', { at: seconds(at), clipIds: chosen, ...alone() }) && chosen.some((id) => !selection.includes(id))) select(chosen, 'replace', apart);
}

/** What can be made one clip again: the parts among the selected clips, or with one alone the parts before and after it that it goes on with. */
export function joinable(): string[] {
  const { tracks, fps } = getSequence();
  const ids = new Set(targets());
  const cuts = tracks.filter((t) => t.role !== 'captions').flatMap(({ clips }) => clips.flatMap((c, i) => (i && canBeOne(clips[i - 1]!, c, fps) ? [[clips[i - 1]!.id, c.id]] : [])));
  const [inside, touching] = [cuts.filter((cut) => cut.every((id) => ids.has(id))), cuts.filter((cut) => cut.some((id) => ids.has(id)))];
  return [...new Set((inside.length ? inside : touching).flat())];
}

export function join(): void {
  const parts = joinable();
  const chosen = parts.length ? parts : targets();
  if (chosen.length < 2) {
    toast('Nothing was cut here.', { detail: 'A clip can be joined with the one beside it where that goes on with the same picture or sound, as after a split.' });
    return;
  }
  const { selection } = useProjectStore.getState();
  const made = run('join_clips', { clipIds: chosen });
  if (made && selection.length) select(made.output.clipIds);
}

/**
 * Cuts away everything before or after the playhead on the clip under it, and closes the hole. With nothing selected that is the footage: a title or
 * a label lies on top of it, but nobody who watches and cuts means those.
 */
export function trimToPlayhead(side: 'start' | 'end'): void {
  const at = currentFrame();
  const seq = getSequence();
  const chosen = chosenAt(seq, at);
  const clip = [...chosen, ...(mainTrack(seq)?.clips ?? []), shotAt(getProject(), seq, at)?.ground, clipUnderPlayhead()].find((c) => c && at > c.start && at < clipEnd(c));
  if (!clip) {
    toast('Put the playhead inside a clip first.');
    return;
  }
  // What is heard of a shot stays where it is when only its picture is cut, so nothing can close up.
  const lone = useProjectStore.getState().apart && chosen.includes(clip) && withPartners(seq, [clip.id], false).size > 1;
  const others = chosen.includes(clip) ? chosen.filter((c) => c !== clip).map((c) => c.id) : [];
  const result = run('trim_clip', { clipId: clip.id, [side]: seconds(at), ...(lone ? { ripple: 'none', alone: true } : { ripple: 'all', ...(others.length ? { with: others } : {}) }) });
  if (result && side === 'start' && !lone) seek(clip.start);
}

/** Brings the nearest cut to the playhead: of the selected clips, or of the main track. */
export function extendToPlayhead(): void {
  const { selection: clipIds, apart } = useProjectStore.getState();
  const [seq, at] = [getSequence(), currentFrame()];
  const cuts = apart ? clipIds.flatMap((clipId) => (['start', 'end'] as const).flatMap((where) => cutAt(seq, { clipId, where }) ?? [])) : [];
  const nearest = cuts.reduce<Cut | null>((best, cut) => (!best || Math.abs(cut.at - at) < Math.abs(best.at - at) ? cut : best), null);
  if (nearest && nearest.at !== at && canPart(getProject(), nearest)) {
    const { name, input } = trimEdit(nearest, 'alone', at - nearest.at, seq.fps, false);
    run(name, input as never);
  } else run('extend_edit', { to: currentSeconds(), ...(clipIds.length ? { clipIds } : {}) });
}

export function remove(ripple: boolean): void {
  const { selection, focus } = useProjectStore.getState();
  if (focus?.type === 'transition') run('set_transition', { clipIds: [focus.clipId], type: null, where: focus.where });
  else if (focus?.type === 'marker') run('remove_markers', { markerIds: [focus.id] });
  else if (focus?.type === 'key') run('remove_keyframes', { clipId: focus.clipId, path: focus.path, at: seconds(focus.t) });
  else if (selection.length) run('delete_clips', { clipIds: selection, ripple: ripple ? 'all' : 'none', ...alone() });
  else if (getSequence().inPoint === null && getSequence().outPoint === null) toast('Select something to delete.');
  else cutMarked(ripple);
}

/** Takes what lies between the in and the out point out of every track. The marks go with it, as one step. */
export function cutMarked(close = true): void {
  const seq = getSequence();
  const range = { start: seconds(seq.inPoint ?? 0), end: seconds(seq.outPoint ?? sequenceDuration(seq)) };
  runTogether(close ? 'Cut out what is marked' : 'Empty what is marked', (options) => {
    run('delete_ranges', { ranges: [range], close }, options);
    run('set_range', { in: null, out: null }, options);
  });
}

export function nudge(frames: number): void {
  const clipIds = selectedIds();
  if (clipIds.length) run('move_clips', { clipIds, by: seconds(frames), ...alone() }, { coalesce: 'nudge' });
}

/** Two selected clips change places. With a direction it is the selected one and its neighbour, so that a shot can be walked along its track. */
export function swap(way?: 1 | -1): void {
  const { clips: [one, two, more] } = meantNow();
  if (!one || more) return void toast(way ? 'Select one clip first.' : 'Select two clips first.');
  const { track, index } = findClip(getSequence(), one.id)!;
  const other = two ?? (way && track.clips[index + way]);
  if (!other) return void toast(way ? `No clip lies ${way > 0 ? 'behind' : 'in front of'} it on "${track.name}".` : 'Select two clips first.');
  if (run('swap_clips', { clipId: one.id, withId: other.id }) && !selectedIds().length) select([one.id]);
}

export function slip(frames: number): void {
  const [clipId] = selectedIds();
  if (!clipId) return;
  if (findClip(getSequence(), clipId)!.track.kind === 'video') showPassing({ kind: 'slip', clipId }, true);
  run('slip_clip', { clipId, by: seconds(frames) }, { coalesce: `slip ${clipId}` });
}

export function duplicate(): void {
  const ids = selectedIds();
  const made = ids.length ? run('duplicate_clips', useProjectStore.getState().apart ? { clipIds: ids, alone: true } : toCopy(getProject(), getSequence(), ids)) : null;
  if (made) select(made.output.newClipIds);
}

// ---------------------------------------------------------------------------------------------------------------------
// Copy and paste. The clipboard holds the clips themselves and what is nested in them, so they can be pasted after the
// originals are gone, into another sequence, or into another project that has the same media.

let clipboard: { from: Sequence; sequences: Record<string, Sequence> } | null = null;

export const canPaste = (): boolean => clipboard !== null;
const copiedClips = (): Clip[] => clipboard?.from.tracks.flatMap((t) => t.clips) ?? [];
/** The copied clip whose look can be given to others: the picture of a shot, and not its sound, where there is one. */
export const copiedLook = (): Clip | undefined => copiedClips().find((c) => c.kind !== 'audio') ?? copiedClips()[0];

function keep(project: Project, seq: Sequence, ids: ReadonlySet<string>): void {
  const from = { ...seq, markers: [], tracks: seq.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => ids.has(c.id)).map((c) => copyOf(project, seq, c, ids)) })) };
  clipboard = { from, sequences: nestedIn(project, from) };
}

export function copy(): void {
  const { selection, apart } = useProjectStore.getState();
  const ids = apart ? new Set(selection) : withOwn(getProject(), getSequence(), selection);
  if (!ids.size) return;
  keep(getProject(), getSequence(), ids);
  const { length } = meant(getProject(), [...ids], apart).clips;
  toast(length === 1 ? 'Clip copied.' : `${length} clips copied.`, { life: 1500 });
}

export function cut(): void {
  const [project, seq, clipIds] = [getProject(), getSequence(), selectedIds()];
  if (!clipIds.length || !run('delete_clips', { clipIds, ...alone() })) return;
  // What belonged to a shot went with it. It comes back with it where that is pasted.
  const left = new Set(allClips(getSequence()).map(({ clip }) => clip.id));
  const gone = new Set(allClips(seq).flatMap(({ clip }) => (left.has(clip.id) ? [] : [clip.id])));
  // Another shot in the frame came down to the place of one that was cut, and is that clip now.
  for (const id of clipIds) if (left.has(id)) gone.delete(alongside(seq, [id]).find((other) => gone.has(other) && !clipIds.includes(other)) ?? '');
  keep(project, seq, new Set([...gone, ...clipIds]));
}

export function paste(mode: 'place' | 'insert' | 'overwrite' = 'place'): void {
  if (!clipboard) {
    toast('Nothing to paste yet. Copy a clip first.');
    return;
  }
  const made = run('paste_clips', { ...clipboard, at: currentSeconds(), mode });
  if (!made) return;
  const ids = made.output.newClipIds;
  select(ids);
  const seq = getSequence();
  seek(Math.max(...ids.map((id) => clipEnd(findClip(seq, id)!.clip))));
}

export function pasteAttributes(what?: CommandInput<'paste_attributes'>['what']): void {
  const source = copiedLook();
  const clipIds = selectedIds();
  if (!source || !clipIds.length || !findClip(getSequence(), source.id)) {
    toast('Copy one clip on this timeline, select the others, then paste its look.');
    return;
  }
  run('paste_attributes', { fromClipId: source.id, clipIds, ...(what ? { what } : {}) });
}

// ---------------------------------------------------------------------------------------------------------------------

export function selectAll(): void {
  select(allClips(getSequence()).map((c) => c.clip.id));
}

/** Everything from here on, on this track or on all of them. */
export function selectForward(from: Clip, trackId: string | null): void {
  select(allClips(getSequence()).filter(({ clip, track }) => clip.start >= from.start && (!trackId || track.id === trackId)).map((c) => c.clip.id));
}

/** Every clip that begins at the playhead or later, on all tracks. */
export function selectFromPlayhead(): void {
  const at = currentFrame();
  const ids = allClips(getSequence()).filter(({ clip }) => clip.start >= at).map((c) => c.clip.id);
  select(ids);
  if (!ids.length) toast('No clip begins after the playhead.');
}

/** The main track without gaps, or free again. */
export function toggleClosedUp(): void {
  const on = !getSequence().closedUp;
  if (run('keep_closed_up', { on })) toast(on ? 'The main track stays without gaps.' : 'The main track can have gaps again.', { detail: on ? 'Later clips follow every edit, and titles, b-roll and sounds go along with the footage under them. Music stays.' : 'Clips stay where you put them.' });
}

export function detachAudio(): void {
  const [seq, { assets }] = [getSequence(), getProject()];
  const ids = targets().filter((id) => soundWithin(findClip(seq, id)!.clip, assets));
  if (!ids.length) toast('Select a video clip that still has its own sound.');
  else runTogether('Detach audio', (o) => {
    for (const clipId of ids) run('detach_audio', { clipId }, o);
  });
}

/** A second time on the same frame it opens the name of the marker that is there. While the video plays, marks are tapped in one after another and nothing else changes. */
export function addMarker(): void {
  const { playing } = useTransport.getState();
  const here = getSequence().markers.find((m) => !m.feedback && m.at === currentFrame());
  if (here && !playing) return nameMarker(here.id);
  const made = run('add_marker', { at: currentSeconds() });
  if (made && !playing) setFocus({ type: 'marker', id: String(made.output.markerId) });
}

/** Begins a chapter, at the playhead or where something is said, and asks what to call it. */
export function addChapter(at = currentSeconds(), name = ''): void {
  const made = run('add_marker', { at, name, kind: 'chapter' });
  if (!made) return;
  seek(getSequence().markers.find((m) => m.id === made.output.markerId)!.at);
  nameMarker(String(made.output.markerId));
}

export function goToMark(edge: 'in' | 'out'): void {
  const { inPoint, outPoint } = getSequence();
  const at = edge === 'in' ? inPoint : outPoint;
  if (at === null) toast(edge === 'in' ? 'No in point is set yet.' : 'No out point is set yet.');
  // The out point lies behind the last frame of the range, which is the one worth seeing.
  else seek(edge === 'in' ? at : at - 1);
}

export function markRange(edge: 'in' | 'out' | 'clear' | 'clip'): void {
  const seq = getSequence();
  if (edge === 'clear') run('set_range', { in: null, out: null });
  else if (edge === 'clip') {
    const clips = targets().map((id) => findClip(seq, id)!.clip);
    if (clips.length) run('set_range', { in: seconds(Math.min(...clips.map((c) => c.start))), out: seconds(Math.max(...clips.map(clipEnd))) });
  } else if (edge === 'in') run('set_range', { in: currentSeconds() });
  else run('set_range', { out: seconds(currentFrame() + 1) });
}

export function toggleEnabled(): void {
  const { clips, heard } = meantNow();
  if (clips.length) run('set_clip', { clipIds: [...new Set([...clips, ...heard.flat()])].map((c) => c.id), enabled: !clips[0]!.enabled });
}

/** What is heard falls silent, or can be heard again. Where the sound of a shot lies beside it, that is the one: with both it would be heard twice. */
export function toggleMuted(): void {
  const sounds = meantNow().heard.flat();
  if (sounds.length) run('set_audio', { clipIds: sounds.map((c) => c.id), muted: !sounds[0]!.audio.muted });
}

/** Louder or quieter than now, every sound from where it is. */
export function louder(by: number): void {
  const sounds = meantNow().heard.flat();
  if (sounds.length) run('set_audio', { clipIds: sounds.map((c) => c.id), volumeBy: by }, { coalesce: 'louder' });
  else toast('Nothing is heard here. Select a clip with sound first.');
}

export function group(): void {
  const { selection } = useProjectStore.getState();
  if (selection.length < 2) toast('Select two clips or more to group them.');
  else if (run('link_clips', { clipIds: selection, action: 'group' })) toast(`${selection.length} clips are one group now. They are selected and moved together.`);
}

export function ungroup(): void {
  const ids = selectedIds();
  if (ids.some((id) => findClip(getSequence(), id)!.clip.groupId)) run('link_clips', { clipIds: ids, action: 'ungroup' });
  else toast('Select a clip of a group first.');
}

/** Ties clips together, such as a picture and its sound, or releases those that are. */
export function toggleLink(): void {
  const ids = selectedIds();
  const tied = ids.some((id) => findClip(getSequence(), id)!.clip.linkId);
  if (tied || ids.length > 1) run('link_clips', { clipIds: ids, action: tied ? 'unlink' : 'link' });
  else toast('Select two clips or more to link them.');
}

export function nest(): void {
  const [clipIds, seq] = [selectedIds(), getSequence()];
  const pictures = clipIds.map((id) => findClip(seq, id)!.clip).filter((c) => c.kind !== 'audio');
  if (!pictures.length) return void toast('Select clips with a picture first.');
  const made = run('nest_clips', { clipIds, name: pictures.length > 1 ? 'Nested clips' : pictures[0]!.name });
  if (made) select([made.output.clipId]);
}

/** Adds a plain dissolve at the cut nearest to the playhead, or at the start of the selected clips. */
export function addTransition(type = 'dissolve'): void {
  if (selectedIds().length) {
    const { clips } = meantNow();
    const pictures = clips.filter((c) => c.kind !== 'audio');
    run('set_transition', { clipIds: (pictures.length ? pictures : clips).map((c) => c.id), type });
    return;
  }
  const at = currentFrame();
  const cuts = getSequence().tracks.filter((t) => t.kind === 'video' && t.role !== 'captions').flatMap((t) => t.clips.filter((c, i) => i > 0 && clipEnd(t.clips[i - 1]!) === c.start));
  const nearest = cuts.sort((a, b) => Math.abs(a.start - at) - Math.abs(b.start - at))[0];
  if (nearest) run('set_transition', { clipIds: [nearest.id], type });
  else toast('There is no cut to put a transition on yet.');
}

export function freeze(): void {
  const clip = clipUnderPlayhead();
  if (clip) run('freeze_frame', { clipId: clip.id, at: currentSeconds() });
}

/** Another one is open right after, which can look much the same. So it says what went, and offers it back. */
export function deleteTimeline(sequenceId: string): void {
  const { name } = getProject().sequences[sequenceId]!;
  if (!run('delete_sequence', { sequenceId })) return;
  toast(`"${name}" is deleted.`, { tone: 'ok', life: 12_000, detail: `"${getSequence().name}" is open now.`, action: { label: 'Undo', run: undo } });
}

/** Adds media at the playhead: into free space, or by pushing or replacing what is there. */
export function addToTimeline(assetIds: string[], mode: 'place' | 'insert' | 'overwrite' | 'append' = 'place', trackId?: string, atFrame = currentFrame()): string[] {
  const made: string[] = [];
  runTogether(assetIds.length > 1 ? `Add ${assetIds.length} clips` : 'Add clip', (options) => {
    let at = seconds(atFrame);
    for (const assetId of assetIds) {
      const { output } = run('add_clip', { assetId, mode, ...(mode === 'append' ? {} : { at }), ...(trackId ? { trackId } : {}) }, options);
      made.push(output.clipId);
      at = output.end;
    }
  });
  if (made.length) select(made);
  return made;
}

export function zoomToFit(): void {
  const scroller = getScroller();
  const seq = getSequence();
  const length = sequenceDuration(seq) / exactFps(seq.fps);
  if (!length || !scroller) return;
  useView.setState({ zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, (scroller.clientWidth - HEADER - 60) / length)) });
  scroller.scrollLeft = 0;
}

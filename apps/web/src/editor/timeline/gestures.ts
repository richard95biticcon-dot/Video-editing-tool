/** Everything the mouse can do on the timeline. Each drag previews by running the real command, so letting go never surprises. */
import { allClips, clipEnd, findClip, isKeptClosed, ownShot, sampleKeyframes, sharedEdges, sourceSpan, withPartners, type Clip, type Keyframe, type Track } from '@cutroom/core';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { useKeyChoice } from '../../keys/store';
import { speedText } from '../../lib/format';
import { dragPointer, type Handlers } from '../../lib/pointer';
import { printCombo } from '../../lib/shortcuts';
import { toast } from '../../state/app';
import { beginGesture, cancelGesture, finishGesture, getProject, getSequence, resetGesture, run, runTogether, select, setFocus, undo, updateGesture, updateGestureMany, useProjectStore } from '../../state/project';
import { currentFrame, seek } from '../../state/transport';
import { useView } from '../../state/view';
import { selectForward } from '../actions';
import { openClip } from '../openClip';
import { meant, pickedWith, toCopy } from '../pairs';
import { edgeOf, joined } from '../panels/transitions/cuts';
import { canPart, cutAt, leadAt, trimEdit, type Side, type Subject } from '../trim/cut';
import { endPassing, showPassing } from '../trim/store';
import { yToLevel } from './ClipPicture';
import { coveredBy, coverWords, shotBehind } from './covers';
import { snap, snapPoints } from './geometry';
import { clearDragUi, contentY, edgeScroll, frameAt, laneX, ppf, secondsOf, signed, trackAt, useDragUi } from './view';

type Down = ReactPointerEvent<HTMLElement | SVGElement>;

/** How close, in pixels, an edge has to come before it sticks. */
const REACH = 9;

const snapped = (edges: number[], delta: number, points: number[], off: boolean) =>
  useView.getState().snapping && !off ? snap(edges, delta, points, REACH / ppf()) : { delta, at: null };

const ui = useDragUi.setState;
const command = (e: { ctrlKey: boolean; metaKey: boolean }): boolean => e.ctrlKey || e.metaKey;

/** Frames moved since the press, counting any scrolling in between. */
function travel(down: Down): (clientX: number) => number {
  const from = laneX(down.clientX);
  return (clientX) => Math.round((laneX(clientX) - from) / ppf());
}

function refuseLocked(track: Track): boolean {
  if (track.locked) toast(`"${track.name}" is locked.`, { detail: 'Click the padlock on the track to unlock it.' });
  return track.locked;
}

/** Pressing on the body of a clip. What happens next depends on the tool. */
export function pressClip(e: Down, clip: Clip, track: Track): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  const { tool } = useView.getState();
  if (tool === 'blade') return blade(e, clip, track);
  if (tool === 'forward') {
    selectForward(clip, e.shiftKey ? track.id : null);
    return moveClips(e, clip, track, false);
  }
  if (refuseLocked(track)) return select([clip.id]);
  if (tool === 'slip') return slip(e, clip);
  if (tool === 'slide') return slide(e, clip);
  if (tool === 'roll') return moveCut(e, clip, laneX(e.clientX) / ppf() - clip.start < clip.duration / 2 ? 'start' : 'end', true);
  moveClips(e, clip, track, true);
}

/** On the body of a clip. Its ends open the trimming view, and what else can be taken hold of there means something of its own. */
export function doubleClick(e: ReactMouseEvent<HTMLElement>, clip: Clip): void {
  const handle = (e.target as Element).closest('[data-part], [data-point], button');
  if (!handle && useView.getState().tool === 'select' && !e.shiftKey && !e.altKey && !command(e)) openClip(clip, frameAt(e.clientX));
}

const moveClips = (e: Down, clip: Clip, track: Track, choose: boolean): void => dragPointer(e, movingClips(e, clip, track, choose));

function movingClips(e: Down, clip: Clip, track: Track, choose: boolean): Handlers {
  const seq = getSequence();
  const was = useProjectStore.getState();
  const own = pickedWith(getProject(), clip);
  const adding = e.shiftKey || command(e);
  const wasSelected = was.selection.includes(clip.id);
  /** `apart`: without what they are linked to. What was selected before has to be named in full then. */
  const pick = ({ ids, apart }: typeof own, out = false): void => {
    const kept = !adding ? [] : apart && !was.apart ? [...withPartners(seq, was.selection)] : was.selection;
    const others = kept.filter((id) => !ids.includes(id));
    select(out ? others : [...others, ...ids], 'replace', apart || (adding && was.apart));
  };
  if (choose && !wasSelected) pick(own);

  const chosen = useProjectStore.getState();
  const ids = [clip.id, ...chosen.selection.filter((id) => id !== clip.id)];
  // A shot on a track without gaps only moves together with its sound.
  const alone = chosen.apart && !ids.some((id) => isKeptClosed(seq, findClip(seq, id)!.track));
  const moving = alone ? new Set(ids) : withPartners(seq, ids);
  const clips = allClips(seq).filter((c) => moving.has(c.clip.id));
  const earliest = Math.min(...clips.map((c) => c.clip.start));
  const edges = [...new Set(clips.flatMap((c) => [c.clip.start, clipEnd(c.clip)]))];
  const moved = travel(e);
  const laid = track.clips.filter((c) => moving.has(c.id));
  const block = { start: laid[0]!.start, duration: clipEnd(laid.at(-1)!) - laid[0]!.start };
  // Without a hole in it, and with nothing else that begins earlier, it can go between two shots as one.
  const solid = block.start === earliest && laid.reduce((sum, c) => sum + c.duration, 0) === block.duration;
  let copying = false;
  let zone: 'video' | 'audio' | null = null;
  let landing = earliest;
  let lost: Clip[] = [];
  let where: { trackId?: string; alone?: true } = {};
  /** Whoever drags a copy away goes on with that. */
  let copies: string[] = [];
  const put = (go: typeof run, to: number, mode: 'overwrite' | 'insert'): void => {
    const input = { clipIds: ids, mode, ...where };
    const made = copying ? go('duplicate_clips', { ...input, ...(alone ? {} : toCopy(getProject(), seq, ids)), at: secondsOf(to) }) : go('move_clips', { ...input, to: secondsOf(to) });
    if (made) copies = 'newClipIds' in made.output ? made.output.newClipIds : [];
  };
  const takeCopies = () => copies.length && select(copies);

  return {
    start: () => {
      if (!refuseLocked(track)) beginGesture();
    },
    tick: (m) => edgeScroll(m.x),
    move: ({ x, y, event }) => {
      if (track.locked) return;
      copying = event.altKey;
      const points = snapPoints(getProject(), seq, copying ? new Set() : moving, currentFrame());
      const { delta, at } = snapped(edges, Math.max(-earliest, moved(x)), points, event.shiftKey);
      landing = Math.max(0, earliest + delta);
      const under = trackAt(y);
      zone = under === 'above' && track.kind === 'video' ? 'video' : under === 'below' && track.kind === 'audio' ? 'audio' : null;
      lost = [];
      if (zone) {
        ui({ guide: at, zone, hint: { x, y, text: 'New track' } });
        resetGesture();
        return;
      }
      // As it was before the drag: what is on screen now has been covered already.
      const onto = (typeof under === 'object' && under.kind === track.kind && !under.locked && seq.tracks.find((t) => t.id === under.id)) || track;
      where = { ...(onto.id === track.id ? {} : { trackId: onto.id }), ...(alone ? { alone } : {}) };
      const [closed, there, by] = [isKeptClosed(seq, onto), onto.clips.filter((c) => copying || !moving.has(c.id)), landing - earliest];
      // At a cut of the story a shot goes between the two others. Anywhere else it lies over what is there.
      const reach = event.shiftKey || !useView.getState().snapping ? 0 : REACH / ppf();
      const behind = solid && !closed && onto.role === 'main' && !command(event) ? shotBehind(there, { ...block, start: earliest + Math.max(-earliest, moved(x)) }, reach) : undefined;
      if (behind) landing = behind.start;
      put(updateGesture as typeof run, landing, behind || command(event) ? 'insert' : 'overwrite');
      // Between two others, which is not where the pointer is.
      if (closed) return ui({ guide: null, zone, hint: { x, y, text: copying ? 'copy' : signed(findClip(getSequence(), clip.id)!.clip.start - clip.start) } });
      const how = copying ? '  copy' : command(event) ? '  insert' : '';
      if (behind) return ui({ guide: null, zone, hint: { x, y, text: `In front of "${behind.name}"${how}` } });
      const covered = command(event) ? null : coveredBy(there, laid.map((c) => ({ start: c.start + by, duration: c.duration })));
      const words = covered && coverWords(covered, secondsOf);
      lost = covered?.gone ?? [];
      ui({ guide: at, zone, hint: { x, y, text: `${signed(by)}${how}`, ...(words ? { keys: `${words}. ${printCombo('mod')} makes room instead.`, warns: lost.length > 0 } : {}) } });
    },
    end: () => {
      clearDragUi();
      if (track.locked) return;
      if (!zone) {
        finishGesture();
        takeCopies();
        const [first] = lost;
        if (first) tellLost(lost, clip, () => {
          put(run, first.start - block.start + earliest, 'insert');
          takeCopies();
        });
        return;
      }
      cancelGesture();
      const kind = zone;
      runTogether('Move to a new track', (options) => {
        const videos = getSequence().tracks.filter((t) => t.kind === 'video');
        const index = kind === 'video' && videos.at(-1)?.role === 'captions' ? { index: videos.length - 1 } : {};
        const { trackId } = run('add_track', { kind, ...index }, options).output;
        if (copying) copies = run('duplicate_clips', { clipIds: ids, at: secondsOf(landing), mode: 'overwrite', trackId, ...(alone ? { alone } : {}) }, options).output.newClipIds;
        else run('move_clips', { clipIds: ids, to: secondsOf(landing), trackId, ...(alone ? { alone } : {}) }, options);
      });
      takeCopies();
    },
    click: (event) => {
      if (!choose) return;
      if (event.altKey) pick({ ids: [clip.id], apart: own.apart || own.ids.length > 1 }, adding && wasSelected);
      else if (!adding || wasSelected) pick(own, adding);
    },
    cancel: () => {
      clearDragUi();
      cancelGesture();
    },
  };
}

/** What was covered completely is nowhere to be seen any more. */
function tellLost(lost: readonly Clip[], under: Clip, makeRoom: () => void): void {
  const newest = () => useProjectStore.getState().history.past.at(-1)?.id;
  const step = newest();
  const many = lost.length > 1;
  toast(many ? `${lost.length} clips are gone.` : `"${lost[0]!.name}" is gone.`, {
    life: 12_000, detail: `"${under.name}" lies in ${many ? 'their' : 'its'} place now.`,
    action: { label: 'Make room instead', run: () => {
      if (newest() !== step) return void toast('Something else was changed since then.', { detail: 'Undo leads back to it, step by step.' });
      undo();
      makeRoom();
    } },
  });
}

/** Pressing on the left or right edge of a clip. */
export function pressEdge(e: Down, clip: Clip, track: Track, side: 'start' | 'end'): void {
  if (e.button !== 0) return;
  const { tool } = useView.getState();
  if (tool === 'blade' || tool === 'forward' || tool === 'slip' || tool === 'slide') return pressClip(e, clip, track);
  e.stopPropagation();
  if (refuseLocked(track)) return;
  // A caption lasts as long as its words are spoken, so it can only be trimmed.
  if (tool === 'stretch' && clip.kind !== 'caption' && !e.altKey) return stretch(e, clip, side);
  moveCut(e, clip, side, tool === 'roll');
}

/**
 * Drags one end of a clip. Other selected clips that end there too go along, and so does what stands on a card. With the roll tool, or with Alt, both
 * clips of a cut change and nothing else moves. Where somebody is heard Alt moves only the picture, or only the sound (J and L cuts), and at a free end
 * only this clip. It can be pressed and let go on the way.
 */
function moveCut(e: Down, clip: Clip, side: 'start' | 'end', rolling: boolean): void {
  const seq = getSequence();
  const { track, index } = findClip(seq, clip.id)!;
  const cut = edgeOf(track, index, side);
  const parts = canPart(getProject(), cut);
  const end: Side = side === 'start' ? 'after' : 'before';
  const wayOf = (alt: boolean): Side => (alt && parts ? 'alone' : joined(cut) && (alt || rolling) ? 'both' : end);
  let way = wayOf(e.altKey);
  if (rolling && way === end) {
    toast('Rolling needs two clips that touch.');
    return;
  }
  const own = pickedWith(getProject(), clip);
  if (!useProjectStore.getState().selection.includes(clip.id)) select(own.ids, 'replace', own.apart);
  const { selection, apart } = useProjectStore.getState();
  const picked = apart ? [] : selection.filter((id) => id !== clip.id && !findClip(seq, id)?.track.locked);
  // Without anybody named a card still takes along what stands on it.
  const names = picked.length ? picked : undefined;
  const others = sharedEdges(seq, clip.id, { head: side === 'start', tail: side === 'end' }, names, (t) => !t.locked).map((o) => o.id);
  const linked = withPartners(seq, [clip.id], false);
  const company = others.filter((id) => !linked.has(id)).length;
  let lone = e.altKey;

  const [sound, place] = [track.kind === 'audio', { clipId: clip.id, where: side }];
  const both = [cut.before, cut.after].flatMap((c) => c?.id ?? []);
  // The cut of the sound is where a picture that moves alone sticks, so that the two can come together again.
  const pointsFor = (): number[] => snapPoints(getProject(), seq, way === 'alone' ? new Set(both) : withPartners(seq, way === end ? [clip.id, ...(lone ? [] : others)] : both, false), currentFrame());
  const watched = (): Subject => ({ kind: 'cut', ...place, side: way });
  const moved = travel(e);
  let points = pointsFor();
  gesture(e, ({ x, y, event }) => {
    const next = wayOf(event.altKey);
    if (next !== way || (company && event.altKey !== lone)) {
      way = next;
      lone = event.altKey;
      resetGesture();
      points = pointsFor();
      if (!sound) showPassing(watched());
    }
    const { delta, at } = snapped([cut.at], moved(x), points, event.shiftKey);
    const ripple = way === end && useView.getState().rippleTrim !== command(event);
    // Only those that share this edge: there may be thousands of others among what is selected.
    const along = company && lone ? { with: [] } : names ? { with: others } : {};
    if (way === end) updateGesture('trim_clip', { clipId: clip.id, [side === 'start' ? 'startBy' : 'endBy']: secondsOf(delta), ripple: ripple ? 'all' : 'none', ...along });
    else updateGestureMany([trimEdit(cut, way, delta, seq.fps, false)]);

    const [now, there] = [findClip(getSequence(), clip.id)!.clip, cutAt(getSequence(), place)!];
    const lead = way === 'alone' ? leadAt(getProject(), there) : 0;
    const only = `Only the ${sound ? 'sound' : 'picture'}`;
    ui({ guide: at, hint: way === end
      ? { x, y, text: `${signed(now.duration - clip.duration)}   ${secondsOf(now.duration).toFixed(2)}s${ripple ? '  ripple' : ''}`, ...(company && !lone ? { keys: `${company} more along. ${printCombo('alt')}: only this one` } : {}) }
      : { x, y, text: `${way === 'both' ? 'Roll' : only} ${signed(there.at - cut.at)}${lead ? `  ${lead > 0 ? 'J' : 'L'} cut` : ''}`, ...(way === 'both' && parts ? { keys: `${printCombo('alt')}: ${only.toLowerCase()}` } : {}) } });
  }, undefined, sound ? undefined : watched());
}

const gesture = (e: Down, move: Handlers['move'], click?: () => void, trims?: Subject): void => dragPointer(e, replaying(move, click, trims));

/** The common shape of a drag that replays one command. What it trims is shown in the preview meanwhile. */
function replaying(move: Handlers['move'], click?: () => void, trims?: Subject): Handlers {
  return {
    start: () => {
      beginGesture();
      if (trims) showPassing(trims);
    },
    tick: (m) => edgeScroll(m.x),
    move,
    end: () => {
      clearDragUi();
      finishGesture();
      if (trims) endPassing();
    },
    cancel: () => {
      clearDragUi();
      cancelGesture();
      if (trims) endPassing();
    },
    ...(click ? { click } : {}),
  };
}

function slip(e: Down, clip: Clip): void {
  select([...ownShot(getProject(), getSequence(), clip)]);
  const moved = travel(e);
  gesture(e, ({ x, y }) => {
    const { speed } = clip;
    updateGesture('slip_clip', { clipId: clip.id, by: -secondsOf(moved(x)) * (speed || 1) * (clip.reversed ? -1 : 1) });
    ui({ hint: { x, y, text: `Slip ${(findClip(getSequence(), clip.id)!.clip.sourceIn - clip.sourceIn).toFixed(2)}s` } });
  }, undefined, clip.kind === 'audio' ? undefined : { kind: 'slip', clipId: clip.id });
}

function slide(e: Down, clip: Clip): void {
  const seq = getSequence();
  select([...ownShot(getProject(), seq, clip)]);
  const moved = travel(e);
  const points = snapPoints(getProject(), seq, new Set([clip.id]), currentFrame()).filter((p) => p !== clip.start && p !== clipEnd(clip));
  gesture(e, ({ x, y, event }) => {
    const { delta, at } = snapped([clip.start, clipEnd(clip)], moved(x), points, event.shiftKey);
    updateGesture('slide_clip', { clipId: clip.id, by: secondsOf(delta) });
    ui({ guide: at, hint: { x, y, text: `Slide ${signed(findClip(getSequence(), clip.id)!.clip.start - clip.start)}` } });
  }, undefined, clip.kind === 'audio' ? undefined : { kind: 'slide', clipId: clip.id });
}

function stretch(e: Down, clip: Clip, side: 'start' | 'end'): void {
  const seq = getSequence();
  const partners = withPartners(seq, [clip.id], false);
  select([...partners]);
  const edge = side === 'start' ? clip.start : clipEnd(clip);
  const points = snapPoints(getProject(), seq, partners, currentFrame());
  const moved = travel(e);
  const timed = clip.kind === 'video' || clip.kind === 'audio' || clip.kind === 'sequence';
  gesture(e, ({ x, y, event }) => {
    const ripple = useView.getState().rippleTrim !== command(event);
    const { delta, at } = snapped([edge], moved(x), points, event.shiftKey);
    const wanted = side === 'start' ? Math.min(clipEnd(clip) - 1, Math.max(0, edge + delta)) : Math.max(clip.start + 1, edge + delta);
    updateGesture('stretch_clip', { clipId: clip.id, [side]: secondsOf(wanted), ripple: ripple ? 'all' : 'none' });
    const now = findClip(getSequence(), clip.id)!.clip;
    const length = secondsOf(now.duration);
    ui({ guide: at, hint: { x, y, text: `${timed ? `${speedText(sourceSpan(now, seq.fps) / length)}   ` : ''}${length.toFixed(2)}s${ripple ? '  ripple' : ''}` } });
  });
}

function blade(e: Down, clip: Clip, track: Track): void {
  if (refuseLocked(track)) return;
  const at = frameAt(e.clientX);
  const { delta } = snapped([at], 0, snapPoints(getProject(), getSequence(), new Set(), currentFrame()), false);
  const frame = at + delta > clip.start && at + delta < clipEnd(clip) ? at + delta : at;
  run('split_clip', { at: secondsOf(frame), ...(e.shiftKey ? {} : { clipIds: [clip.id], ...(e.altKey ? { alone: true } : {}) }) });
}

// ---------------------------------------------------------------------------------------------------------------------
// Sound

const VOLUME = 'audio.volume';
const half = (db: number): number => Math.round(db * 2) / 2;
const inRange = (db: number): number => Math.min(12, Math.max(-60, db));
const spoken = (db: number): string => (db <= -60 ? 'Silent' : `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`);
const topOf = (e: Down): number => e.currentTarget.closest('[data-clip]')!.getBoundingClientRect().top;
/** Alt adds a point, as in Resolve and Final Cut. Hands that know Premiere hold Ctrl or Command. */
const addsPoint = (e: Down): boolean => e.altKey || (command(e) && useKeyChoice.getState().set === 'premiere');

/** On the volume line of a clip. */
export function dragLevel(e: Down, clip: Clip, height: number): void {
  if (e.button !== 0) return;
  const { track } = findClip(getSequence(), clip.id)!;
  const { tool } = useView.getState();
  const adds = tool === 'select' && addsPoint(e);
  // With a key held the press means "this one too", not the volume. With another tool it means what the tool does.
  if (!adds && (e.shiftKey || command(e) || tool !== 'select')) return pressClip(e, clip, track);
  e.stopPropagation();
  if (refuseLocked(track)) return;
  const own = pickedWith(getProject(), clip);
  if (!useProjectStore.getState().selection.includes(clip.id)) select(own.ids, 'replace', own.apart);
  if (adds) return addPoint(e, clip, height);
  if (clip.keyframes[VOLUME]?.length) return dragPart(e, clip, track, height);
  const top = topOf(e);
  const { selection, apart } = useProjectStore.getState();
  const ids = meant(getProject(), selection, apart).heard.flat().map((c) => c.id);
  const level = replaying(({ x, y }) => {
    const db = half(yToLevel(y - top, height));
    // Zero is where most clips belong, so it is a little sticky.
    const volume = Math.abs(db) < 0.8 ? 0 : db;
    updateGesture('set_audio', { clipIds: ids.includes(clip.id) ? ids : [clip.id], volume });
    ui({ hint: { x, y, text: spoken(volume) } });
  });
  // The line lies where one takes hold of a clip. Up and down is the volume, sideways is the clip.
  dragPointer(e, { ...level, start: (m) => (Math.abs(m.dx) > Math.abs(m.dy) ? movingClips(e, clip, track, false) : level.start?.(m)) });
}

export function dragFade(e: Down, clip: Clip, side: 'in' | 'out'): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  if (refuseLocked(findClip(getSequence(), clip.id)!.track)) return;
  const start = side === 'in' ? clip.audio.fadeIn : clip.audio.fadeOut;
  const moved = travel(e);
  gesture(e, ({ x, y }) => {
    const frames = Math.min(clip.duration, Math.max(0, start + moved(x) * (side === 'in' ? 1 : -1)));
    updateGesture('set_audio', { clipIds: [clip.id], [side === 'in' ? 'fadeIn' : 'fadeOut']: secondsOf(frames) });
    ui({ hint: { x, y, text: `Fade ${side} ${secondsOf(frames).toFixed(2)}s` } });
  });
}

const draw = (clip: Clip, keys: readonly Keyframe[]) => ({ clipId: clip.id, path: VOLUME, keys: keys.map((k) => ({ ...k, t: secondsOf(k.t) })) });
const focusPoint = (clip: Clip, t: number): void => setFocus({ type: 'key', clipId: clip.id, path: VOLUME, t });

/** Pulls one of these points of the volume line to another place. With Shift it keeps its time or its volume, whichever it is moved less in. */
function pullPoint(e: Down, clip: Clip, keys: readonly Keyframe[], index: number, height: number, click: () => void): void {
  const key = keys[index]!;
  const top = topOf(e);
  const moved = travel(e);
  gesture(e, ({ x, y, dx, dy, event }) => {
    const sideways = Math.abs(dx) > Math.abs(dy);
    const t = event.shiftKey && !sideways ? key.t : Math.min((keys[index + 1]?.t ?? clip.duration) - 1, Math.max((keys[index - 1]?.t ?? -1) + 1, key.t + moved(x)));
    const v = event.shiftKey && sideways ? key.v : half(yToLevel(y - top, height));
    updateGesture('set_keyframes', draw(clip, keys.map((k, i) => (i === index ? { ...k, t, v } : k))));
    focusPoint(clip, t);
    ui({ hint: { x, y, text: spoken(v) } });
  }, click);
}

/** Presses on a point of the volume line. A click brings the playhead there, and Delete then takes out the point, not the clip. */
export function pressPoint(e: Down, clip: Clip, index: number, height: number): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  if (refuseLocked(findClip(getSequence(), clip.id)!.track)) return;
  const keys = clip.keyframes[VOLUME]!;
  const own = pickedWith(getProject(), clip);
  if (!useProjectStore.getState().selection.includes(clip.id)) select(own.ids, 'replace', own.apart);
  pullPoint(e, clip, keys, index, height, () => {
    seek(clip.start + keys[index]!.t);
    focusPoint(clip, keys[index]!.t);
  });
}

/** A new point where the line was pressed, at the volume it has there. Held on to, it can be pulled to its place at once. */
function addPoint(e: Down, clip: Clip, height: number): void {
  const t = Math.min(clip.duration - 1, Math.max(0, Math.round(laneX(e.clientX) / ppf()) - clip.start));
  const drawn = clip.keyframes[VOLUME] ?? [];
  const point: Keyframe = { t, v: Math.round(sampleKeyframes(drawn, t, clip.audio.volume) * 10) / 10, ease: 'inOut' };
  const keys = [...drawn.filter((k) => k.t !== t), point].sort((a, b) => a.t - b.t);
  pullPoint(e, clip, keys, keys.indexOf(point), height, () => {
    if (run('set_keyframes', draw(clip, keys))) focusPoint(clip, t);
  });
}

/** Pulls the volume line up or down between two points, and both points with it. */
function dragPart(e: Down, clip: Clip, track: Track, height: number): void {
  const keys = clip.keyframes[VOLUME]!;
  const at = laneX(e.clientX) / ppf() - clip.start;
  const next = keys.findIndex((k) => k.t > at);
  const held = next < 0 ? [keys.length - 1] : next === 0 ? [0] : [next - 1, next];
  const top = topOf(e);
  const from = yToLevel(e.clientY - top, height);
  const pull = replaying(({ x, y }) => {
    const by = half(yToLevel(y - top, height) - from);
    updateGesture('set_keyframes', draw(clip, keys.map((k, i) => (held.includes(i) ? { ...k, v: inRange(k.v + by) } : k))));
    ui({ hint: { x, y, text: held.length > 1 ? `${by > 0 ? '+' : ''}${by.toFixed(1)} dB on both points` : spoken(inRange(keys[held[0]!]!.v + by)) } });
  });
  dragPointer(e, { ...pull, start: (m) => (Math.abs(m.dx) > Math.abs(m.dy) ? movingClips(e, clip, track, false) : pull.start?.(m)) });
}

// ---------------------------------------------------------------------------------------------------------------------
// Transitions

/** `both`: it lies centred on a cut, so both halves grow together. */
export function pressTransition(e: Down, clip: Clip, where: 'start' | 'end', end?: { side: 'left' | 'right'; both: boolean }): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  setFocus({ type: 'transition', clipId: clip.id, where });
  if (!end) return;
  const transition = where === 'start' ? clip.transitionIn! : clip.transitionOut!;
  const moved = travel(e);
  gesture(e, ({ x, y }) => {
    const frames = Math.max(2, transition.duration + moved(x) * (end.side === 'left' ? -1 : 1) * (end.both ? 2 : 1));
    updateGesture('set_transition', { clipIds: [clip.id], type: transition.type, seconds: Math.min(5, secondsOf(frames)), where });
    ui({ hint: { x, y, text: `${secondsOf(frames).toFixed(2)}s` } });
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Empty space, ruler and markers

/** On empty space: drag draws a selection box, a click deselects and brings the playhead. */
export function pressEmpty(e: Down): void {
  if (e.button !== 0) return;
  const { tool } = useView.getState();
  const from = { x: laneX(e.clientX), y: contentY(e.clientY) };
  const adding = e.shiftKey || command(e);
  const before = adding ? useProjectStore.getState().selection : [];
  if (tool === 'forward') {
    const seq = getSequence();
    const frame = frameAt(e.clientX);
    select(allClips(seq).filter(({ clip }) => clip.start >= frame).map(({ clip }) => clip.id));
    return;
  }
  dragPointer(e, {
    tick: (m) => edgeScroll(m.x),
    move: ({ x, y, event }) => {
      const to = { x: laneX(x), y: contentY(y) };
      const box = { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) };
      ui({ marquee: box });
      const seq = getSequence();
      const [a, b] = [box.x / ppf(), (box.x + box.width) / ppf()];
      const inside = new Set(before);
      for (const row of document.querySelectorAll<HTMLElement>('[data-track]')) {
        if (row.offsetTop + row.offsetHeight < box.y || row.offsetTop > box.y + box.height) continue;
        for (const clip of seq.tracks.find((t) => t.id === row.dataset.track)?.clips ?? []) if (clip.start < b && clipEnd(clip) > a) inside.add(clip.id);
      }
      const next = [...inside];
      const { selection, apart } = useProjectStore.getState();
      // With Alt only what the box touches, and not what that is linked to.
      if (next.length !== selection.length || apart !== event.altKey || next.some((id, i) => id !== selection[i])) select(next, 'replace', event.altKey);
    },
    end: clearDragUi,
    cancel: clearDragUi,
    click: (event) => {
      if (adding) return;
      select([]);
      seek(frameAt(event.clientX));
    },
  });
}

/** The ruler moves the playhead from the first press, and sticks to cuts while Shift is held. */
export function scrub(e: Down): void {
  if (e.button !== 0) return;
  const go = (x: number, stick: boolean) => {
    const frame = frameAt(x);
    if (!stick) return seek(frame);
    const { delta } = snap([frame], 0, snapPoints(getProject(), getSequence(), new Set(), null), (REACH * 1.5) / ppf());
    seek(frame + delta);
  };
  go(e.clientX, e.shiftKey);
  dragPointer(e, { threshold: 0, tick: (m) => edgeScroll(m.x), move: ({ x, event }) => go(x, event.shiftKey) });
}

export function dragMarker(e: Down, id: string): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  const seq = getSequence();
  const marker = seq.markers.find((m) => m.id === id)!;
  setFocus({ type: 'marker', id });
  const moved = travel(e);
  const points = snapPoints(getProject(), { ...seq, markers: [] }, new Set(), currentFrame());
  gesture(e, ({ x, event }) => {
    const { delta, at } = snapped([marker.at], moved(x), points, event.shiftKey);
    const to = secondsOf(Math.max(0, marker.at + delta));
    if (marker.feedback) updateGesture('set_note', { noteIds: [id], at: to });
    else updateGesture('set_marker', { markerId: id, at: to });
    ui({ guide: at });
  }, () => seek(marker.at));
}

export function dragRange(e: Down, edge: 'in' | 'out'): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  const seq = getSequence();
  const start = (edge === 'in' ? seq.inPoint : seq.outPoint)!;
  const other = edge === 'in' ? (seq.outPoint ?? Infinity) : (seq.inPoint ?? 0);
  const moved = travel(e);
  const points = snapPoints(getProject(), { ...seq, inPoint: null, outPoint: null }, new Set(), currentFrame());
  gesture(e, ({ x, event }) => {
    const { delta, at } = snapped([start], moved(x), points, event.shiftKey);
    const frame = edge === 'in' ? Math.min(other - 1, Math.max(0, start + delta)) : Math.max(other + 1, start + delta);
    updateGesture('set_range', { [edge]: secondsOf(frame) });
    ui({ guide: at });
  });
}

export function resizeTrack(e: Down, track: Track): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  dragPointer(e, {
    threshold: 1,
    start: beginGesture,
    move: ({ dy }) => updateGesture('set_track', { trackId: track.id, height: Math.min(240, Math.max(26, track.height + dy)) }),
    end: finishGesture,
    cancel: cancelGesture,
  });
}

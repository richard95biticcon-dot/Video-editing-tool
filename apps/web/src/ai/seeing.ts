/**
 * Follows things through a film, hides faces and holds shaky shots still. It looks at the frames in this browser, free and
 * without a key, and writes down what it found as ordinary edits. Buttons and the copilot both use this.
 */
import {
  ROOMY, allClips, appearances, clipEnd, clipSize, clipSource, clockTime, croppedBox, exactFps, findClip, hiddenBetween, layerBox, makeLayer, maskOnBox, mergeRanges, pictureOnCanvas, positionOfSourceTime, sourceTimeAt, spotFromCanvas, spotOnCanvas,
  takingTurns, unmeasured, type Appearance, type Asset, type Box, type Clip, type CommandInput, type Range, type Sighting, type Spot, type Track,
} from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import { followFaces, followThing, measureShake } from '../local';
import { getProject, getSequence, run, type RunOptions } from '../state/project';
import { runTask, type Work } from '../state/tasks';
import { ensureFaces } from './actions';

/** A box around something in the picture of a clip, at one frame of the timeline. In pixels of the sequence. */
export interface Marked {
  clipId: string;
  frame: number;
  box: Box;
}

/** Light and colour for one place, or for everywhere but there. */
export type Correction = Omit<CommandInput<'correct_spot'>, 'clipId' | 'runs' | 'grow' | 'effectId' | 'shape'>;

/** What the path of the thing is for. With `goOn` or an effect id the frames that were found now are added to what is there. */
export type Use =
  | { for: 'hide'; style?: 'blur' | 'pixels' | 'solid'; shape?: 'oval' | 'box'; effectId?: string }
  | ({ for: 'correct'; shape?: 'oval' | 'box'; effectId?: string } & Correction)
  | { for: 'mask'; shape?: 'ellipse' | 'rect' | 'path'; grow?: number; goOn?: boolean }
  | { for: 'pin'; clipIds: string[]; size: boolean; turn: boolean; goOn?: boolean }
  | { for: 'title'; text: string };

export interface Followed {
  /** The clips that were changed. */
  clipIds: string[];
  effectId?: string;
  /** Seconds of the timeline between which it was seen. */
  from: number;
  to: number;
  /** From when on it was out of sight, going away from the mark. Without `back` it was not found again. */
  lost: { at: number; why: 'left' | 'covered' | 'cut'; before: boolean; back?: number }[];
  /** Seconds of the timeline from which on it may be something else. */
  unsure: number[];
}

export type Extra = { run?: RunOptions; signal?: AbortSignal };
export interface Ways {
  back: boolean;
  on: boolean;
}

/** A clip whose picture can be looked at, with its file. */
export function footage(clipId: string): { clip: Clip; track: Track; asset: Asset } {
  const found = findClip(getSequence(), clipId);
  if (!found) throw new ApiFailure('not_found', 'That clip is no longer on the timeline.', undefined, 404);
  const asset = getProject().assets[found.clip.assetId ?? ''];
  if (found.clip.kind === 'sequence') throw new ApiFailure('kind', 'A nested sequence cannot be looked at as a whole.', 'Open it, and do this with the clip inside.', 422);
  if (!asset || (found.clip.kind !== 'video' && found.clip.kind !== 'image')) throw new ApiFailure('kind', 'Only videos and pictures from the library can be looked at.', undefined, 422);
  return { ...found, asset };
}

/** The topmost footage under a frame, below the clip that wants to go along with something in it. */
export function footageUnder(frame: number, clipId?: string): Clip | null {
  const layers = allClips(getSequence()).filter(({ clip, track }) => !track.hidden && clip.start <= frame && clipEnd(clip) > frame && track.kind === 'video');
  const top = layers.findIndex(({ clip }) => clip.id === clipId);
  return (top < 0 ? layers : layers.slice(0, top)).findLast(({ clip }) => clip.kind === 'video')?.clip ?? null;
}

/** What an effect works on in a frame, without the room around it. */
function placeIn(clipId: string, effectId: string, frame: number): Box | undefined {
  const { clip, track, asset } = footage(clipId);
  const seq = getSequence();
  const layer = makeLayer(clip, track, frame, seq.fps);
  const spot = layer.clip.effects.find((e) => e.id === effectId)?.params as unknown as Spot | undefined;
  return spot && spotOnCanvas(pictureOnCanvas(layer, asset, seq), { ...spot, width: spot.width / ROOMY, height: spot.height / ROOMY });
}

/** Where something that is followed already was seen last, up to a frame, as a box to mark it with again. */
export function lastSeen(clipId: string, effectId: string, frame: number): Box | undefined {
  const { clip } = footage(clipId);
  const sizes = clip.keyframes[`effects.${effectId}.width`]?.filter((k) => k.v > 0) ?? [];
  const seen = sizes.findLast((k) => clip.start + k.t <= frame) ?? sizes[0];
  const box = placeIn(clipId, effectId, seen ? clip.start + seen.t : frame);
  return box && { ...box, rotation: 0 };
}

/** What lies inside the mask of a clip in a frame, to follow it from there. */
export function insideMask(clipId: string, frame: number): Marked {
  const { clip, track, asset } = footage(clipId);
  const seq = getSequence();
  const layer = makeLayer(clip, track, frame, seq.fps);
  return { clipId, frame, box: maskOnBox(croppedBox(layerBox(layer, clipSize(layer.clip, asset, seq), seq), layer.clip.crop), layer.clip.mask) };
}

export const BOTH: Ways = { back: true, on: true };

/** What a clip shows of its file while others are on screen, and at the moment something was marked. A sticker of four seconds needs no look at an hour of film. */
export function shownDuring(clip: Clip, others: readonly Clip[], frame: number): Range {
  const { fps } = getSequence();
  const from = Math.max(clip.start, Math.min(frame, ...others.map((c) => c.start)));
  const to = Math.min(clipEnd(clip), Math.max(frame + 1, ...others.map(clipEnd)));
  const [a, b] = [from, to].map((f) => sourceTimeAt(clip, f - clip.start - 0.5, fps)) as [number, number];
  return { start: Math.min(a, b), end: Math.max(a, b) };
}

/** Watches what a clip shows of its file. Before and after are meant as seen on the timeline, which is the other way round when it runs backwards. */
export const watch = <T>(title: string, { clip, asset, part = clipSource(clip, getSequence().fps) }: { clip: Clip; asset: Asset; part?: Range | undefined }, { back, on }: Ways, signal: AbortSignal | undefined, look: (part: Range, ways: Ways, work: Work) => Promise<T>): Promise<T> =>
  runTask({ title: `${title} ${asset.name}`, kind: 'analyze', assetId: asset.id, ...(signal ? { signal } : {}) }, (work) => look(part, clip.reversed ? { back: on, on: back } : { back, on }, work)).done;

/** Where something was lost and where it may be something else, in seconds of the timeline, for whoever comes from the moment at which it was marked. */
export function whereabouts(clip: Clip, marked: number, { lost, unsure }: { lost: readonly { t: number; why: 'left' | 'covered' | 'cut'; back?: number }[]; unsure: readonly Range[] }): Pick<Followed, 'lost' | 'unsure'> {
  const { fps } = getSequence();
  const seconds = (t: number) => positionOfSourceTime(clip, t, fps) / exactFps(fps);
  return {
    lost: lost.map(({ t, why, back }) => ({ at: seconds(t), why, before: seconds(t) < seconds(marked), ...(back === undefined ? {} : { back: seconds(back) }) })).sort((a, b) => a.at - b.at),
    unsure: unsure.map(({ start, end }) => seconds(start < marked ? end : start)).sort((a, b) => a - b),
  };
}

/** Follows what was marked through the whole clip, and uses its path. */
export async function follow({ clipId, frame, box }: Marked, use: Use, ways = BOTH, { run: how, signal }: Extra = {}): Promise<Followed | null> {
  const { clip, track, asset } = footage(clipId);
  const seq = getSequence();
  const layer = makeLayer(clip, track, frame, seq.fps);
  const mark: Sighting = { t: layer.sourceTime, ...spotFromCanvas(pictureOnCanvas(layer, asset, seq), box) };
  const seen = clip.kind === 'image'
    ? { runs: [[mark]], lost: [], unsure: [] }
    : await watch('Following something in', { clip, asset, part: use.for === 'pin' ? shownDuring(clip, use.clipIds.flatMap((id) => findClip(seq, id)?.clip ?? []), frame) : undefined }, ways, signal, (part, way, work) => followThing(asset, mark, part, way, work));
  const { runs } = seen;
  // The clip may have been moved while the film was watched.
  const now = footage(clipId).clip;
  const fps = exactFps(seq.fps);
  const seconds = (t: number) => positionOfSourceTime(now, t, seq.fps) / fps;
  const group: RunOptions = how ?? { group: `follow ${clipId} ${Date.now()}`, groupTitle: use.for === 'title' ? 'Title that follows' : 'Follow something' };
  const finish = (clipIds: string[], done: { from: number; to: number; effectId?: string }): Followed => {
    const followed = { clipIds, ...done, ...whereabouts(now, mark.t, seen) };
    remind(use.for, followed, group);
    return followed;
  };
  // The mark was looked up in the middle of its frame.
  const at = clip.kind === 'image' ? frame / fps : seconds(mark.t) - 0.5 / fps;
  switch (use.for) {
    case 'hide': {
      const { for: _what, ...look } = use;
      const done = run('hide_spot', { clipId, runs, ...look }, group)?.output;
      return done ? finish([clipId], { effectId: done.effectId, from: done.from, to: done.to }) : null;
    }
    case 'correct': {
      const { for: _what, ...look } = use;
      const done = run('correct_spot', { clipId, runs, ...look }, group)?.output;
      return done ? finish([clipId], { effectId: done.effectId, from: done.from, to: done.to }) : null;
    }
    case 'mask': {
      const { for: _what, ...look } = use;
      const done = run('follow_with_mask', { clipId, runs, ...look }, group)?.output;
      return done ? finish([clipId], { from: done.from, to: done.to }) : null;
    }
    case 'pin': {
      const { clipIds, size, turn, goOn = false } = use;
      const done = run('pin_clips', { clipId, runs, clipIds, at, size, turn, goOn }, group)?.output;
      return done ? finish(clipIds, { from: done.from, to: done.to }) : null;
    }
    case 'title': {
      const all = runs.flat();
      const ends = clip.kind === 'image' ? [now.start / fps, clipEnd(now) / fps] : [seconds(all[0]!.t), seconds(all[all.length - 1]!.t) + 1 / fps];
      const [from, to] = [Math.min(...ends), Math.max(...ends)];
      // Above the thing, or below it where there is no room.
      const above = box.cy - box.height / 2 - seq.height * 0.05;
      const y = above > seq.height * 0.06 ? above : box.cy + box.height / 2 + seq.height * 0.05;
      const title = run('add_text', { text: use.text, preset: 'native', style: { size: 40 }, at: from, duration: Math.max(0.5, to - from), x: box.cx / seq.width - 0.5, y: y / seq.height - 0.5, in: null, out: null, loop: null }, group)?.output as { clipId: string } | undefined;
      const done = title && run('pin_clips', { clipId, runs, clipIds: [title.clipId], at }, group)?.output;
      return done ? finish([title.clipId], { from: done.from, to: done.to }) : null;
    }
  }
}

const REMINDER = 'Look here: ';
const FITS = { hide: 'does the blur still fit?', correct: 'does the correction still fit?', mask: 'does the mask still fit?', pin: 'does it still go along?', title: 'does the title still go along?', surface: 'does it still lie where it should?' };

/** Leaves a note on the timeline wherever somebody should look: where it may be something else by now, and where a blur ends although the thing may still be there. */
export function remind(what: keyof typeof FITS, { from, to, lost, unsure }: Followed, how: RunOptions): void {
  const old = getSequence().markers.filter((m) => {
    const at = m.at / exactFps(getSequence().fps);
    return m.kind === 'todo' && m.name.startsWith(REMINDER) && at > from - 0.1 && at < to + 0.1;
  });
  if (old.length) run('remove_markers', { markerIds: old.map((m) => m.id) }, how);
  const notes = unsure.map((at) => ({ at, name: FITS[what] }));
  if (what === 'hide') notes.push(...lost.filter((l) => l.why === 'covered' && l.back === undefined).map(({ at, before }) => ({ at, name: before ? 'the blur begins only now, because it was lost before.' : 'the blur ends, because it was lost.' })));
  for (const { at, name } of notes) run('add_marker', { at: Math.max(0, at), name: REMINDER + name, kind: 'todo' }, how);
}

/** Goes on with something that is hidden or corrected already where the clip was made longer afterwards, from the outermost frames in which its place is known. */
export async function followRest(clipId: string, effectId: string, { run: how = { group: `rest ${effectId} ${Date.now()}`, groupTitle: 'Follow the rest' }, signal }: Extra = {}): Promise<Followed | null> {
  let done: Followed | null = null;
  for (const side of ['after', 'before'] as const) {
    const { clip } = footage(clipId);
    const hidden = hiddenBetween(clip, effectId);
    if (!hidden[side]) continue;
    const frame = clip.start + (side === 'after' ? hidden.to - 1 : hidden.from);
    const what = clip.effects.find((e) => e.id === effectId)!.type === 'spot' ? 'hide' : 'correct';
    const next = await follow({ clipId, frame, box: placeIn(clipId, effectId, frame)! }, { for: what, effectId }, { back: side === 'before', on: side === 'after' }, { run: how, ...(signal ? { signal } : {}) });
    if (!next) return null;
    done = done ? { ...next, from: Math.min(done.from, next.from), to: Math.max(done.to, next.to), lost: [...next.lost, ...done.lost], unsure: [...next.unsure, ...done.unsure] } : next;
  }
  return done;
}

/** What happened where something was lost, or where it may be something else, in words. */
export function lostWords({ lost, unsure }: Followed, time = clockTime): string {
  const words = { left: 'it is out of the picture', covered: 'it is covered or looks too different', cut: 'another shot is shown' };
  return [
    ...lost.map(({ at, why, before, back }) => (back === undefined ? `${before ? 'Before' : 'From'} ${time(at)}: ${words[why]}.` : `From ${time(Math.min(at, back))} to ${time(Math.max(at, back))}: ${words[why]}.`)),
    ...unsure.map((at) => `At ${time(at)} it no longer looks like what was marked. See whether it still fits there.`),
  ].join(' ');
}

// ---------------------------------------------------------------------------------------------------------------------
// Faces

/** Everybody whose face was found in a clip, the largest first. Looks for them when nobody has yet. */
export async function peopleIn(clipId: string, signal?: AbortSignal): Promise<Appearance[]> {
  const { clip, asset } = footage(clipId);
  const part = clipSource(clip, getSequence().fps);
  await ensureFaces([asset.id], signal, () => [part]);
  const { faces, scenes } = footage(clipId).asset;
  if (!faces) return [];
  return clip.kind === 'image' ? appearances({ ...faces, interval: 1 }, [{ start: 0, end: 0 }]) : appearances(faces, [part], scenes);
}

/** A found face reaches from the brows to the chin. This covers hair and ears as well. */
const whole = (s: Sighting): Sighting => ({ ...s, y: s.y - s.height * 0.08, width: s.width * 1.5, height: s.height * 1.75 });

export interface Hidden {
  people: number;
  /** One effect hides several people when they come one after the other. */
  effectIds: string[];
}

/** Hides the faces of these people, or of everybody, for as long as they are in the picture. Null when an edit was refused. */
export async function hideFaces(clipId: string, { people: chosen, style = 'blur', strength = 0.6 }: { people?: Appearance[]; style?: 'blur' | 'pixels' | 'solid'; strength?: number } = {}, { run: how, signal }: Extra = {}): Promise<Hidden | null> {
  const people = chosen ?? (await peopleIn(clipId, signal));
  const { clip, asset } = footage(clipId);
  if (!people.length) return { people: 0, effectIds: [] };
  const paths = clip.kind === 'image'
    ? people.map(({ seen: [first] }) => [{ t: 0, x: first!.box.x, y: first!.box.y, width: first!.box.w, height: first!.box.h, turn: 0 }])
    : await runTask({ title: `Following faces in ${asset.name}`, kind: 'analyze', assetId: asset.id, ...(signal ? { signal } : {}) }, (work) => followFaces(asset, people, work)).done;
  const group: RunOptions = how ?? { group: `faces ${clipId} ${Date.now()}`, groupTitle: 'Hide faces' };
  const effectIds: string[] = [];
  for (const members of takingTurns(people, 2 * (asset.faces?.interval ?? 0.2) + 0.1)) {
    const runs = members.map((i) => paths[i]!.map(whole)).filter((path) => path.length);
    if (!runs.length) continue;
    const done = run('hide_spot', { clipId, runs, grow: 1, style, strength, shape: 'oval' }, group);
    if (!done) return null;
    effectIds.push(done.output.effectId);
  }
  return { people: people.length, effectIds };
}

// ---------------------------------------------------------------------------------------------------------------------
// Shake

/** Measured a little beyond what a clip shows, so that its ends are as smooth as the rest and may still be moved. */
const ROOM = 1;

/** Steadies clips. Files are measured first where that has not been done. */
export async function steady(clipIds: string[], strength: number, { run: how, signal }: Extra = {}): Promise<{ clipId: string; strength: number; zoom: number }[] | null> {
  const { fps } = getSequence();
  const clips = clipIds.map((id) => footage(id));
  const missing = clips.filter(({ clip }) => clip.kind === 'video' && (clip.steady?.assetId !== clip.assetId || unmeasured(clip.steady!.shake, clipSource(clip, fps))));
  const group: RunOptions = how ?? { group: `steady ${Date.now()}`, groupTitle: 'Steady the shot' };
  const done: { clipId: string; strength: number; zoom: number }[] = [];
  const note = (ids: string[], more: object) => {
    const result = run('set_steady', { clipIds: ids, strength, enabled: true, ...more }, group);
    done.push(...(result?.output.steadied ?? []));
    return result !== null;
  };
  for (const asset of new Set(missing.map((m) => m.asset))) {
    const ids = missing.filter((m) => m.asset === asset).map((m) => m.clip.id);
    const parts = mergeRanges(missing.filter((m) => m.asset === asset).map(({ clip }) => {
      const { start, end } = clipSource(clip, fps);
      return { start: Math.max(0, start - ROOM), end: Math.min(asset.duration, end + ROOM) };
    }));
    for (const part of parts) {
      const shake = await runTask({ title: `Measuring the shake in ${asset.name}`, kind: 'analyze', assetId: asset.id, ...(signal ? { signal } : {}) }, (work) => measureShake(asset, part, work)).done;
      const here = ids.filter((id) => {
        const found = findClip(getSequence(), id);
        return found && clipSource(found.clip, fps).start >= part.start - 1e-3 && clipSource(found.clip, fps).start < part.end;
      });
      if (here.length && !note(here, { shake })) return null;
    }
  }
  const known = clipIds.filter((id) => !missing.some((m) => m.clip.id === id));
  return known.length && !note(known, {}) ? null : done;
}

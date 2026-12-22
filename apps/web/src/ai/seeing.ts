/**
 * Follows things through a film, hides faces and holds shaky shots still. It looks at the frames in this browser, free and
 * without a key, and writes down what it found as ordinary edits. Buttons and the copilot both use this.
 */
import {
  ROOMY, allClips, appearances, clipEnd, clipSource, clockTime, exactFps, findClip, makeLayer, mergeRanges, pictureOnCanvas, positionOfSourceTime, spotFromCanvas, spotOnCanvas,
  takingTurns, unmeasured, type Appearance, type Asset, type Box, type Clip, type Sighting, type Spot, type Track,
} from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import { followFaces, followThing, measureShake } from '../local';
import { getProject, getSequence, run, type RunOptions } from '../state/project';
import { runTask } from '../state/tasks';
import { ensureFaces } from './actions';

/** A box around something in the picture of a clip, at one frame of the timeline. In pixels of the sequence. */
export interface Marked {
  clipId: string;
  frame: number;
  box: Box;
}

/** What the path of the thing is for. With `goOn` or an effect id the frames that were found now are added to what is there. */
export type Use =
  | { for: 'hide'; style?: 'blur' | 'pixels' | 'solid'; shape?: 'oval' | 'box'; effectId?: string }
  | { for: 'mask'; shape?: 'ellipse' | 'rect'; goOn?: boolean }
  | { for: 'pin'; clipIds: string[]; size: boolean; turn: boolean; goOn?: boolean }
  | { for: 'title'; text: string };

export interface Followed {
  /** The clips that were changed. */
  clipIds: string[];
  effectId?: string;
  /** Seconds of the timeline between which it was seen. */
  from: number;
  to: number;
  /** Where it could not be followed any further, before and after the mark. */
  lost: { at: number; why: 'left' | 'covered' | 'cut'; before: boolean }[];
}

type Extra = { run?: RunOptions; signal?: AbortSignal };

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

/** Where something that is hidden already was seen last, up to a frame, as a box to mark it with again. */
export function lastSeen(clipId: string, effectId: string, frame: number): Box | undefined {
  const { clip, track, asset } = footage(clipId);
  const seq = getSequence();
  const sizes = clip.keyframes[`effects.${effectId}.width`]?.filter((k) => k.v > 0) ?? [];
  const seen = sizes.findLast((k) => clip.start + k.t <= frame) ?? sizes[0];
  const layer = makeLayer(clip, track, seen ? clip.start + seen.t : frame, seq.fps);
  const spot = layer.clip.effects.find((e) => e.id === effectId)?.params as unknown as Spot | undefined;
  return spot && { ...spotOnCanvas(pictureOnCanvas(layer, asset, seq), { ...spot, width: spot.width / ROOMY, height: spot.height / ROOMY }), rotation: 0 };
}

const both = { back: true, on: true };

/** Follows what was marked through the whole clip, and uses its path. `ways` are meant as seen on the timeline. */
export async function follow({ clipId, frame, box }: Marked, use: Use, ways = both, { run: how, signal }: Extra = {}): Promise<Followed | null> {
  const { clip, track, asset } = footage(clipId);
  const seq = getSequence();
  const layer = makeLayer(clip, track, frame, seq.fps);
  const mark: Sighting = { t: layer.sourceTime, ...spotFromCanvas(pictureOnCanvas(layer, asset, seq), box) };
  const { run: seen, before, after } = clip.kind === 'image'
    ? { run: [mark] }
    : await runTask({ title: `Following something in ${asset.name}`, kind: 'analyze', assetId: asset.id, ...(signal ? { signal } : {}) }, (work) =>
        followThing(asset, mark, clipSource(clip, seq.fps), clip.reversed ? { back: ways.on, on: ways.back } : ways, work)).done;
  // The clip may have been moved while the film was watched.
  const now = footage(clipId).clip;
  const fps = exactFps(seq.fps);
  const seconds = (t: number) => positionOfSourceTime(now, t, seq.fps) / fps;
  const lost = [before, after].flatMap((end) => (end ? [{ at: seconds(end.t), why: end.why, before: seconds(end.t) < seconds(mark.t) }] : [])).sort((a, b) => a.at - b.at);
  const runs = [seen];
  // The mark was looked up in the middle of its frame.
  const at = clip.kind === 'image' ? frame / fps : seconds(mark.t) - 0.5 / fps;
  switch (use.for) {
    case 'hide': {
      const { for: _what, ...look } = use;
      const done = run('hide_spot', { clipId, runs, ...look }, how)?.output;
      return done ? { clipIds: [clipId], effectId: done.effectId, from: done.from, to: done.to, lost } : null;
    }
    case 'mask': {
      const { for: _what, ...look } = use;
      const done = run('follow_with_mask', { clipId, runs, ...look }, how)?.output;
      return done ? { clipIds: [clipId], from: done.from, to: done.to, lost } : null;
    }
    case 'pin': {
      const { clipIds, size, turn, goOn = false } = use;
      const done = run('pin_clips', { clipId, runs, clipIds, at, size, turn, goOn }, how)?.output;
      return done ? { clipIds, from: done.from, to: done.to, lost } : null;
    }
    case 'title': {
      const group: RunOptions = how ?? { group: `title ${clipId} ${Date.now()}`, groupTitle: 'Title that follows' };
      const ends = clip.kind === 'image' ? [now.start / fps, clipEnd(now) / fps] : [seconds(seen[0]!.t), seconds(seen[seen.length - 1]!.t) + 1 / fps];
      const [from, to] = [Math.min(...ends), Math.max(...ends)];
      // Above the thing, or below it where there is no room.
      const above = box.cy - box.height / 2 - seq.height * 0.05;
      const y = above > seq.height * 0.06 ? above : box.cy + box.height / 2 + seq.height * 0.05;
      const title = run('add_text', { text: use.text, preset: 'native', style: { size: 40 }, at: from, duration: Math.max(0.5, to - from), x: box.cx / seq.width - 0.5, y: y / seq.height - 0.5, in: null, out: null, loop: null }, group)?.output as { clipId: string } | undefined;
      const done = title && run('pin_clips', { clipId, runs, clipIds: [title.clipId], at }, group)?.output;
      return done ? { clipIds: [title.clipId], from: done.from, to: done.to, lost } : null;
    }
  }
}

/** What happened where something was lost, in words. */
export function lostWords({ lost }: Followed, time = clockTime): string {
  const words = { left: 'it leaves the picture', covered: 'it is covered or looks too different', cut: 'another shot begins' };
  return lost.map(({ at, why, before }) => `${before ? 'Before' : 'From'} ${time(at)}: ${words[why]}.`).join(' ');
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

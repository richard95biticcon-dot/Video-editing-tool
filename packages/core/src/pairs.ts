/**
 * A shot and the sound that was taken off it stay one thing. Where an edit cuts the picture in two, its sound is cut there as well, and every part goes
 * with its own half. Picture and sound may change at different moments (J and L cuts), so either half can be heard a little longer than it is seen.
 */
import { mainTrack, sameClip, sameTiming, shiftOf } from './closed';
import { exactFps } from './time';
import { allClips, clipEnd, consumed, handles, linkBefore, sourceSpan, splitClip, trimHead, trimTail } from './timeline';
import type { Asset, Clip, Sequence, Track } from './types';
import { grouped } from './util';

export interface Piece {
  clip: Clip;
  /** Its first frame on the timeline as it was. */
  from: number;
  /** How far it went since then. */
  by: number;
}

const end = (piece: Piece): number => piece.from + piece.clip.duration;

/** What an edit made of a shot: itself, and what was cut off it. Copies of it and new shots of the same recording have other links. `now` is looked through once, for all shots. */
export function piecesOf(now: readonly Clip[], known: ReadonlySet<string>, fps: number, newId: () => string): (shot: Clip) => Piece[] {
  const byId = new Map(now.map((clip) => [clip.id, clip]));
  const cutOff = grouped(now.filter((clip) => !known.has(clip.id)), (clip) => linkBefore(clip, newId));
  return (shot) => {
    const pieces: Piece[] = [];
    const add = (clip: Clip | undefined) => {
      const by = clip && shiftOf(shot, clip, fps);
      if (by === undefined) return;
      const piece = { clip: clip!, from: clip!.start - by, by };
      if (end(piece) > shot.start && piece.from < clipEnd(shot) && !pieces.some((p) => p.from < end(piece) - 1 && end(p) > piece.from + 1)) pieces.push(piece);
    };
    const own = byId.get(shot.id);
    add(own);
    // Its beginning may be what went. A shot that shows something else now has no pieces.
    if (!own || pieces.length) for (const clip of cutOff.get(shot.linkId) ?? []) if (clip.kind === shot.kind) add(clip);
    return pieces.sort((a, b) => a.from - b.from);
  };
}

/** By how many frames the sound of a shot is heard later than it was recorded with its picture, for those where it is. Below 0 it is heard sooner. */
export function outOfStep(seq: Sequence): Map<string, number> {
  const shots = new Map<string, Clip[]>();
  for (const { clip } of allClips(seq)) if (clip.kind === 'video' && clip.linkId) shots.set(clip.linkId, [...(shots.get(clip.linkId) ?? []), clip]);
  return new Map(allClips(seq).flatMap(({ clip }) => {
    const linked = clip.kind === 'audio' ? (shots.get(clip.linkId ?? '') ?? []) : [];
    // Among shots that share the frame, a sound belongs to that of its own recording, or to the one it fits.
    const own = linked.filter((shot) => shot.assetId === clip.assetId);
    const by = (own.length ? own : linked).flatMap((shot) => shiftOf(shot, clip, seq.fps) ?? []).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    return by ? [[clip.id, by] as const] : [];
  }));
}

/** What is heard of the shots of a sequence on tracks of their own. */
const soundsBeside = (seq: Sequence): Clip[] => seq.tracks.flatMap((t) => (t.kind === 'audio' && t.role !== 'music' ? t.clips.filter((c) => c.linkId) : []));

/**
 * Where the sound of two shots changed earlier or later than their picture, and an edit parted them, each one is seen again for as long as it is heard:
 * nobody moves their lips in silence, and nobody is spoken over. Returns whether anything changed.
 */
export function straighten(seq: Sequence, before: Sequence, assets: Readonly<Record<string, Asset>>, newId: () => string): boolean {
  const [now, was] = [mainTrack(seq)?.clips ?? [], mainTrack(before)?.clips ?? []];
  const sounds = soundsBeside(before);
  if (!sounds.length || sameTiming(now, was)) return false;
  const { fps } = before;
  const known = new Set(was.map((c) => c.id));
  const soundsNow = new Map(soundsBeside(seq).map((s) => [s.id, s]));
  /** Where a sound began, without what the edit itself has cut off its beginning. */
  const beginsAt = (s: Clip): number => {
    const cut = (soundsNow.get(s.id)?.sourceIn ?? s.sourceIn) - s.sourceIn;
    return s.start + (cut > 0 ? Math.round((cut / (s.speed || 1)) * exactFps(fps)) : 0);
  };
  /** Where a shot begins and ends to be heard. Null when it is silent or heard itself. */
  const heard = (shot: Clip): { from: number; to: number } | null => {
    const own = shot.linkId ? sounds.filter((s) => s.linkId === shot.linkId) : [];
    return own.length ? { from: Math.min(...own.map(beginsAt)), to: Math.max(...own.map(clipEnd)) } : null;
  };
  const pieces = piecesOf(now, known, fps, newId);
  let changed = false;
  /** Moves one end of a shot. What there is no room for beside it, everything behind it makes room for. */
  const move = (clip: Clip, side: 'head' | 'tail', frames: number) => {
    const longer = Math.min(handles(clip, assets[clip.assetId ?? ''], fps)[side], frames);
    if (!longer || clip.duration + longer < 1) return;
    const at = now.indexOf(clip);
    const [previous, next] = [now[at - 1], now[at + 1]];
    const free = side === 'tail' ? (next ? next.start - clipEnd(clip) : 0) : clip.start - (previous ? clipEnd(previous) : 0);
    if (side === 'tail') trimTail(clip, longer, fps);
    else trimHead(clip, -longer, fps);
    const by = longer > 0 ? longer - Math.min(longer, Math.max(0, free)) : longer;
    for (const later of now.slice(side === 'tail' ? at + 1 : at)) later.start += by;
    changed = true;
  };
  was.slice(1).forEach((right, i) => {
    const left = was[i]!;
    const cut = right.start;
    if (clipEnd(left) !== cut) return;
    const [first, next] = [heard(left), heard(right)];
    // One sound may end where the other begins, or run on under a silent picture.
    const meet = !!first && !!next && Math.abs(first.to - next.from) <= 1;
    const [tail, head] = [first ? first.to - cut : 0, next ? cut - next.from : 0].map((frames) => (meet ? frames : Math.max(0, frames))) as [number, number];
    if (!tail && !head) return;
    const [ends, begins] = [pieces(left).at(-1), pieces(right)[0]];
    const place = (piece: Piece | undefined, shot: Clip) => now.findIndex((c) => c.id === (piece?.clip ?? shot).id);
    const at = place(ends, left);
    if (at >= 0 && place(begins, right) === at + 1) return;
    if (ends && end(ends) === cut) move(ends.clip, 'tail', tail);
    if (begins?.from === cut) move(begins.clip, 'head', head);
  });
  return changed;
}

/** Pairs every part of a sound with the part of the picture it belongs to. Returns the first frames of sounds that had to be cut for it. */
export function pairUp(seq: Sequence, before: Sequence, canEdit: (track: Track) => boolean, newId: () => string): Map<string, number> {
  const places = new Map<string, number>();
  const [then, now] = [allClips(before), allClips(seq)];
  const known = new Set(then.map(({ clip }) => clip.id));
  const made = now.filter(({ clip }) => !known.has(clip.id));
  if (!made.some(({ clip }) => clip.linkId)) return places;
  const { fps } = before;
  const byId = new Map(now.map((at) => [at.clip.id, at]));
  const cutOff = grouped(made.filter(({ clip }) => clip.kind === 'audio'), ({ clip }) => linkBefore(clip, newId));
  const sounds = grouped(then.filter(({ clip }) => clip.kind === 'audio' && !clip.reversed && !clip.ramp?.length), ({ clip }) => clip.linkId);
  const pictures = new Set(now.filter(({ clip }) => clip.kind !== 'audio').map(({ clip }) => clip.linkId));
  const piecesNow = piecesOf(mainTrack(seq)?.clips ?? [], known, fps, newId);
  for (const shot of mainTrack(before)?.clips ?? []) {
    const heard = shot.linkId ? sounds.get(shot.linkId) : undefined;
    const pieces = heard ? piecesNow(shot) : [];
    if (!heard || !pieces.length) continue;
    for (const { clip: own } of heard) {
      const last = own.sourceIn + sourceSpan(own, fps) + 1e-3;
      // Where a picture was cut there as well, the two belong together already. Another microphone that was cut there says nothing.
      const isPart = (c: Clip) => c.assetId === own.assetId && c.speed === own.speed && c.sourceIn > own.sourceIn - 1e-3 && c.sourceIn + sourceSpan(c, fps) < last && !pictures.has(c.linkId);
      const itself = byId.get(own.id);
      for (const { clip, track } of [...(itself ? [itself] : []), ...(cutOff.get(own.linkId) ?? []).filter(({ clip: c }) => isPart(c))]) {
        if (!canEdit(track)) continue;
        const untouched = clip.id === own.id && sameClip(own, clip);
        let part = clip;
        let start = own.start + Math.round((clip.sourceIn - own.sourceIn) / (consumed(own, 1, fps) || 1));
        const home = (piece: Piece) => {
          if (piece.clip.linkId) part.linkId = piece.clip.linkId;
          if (untouched && pieces.length > 1) places.set(part.id, part.start + piece.by);
        };
        home(pieces[0]!);
        for (const piece of pieces.slice(1)) {
          if (piece.from >= start + part.duration) break;
          if (piece.from > start) {
            if (!untouched) break;
            part = splitClip(track, part, piece.from, fps, newId)!;
            start = piece.from;
          }
          home(piece);
        }
      }
    }
  }
  return places;
}

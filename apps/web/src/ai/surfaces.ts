/**
 * Clips that lie on something flat in the footage, such as an app on the screen of a phone. Finds the edges of that thing and
 * where it goes, free and in this browser. The corners on the picture, the inspector and the copilot all use this.
 */
import {
  allClips, applyMap, clipEnd, exactFps, invertMap, isSurface, makeLayer, pictureOnCanvas, quadOf, type Clip, type FlatSighting, type FramePoint, type Track,
} from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import { followFlatThing, snapToEdges } from '../local';
import { getProject, getSequence, run, runTogether, type Edit, type RunOptions } from '../state/project';
import { runTask } from '../state/tasks';
import { BOTH, footage, remind, shownDuring, watch, whereabouts, type Extra, type Followed } from './seeing';

/** From the top left, clockwise, as fractions of the frame from its centre. */
export type Corners = readonly [topLeft: FramePoint, topRight: FramePoint, bottomRight: FramePoint, bottomLeft: FramePoint];

const fourOf = <T>(of: (i: number) => T) => [0, 1, 2, 3].map(of) as unknown as readonly [T, T, T, T];
const named = ([topLeft, topRight, bottomRight, bottomLeft]: Corners) => ({ topLeft, topRight, bottomRight, bottomLeft });

function lying(clipId: string): { clip: Clip; track: Track } {
  const found = allClips(getSequence()).find(({ clip }) => clip.id === clipId);
  if (!found) throw new ApiFailure('not_found', 'That clip is no longer on the timeline.', undefined, 404);
  return found;
}

/** Where the corners of a clip are at a frame. Null for one that does not lie on anything. */
export const cornersAt = ({ clip, track }: { clip: Clip; track: Track }, frame: number): Corners | null =>
  (makeLayer(clip, track, frame, getSequence().fps).clip.surface?.corners as unknown as Corners | undefined) ?? null;

/** The edits that put the corners somewhere else at a frame. None for corners that cannot be a surface. */
export function cornerEdits(clipId: string, corners: Corners, frame: number, onwards = false): Edit[] {
  const seq = getSequence();
  return isSurface(quadOf(corners, seq)) ? [{ name: 'move_corners', input: { clipId, at: frame / exactFps(seq.fps), corners: named(corners), onwards } }] : [];
}

interface Ground {
  clip: Clip;
  /** Seconds of its file. */
  t: number;
  /** From corners on the frame to places in the file, as fractions of its picture, and back. */
  into: (corners: Corners) => number[];
  outOf: (at: readonly number[]) => Corners;
  /** In a mirrored picture the corners go round the other way. Changes left and right there, to and fro. */
  swap: (at: readonly number[]) => number[];
  mirrored: boolean;
}

function viewOf({ clip, track }: { clip: Clip; track: Track }, frame: number): Ground {
  const seq = getSequence();
  const layer = makeLayer(clip, track, frame, seq.fps);
  const map = pictureOnCanvas(layer, getProject().assets[clip.assetId!]!, seq);
  const back = invertMap(map);
  const mirrored = map.x[0] * map.y[1] < map.x[1] * map.y[0];
  return {
    clip, t: layer.sourceTime, mirrored,
    into: (corners) => corners.flatMap(({ x, y }) => applyMap(back, (x + 0.5) * seq.width, (y + 0.5) * seq.height)),
    outOf: (at) => fourOf((i) => {
      const [x, y] = applyMap(map, at[i * 2]!, at[i * 2 + 1]!);
      return { x: x / seq.width - 0.5, y: y / seq.height - 0.5 };
    }),
    swap: (at) => (mirrored ? [1, 0, 3, 2] : [0, 1, 2, 3]).flatMap((i) => [at[i * 2]!, at[i * 2 + 1]!]),
  };
}

const MIDDLE: Corners = fourOf(() => ({ x: 0, y: 0 }));

/** The footage a clip lies on at a frame: what is seen right under it, or something above it whose green screen was taken out. */
export function groundOf(clipId: string, frame: number): Ground | null {
  const { assets } = getProject();
  const there = lying(clipId);
  const layers = allClips(getSequence()).filter(({ clip, track }) => track.kind === 'video' && !track.hidden && clip.start <= frame && clipEnd(clip) > frame);
  const at = layers.findIndex(({ clip }) => clip.id === clipId);
  if (at < 0) return null;
  const corners = cornersAt(there, frame) ?? MIDDLE;
  const shows = (layer: { clip: Clip; track: Track }): boolean => {
    if ((layer.clip.kind !== 'video' && layer.clip.kind !== 'image') || !assets[layer.clip.assetId ?? '']) return false;
    const seen = viewOf(layer, frame).into(corners);
    const [x, y] = [0, 1].map((axis) => (seen[axis]! + seen[axis + 2]! + seen[axis + 4]! + seen[axis + 6]!) / 4) as [number, number];
    return x >= 0 && x <= 1 && y >= 0 && y <= 1;
  };
  const found = layers.slice(0, at).findLast(shows) ?? layers.slice(at + 1).find((layer) => layer.clip.key.enabled && shows(layer));
  return found ? viewOf(found, frame) : null;
}

const nothingThere = () => new ApiFailure('kind', 'There is no video or picture under it at this moment.', 'Go to a moment where it lies over one. The thing it lies on has to be seen there.', 422);

/** Lays a clip on nothing in particular yet, in the middle of the picture. `aspect` is the shape of what it shows. */
export function layDown(clipId: string, aspect: number, how?: RunOptions): boolean {
  const seq = getSequence();
  const height = 0.5 * Math.min(seq.height, seq.width / aspect);
  const [x, y] = [(height * aspect) / seq.width / 2, height / seq.height / 2];
  return run('put_on_surface', { clipId, corners: named([{ x: -x, y: -y }, { x, y: -y }, { x, y }, { x: -x, y }]) }, how) !== null;
}

/** Puts a picture or a video on the track above some footage, for as long as that is on screen, and lays it down there. Gives back its clip. */
export function layAbove(filmId: string, assetId: string): string | null {
  const { clip, track } = lying(filmId);
  const seq = getSequence();
  const asset = getProject().assets[assetId]!;
  const at = seq.tracks.findIndex((t) => t.id === track.id);
  const above = seq.tracks[at + 1];
  const free = above?.kind === 'video' && above.role !== 'captions' && !above.locked && !above.hidden && above.clips.every((c) => clipEnd(c) <= clip.start || c.start >= clipEnd(clip));
  const fps = exactFps(seq.fps);
  let made: string | null = null;
  runTogether('Lay on a surface', (how) => {
    const trackId = free ? above.id : run('add_track', { kind: 'video', role: 'broll', index: at + 1 }, how)!.output.trackId;
    made = run('add_clip', { assetId, at: clip.start / fps, trackId, part: 'picture', ...(asset.kind === 'image' ? { duration: clip.duration / fps } : { to: Math.min(asset.duration, clip.duration / fps) }) }, how)!.output.clipId;
    layDown(made, asset.width && asset.height ? asset.width / asset.height : 1, how);
  });
  return made;
}

/** Ends following. It stays where it is at this frame. */
export function letGo(clipId: string, frame: number): void {
  const there = lying(clipId);
  const corners = cornersAt(there, frame);
  if (corners) run('put_on_surface', { clipId, corners: named(corners), aspect: there.clip.surface!.aspect });
}

/** Pulls the corners onto the edges next to them. Says which sides lie on an edge now, or null when that was refused: top, right, bottom, left. */
export async function snapCorners(clipId: string, frame: number, { run: how, signal }: Extra = {}): Promise<[boolean, boolean, boolean, boolean] | null> {
  const ground = groundOf(clipId, frame);
  const corners = cornersAt(lying(clipId), frame);
  if (!ground || !corners) throw nothingThere();
  const { asset } = footage(ground.clip.id);
  const mark = { t: ground.t, at: ground.swap(ground.into(corners)) };
  const { at, sides: [top, right, bottom, left] } = await runTask({ title: `Finding the edges in ${asset.name}`, kind: 'analyze', assetId: asset.id, ...(signal ? { signal } : {}) }, (work) => snapToEdges(asset, mark, work)).done;
  if (top || right || bottom || left) {
    if (!run('move_corners', { clipId, at: frame / exactFps(getSequence().fps), corners: named(ground.outOf(ground.swap(at))) }, how)) return null;
  }
  return ground.mirrored ? [top, left, bottom, right] : [top, right, bottom, left];
}

/** Follows what a clip lies on from this frame, so that it stays there. With `goOn` the frames that were found now are added to what is there. */
export async function followSurface(clipId: string, frame: number, { ways = BOTH, goOn = false }: { ways?: typeof BOTH; goOn?: boolean } = {}, { run: how, signal }: Extra = {}): Promise<Followed | null> {
  const ground = groundOf(clipId, frame);
  const corners = cornersAt(lying(clipId), frame);
  if (!ground || !corners) throw nothingThere();
  const { clip, asset } = footage(ground.clip.id);
  const mark: FlatSighting = { t: ground.t, at: ground.swap(ground.into(corners)) };
  const seen = clip.kind === 'image' ? { runs: [[mark]], lost: [], unsure: [] } : await watch('Following something flat in', { clip, asset, part: shownDuring(clip, [lying(clipId).clip], frame) }, ways, signal, (part, way, work) => followFlatThing(asset, mark, part, way, work));
  const runs = seen.runs.map((path) => path.map(({ t, at }) => ({ t, at: ground.swap(at) })));
  const group: RunOptions = how ?? { group: `surface ${clipId} ${Date.now()}`, groupTitle: 'Follow a surface' };
  const done = run('follow_surface', { clipId: clip.id, onto: clipId, runs, goOn }, group)?.output;
  if (!done) return null;
  const followed: Followed = { clipIds: [clipId], from: done.from, to: done.to, ...whereabouts(footage(clip.id).clip, mark.t, seen) };
  remind('surface', followed, group);
  return followed;
}

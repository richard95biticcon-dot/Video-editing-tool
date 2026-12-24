/** Shots that share the frame, under the pointer: what a drag shows of one, and how it changes the room each of them has. Only arithmetic. */
import {
  aimOf, partOf, pictureSize, pieceFor, roomForSmall, SPLIT_CORNERS, splitAreas, splitOf, type Aim, type Area, type Clip, type Project, type Sequence, type Size, type Split, type SplitLook,
} from '@cutroom/core';
import type { Place } from './trace';

/** As close as a picture may come in its part, and the least and the most that the first part may get. */
export const CLOSEST = 8;
const [LEAST, MOST] = [0.15, 0.85];
const within = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));

export interface Tile {
  clip: Clip;
  look: SplitLook;
  /** A small one in the corner of a large one. */
  small: boolean;
  aim: Aim;
  /** Its part of the frame, and the piece of its picture that is in there. */
  part: Area;
  piece: Area;
}

/** A shot that has a part of the frame. Null for one that fills it, also for the large one behind small ones, and where somebody has put them by hand. */
export function tileOf(project: Project, seq: Sequence, clip: Clip): Tile | null {
  const [split, size] = [splitOf(project, seq, clip.id), pictureSize(project, clip)];
  const small = split?.look?.layout === 'corner';
  if (!split?.look || !size || (small && split.parts[0]!.clip.id === clip.id)) return null;
  const [aim, part] = [aimOf(clip, size, seq), partOf(clip, size, seq)];
  return { clip, look: split.look, small, aim, part, piece: pieceFor(size, seq, part, aim) };
}

/** What is seen once the picture was dragged inside its part. `by` is in shares of the frame. It ends where the picture does. */
export function draggedTo({ clip: { transform }, aim, part, piece }: Tile, by: Place): Aim {
  const along = (from: number, size: number, share: number, flip: boolean): number => within(from + size / 2 - (flip ? -share : share) * size, size / 2, 1 - size / 2);
  return { ...aim, x: along(piece.x, piece.width, by.x / part.width, transform.flipX), y: along(piece.y, piece.height, by.y / part.height, transform.flipY) };
}

export const closer = ({ aim }: Tile, factor: number): Aim => ({ ...aim, zoom: within(aim.zoom * factor, 1, CLOSEST) });

/** The line between the first part and the others. */
export interface Seam {
  /** It goes from top to bottom, between shots that are beside each other. */
  upright: boolean;
  /** Where it is, as a share of the frame, and how long the first part is up to there. */
  at: number;
  first: number;
}

export function seamOf(project: Project, seq: Sequence, { look, parts }: Split): Seam | null {
  if (!look || look.layout === 'corner') return null;
  const area = (i: number): Area => partOf(parts[i]!.clip, pictureSize(project, parts[i]!.clip)!, seq);
  const upright = look.layout === 'columns' || (look.layout === 'grid' && parts.length === 3 && seq.width > seq.height);
  const [one, next] = [area(0), area(look.layout === 'grid' && parts.length > 3 ? 2 : 1)];
  return upright ? { upright, at: (one.x + one.width + next.x) / 2, first: one.width } : { upright, at: (one.y + one.height + next.y) / 2, first: one.height };
}

/** What the first one gets once the line was dragged by a share of the frame. */
export const shareAt = ({ share }: SplitLook, { first }: Seam, by: number): number => within(share * (1 + by / first), LEAST, MOST);

/** The middles of the places a small one has in each of the corners, from the middle of the frame. */
export function seatsOf(project: Project, seq: Sequence, clip: Clip): Place[] {
  const split = splitOf(project, seq, clip.id);
  if (split?.look?.layout !== 'corner') return [];
  const { look, parts } = split;
  const areas = parts.map((p) => partOf(p.clip, pictureSize(project, p.clip)!, seq));
  const [shapes, room, index] = [areas.map((a) => (a.width * seq.width) / (a.height * seq.height)), roomForSmall(project, seq), parts.findIndex((p) => p.clip.id === clip.id)];
  if (index < 1) return [];
  return SPLIT_CORNERS.map((corner) => {
    const { x, y, width, height } = splitAreas({ ...look, corner }, parts.length, seq as Size, { shapes, room })[index]!;
    return { x: x + width / 2 - 0.5, y: y + height / 2 - 0.5 };
  });
}

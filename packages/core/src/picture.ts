/**
 * Where a place in the filmed picture is shown, and back again. The renderer lays the picture out with the same rules, so a
 * blur, a mask or a title that follows something stays on it when the clip is cropped, mirrored, steadied, turned or animated.
 */
import type { Layer } from './evaluate';
import { clipSize, layerBox, type Box, type Size } from './layout';
import { correctionAt } from './steady';
import type { Clip } from './types';

/** x' = a·x + b·y + c, one row for x and one for y. */
export type Row = [a: number, b: number, c: number];
export interface PlaneMap {
  x: Row;
  y: Row;
}

/** A place in the picture as it was filmed: centre and size as fractions of its width and height, turned in degrees clockwise. */
export interface Spot {
  x: number;
  y: number;
  width: number;
  height: number;
  turn: number;
}

export const applyMap = ({ x: [a, b, c], y: [d, e, f] }: PlaneMap, x: number, y: number): [x: number, y: number] => [a * x + b * y + c, d * x + e * y + f];

/** First `inner`, then `outer`. */
export function chainMaps({ x: [a, b, c], y: [d, e, f] }: PlaneMap, outer: PlaneMap): PlaneMap {
  const row = ([p, q, r]: Row): Row => [p * a + q * d, p * b + q * e, p * c + q * f + r];
  return { x: row(outer.x), y: row(outer.y) };
}

export function invertMap({ x: [a, b, c], y: [d, e, f] }: PlaneMap): PlaneMap {
  const area = a * e - b * d || 1e-12;
  return { x: [e / area, -b / area, (b * f - e * c) / area], y: [-d / area, a / area, (d * c - a * f) / area] };
}

/** From the filmed picture to the clip's own box, both as fractions from the top left: steadied first, then mirrored. */
export function pictureInBox(clip: Clip, time: number): PlaneMap {
  const steady = correctionAt(clip, time);
  // An adjustment works on the picture under it, which is not mirrored with it.
  const mirrors = clip.kind !== 'adjustment';
  const [mx, my] = [mirrors && clip.transform.flipX ? -1 : 1, mirrors && clip.transform.flipY ? -1 : 1];
  if (!steady) return { x: [mx, 0, (1 - mx) / 2], y: [0, my, (1 - my) / 2] };
  const { aspect } = clip.steady!.shake;
  const { x, y, turn, zoom } = steady;
  const [c, s] = [zoom * Math.cos((turn * Math.PI) / 180), zoom * Math.sin((turn * Math.PI) / 180)];
  const [u, v] = [[c, -s / aspect, zoom * x], [s * aspect, c, zoom * y]] as const;
  return {
    x: [mx * u[0], mx * u[1], 0.5 + mx * (u[2] - (u[0] + u[1]) / 2)],
    y: [my * v[0], my * v[1], 0.5 + my * (v[2] - (v[0] + v[1]) / 2)],
  };
}

/** From the filmed picture to pixels of the canvas, for a clip as it is at one frame. `natural` is the size of its file. */
export function pictureOnCanvas(layer: Pick<Layer, 'clip' | 'motion' | 'sourceTime'>, natural: Size | null, canvas: Size): PlaneMap {
  const box = layerBox(layer, clipSize(layer.clip, natural, canvas), canvas);
  const [c, s] = [Math.cos((box.rotation * Math.PI) / 180), Math.sin((box.rotation * Math.PI) / 180)];
  const place: PlaneMap = {
    x: [c * box.width, -s * box.height, box.cx - (c * box.width - s * box.height) / 2],
    y: [s * box.width, c * box.height, box.cy - (s * box.width + c * box.height) / 2],
  };
  return chainMaps(pictureInBox(layer.clip, layer.sourceTime), place);
}

/** Pixels per width and height of the picture, how far it is turned, and whether left and right changed places. */
function bearing({ x: [a, b], y: [d, e] }: PlaneMap): { width: number; height: number; turn: number; mirrored: boolean } {
  const mirrored = a * e - b * d < 0;
  // Of the two ways to read a mirrored picture, the one that is turned less.
  const angle = (Math.atan2(d, a) * 180) / Math.PI;
  const turn = mirrored && Math.abs(angle) > 90 ? angle - 180 * Math.sign(angle) : angle;
  return { width: Math.hypot(a, d), height: Math.hypot(b, e), turn, mirrored };
}

export function spotOnCanvas(map: PlaneMap, spot: Spot): Box {
  const [cx, cy] = applyMap(map, spot.x, spot.y);
  const { width, height, turn, mirrored } = bearing(map);
  return { cx, cy, width: spot.width * width, height: spot.height * height, rotation: turn + (mirrored ? -spot.turn : spot.turn) };
}

export function spotFromCanvas(map: PlaneMap, box: Box): Spot {
  const [x, y] = applyMap(invertMap(map), box.cx, box.cy);
  const { width, height, turn, mirrored } = bearing(map);
  return { x, y, width: box.width / width, height: box.height / height, turn: (box.rotation - turn) * (mirrored ? -1 : 1) };
}

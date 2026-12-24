/** Where the handles of a thing stand, and what of a picture can be taken hold of. Only arithmetic. */
import { upright, type Area, type Box, type Clip } from '@cutroom/core';
import { into, turn, type Place } from './trace';

/** In CSS pixels: small things keep a middle to take hold of, and the first and last letters of words and small logos stay free. */
const LEAST = { width: 66, height: 46 };
const ASIDE = { width: 22, height: 8 };
const SMALL = 160;
/** So far beside a cut-out it is still meant. */
const BESIDE = 6;

/** The box that the handles stand on. */
export function roomAround(box: Box, words = false): Box {
  const [width, height] = [Math.abs(box.width), Math.abs(box.height)];
  const aside = words || width < SMALL;
  return { ...box, width: Math.max(LEAST.width, width + (aside ? ASIDE.width : 0)), height: Math.max(LEAST.height, height + (aside ? ASIDE.height : 0)) };
}

/** The upright box around all of these, turned ones among them. */
export function around(boxes: readonly Box[]): Box {
  const all = boxes.map(upright);
  const span = (at: 'cx' | 'cy', of: 'width' | 'height') => [Math.min(...all.map((b) => b[at] - b[of] / 2)), Math.max(...all.map((b) => b[at] + b[of] / 2))] as const;
  const [[left, right], [top, bottom]] = [span('cx', 'width'), span('cy', 'height')];
  return { cx: (left + right) / 2, cy: (top + bottom) / 2, width: right - left, height: bottom - top, rotation: 0 };
}

/** A corner or the middle of a side of a turned box: -1, 0 or 1 for left, middle and right, and for top, middle and bottom. */
export function edgeOf({ cx, cy, width, height, rotation }: Box, [x, y]: readonly [number, number]): Place {
  const d = turn((x * Math.abs(width)) / 2, (y * Math.abs(height)) / 2, rotation);
  return { x: cx + d.x, y: cy + d.y };
}

/** Less than this is no move: letters never reach quite as far on both sides of their middle. In CSS pixels. */
const HAIR = 1.5;
/** How far something goes that was pulled this far and sticks to a line of the frame, if it does. What stood on that line before stays exactly where it was across it. */
export const pulled = (by: number, { shift, line }: { shift: number; line: number | null }): number => (line !== null && Math.abs(by + shift) < HAIR ? 0 : by + shift);

/** Whether something can be seen here of a picture with empty edges. `box` is that of the whole picture. */
export function showsAt(box: Box, part: Area, { flipX, flipY }: Pick<Clip['transform'], 'flipX' | 'flipY'>, p: Place): boolean {
  const at = into(box, p);
  const [x, y] = [flipX ? 1 - at.x : at.x, flipY ? 1 - at.y : at.y];
  const [beside, above] = [BESIDE / (Math.abs(box.width) || 1), BESIDE / (Math.abs(box.height) || 1)];
  return x > part.x - beside && x < part.x + part.width + beside && y > part.y - above && y < part.y + part.height + above;
}

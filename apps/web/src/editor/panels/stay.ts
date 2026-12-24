/** How long something new stays over the picture when nobody has said it. */
import { exactFps, pictureEnd, type Sequence } from '@cutroom/core';

/** Less than this is no time to see anything. */
const LEAST = 1;
/** What goes this shortly before the end looks like a mistake. */
const NEARLY = 0.5;

/**
 * Seconds for something that begins `at` this second and would like to stay for so many: not past the end of the video, which would go on in black with
 * nothing but that, and not until just before it either. At the end, or on an empty timeline, it is the video that gets longer.
 */
export function staysFrom({ tracks, fps }: Pick<Sequence, 'tracks' | 'fps'>, at: number, seconds: number): number {
  const left = pictureEnd({ tracks }) / exactFps(fps) - at;
  return left >= LEAST && seconds > left - NEARLY ? left : seconds;
}

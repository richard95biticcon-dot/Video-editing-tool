/** How long something new stays over the picture when nobody has said it. */
import { exactFps, pictureEnd } from '@cutroom/core';
import { getSequence } from '../../state/project';

/** Less than this is no time to see anything. */
const LEAST = 1;
/** What goes this shortly before the end looks like a mistake. */
const NEARLY = 0.5;

/** Not past the end of the video, which would go on in black with nothing but that, and not until just before it either. `left` is what there still is of it. */
export const inWhatIsLeft = (seconds: number, left: number): number => (left >= LEAST && seconds > left - NEARLY ? left : seconds);

/** The same on the open timeline, for something that begins at this second. */
export function staysFrom(at: number, seconds: number): number {
  const seq = getSequence();
  return inWhatIsLeft(seconds, pictureEnd(seq) / exactFps(seq.fps) - at);
}

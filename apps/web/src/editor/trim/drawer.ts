/** Draws the pictures of a cut. It is kept for a while, because the next drag follows soon and decoders take their time to start. */
import { createMoments, type Moments } from '@cutroom/engine';
import { mediaUrl } from '../../lib/api';

let moments: Moments | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;

export function takeDrawer(): Moments {
  clearTimeout(idle);
  return (moments ??= createMoments({ mediaUrl }));
}

export function putDrawerBack(): void {
  idle = setTimeout(() => {
    moments?.dispose();
    moments = null;
  }, 30_000);
}

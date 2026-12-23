/** A way over a map or a photo. Its places are clicked on the picture first; its card shows one on its own. */
import { currentSeconds, seekSeconds } from '../../../state/transport';
import { askWay } from '../../preview/way';
import type { Act, Element, Spot } from './build';

const draw = (places: { x: number; y: number }[]) => (act: Act, { at, seconds, trackId }: Spot): string[] => [act('add_route', { places, at, duration: seconds, ...(trackId ? { trackId } : {}) }).clipId];

export const ROUTE: Element = {
  id: 'route', name: 'Route', about: 'A line from place to place over a map or a photo. It draws itself, and a plane, a car or a pin travels along it.',
  words: 'map travel journey trip tour flight path way road delivery itinerary destination plane car train boat pin', seconds: 5, rest: 0.42, zoom: 1.5,
  build: draw([{ x: -0.24, y: 0.14 }, { x: -0.02, y: -0.06 }, { x: 0.24, y: 0.04 }]),
  prepare: async (at) => {
    // Dropped somewhere else on the timeline, it is about the picture there.
    if (Math.abs(at - currentSeconds()) > 0.05) seekSeconds(at);
    const places = await askWay();
    return places && draw(places);
  },
};

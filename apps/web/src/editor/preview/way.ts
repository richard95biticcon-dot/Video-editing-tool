/** The places of a route that is being clicked together on the picture. */
import { create } from 'zustand';
import { onOtherPlace } from '../../state/perProject';
import { pause } from '../../state/transport';
import { setView, useView } from '../../state/view';
import type { Place } from './trace';

/** Fractions of the frame from its centre. */
export const useWay = create<{ places: Place[] }>(() => ({ places: [] }));

let answer: ((places: Place[] | null) => void) | null = null;

/** Done with these places, or with none when somebody thinks better of it. */
export function endWay(places: Place[] | null): void {
  const told = answer;
  answer = null;
  useWay.setState({ places: [] });
  if (useView.getState().overlay === 'route') setView({ overlay: 'transform' });
  told?.(places);
}

/** Waits until the places are clicked on the picture. */
export function askWay(): Promise<Place[] | null> {
  endWay(null);
  pause();
  setView({ overlay: 'route' });
  return new Promise((resolve) => { answer = resolve; });
}

// Another tool on the picture, or another project, puts an end to it.
useView.subscribe(({ overlay }) => void (overlay !== 'route' && answer && endWay(null)));
onOtherPlace(() => endWay(null));

/** Titles on their way to the timeline, in the brand's look. */
import type { DragPayload } from '../../../lib/drag';
import { brandStyle } from '../../../brandkit';
import { getProject, run, select } from '../../../state/project';
import { currentSeconds } from '../../../state/transport';
import { secondsFor } from './words';

export function addTitle(text: string, preset: string, { at, trackId }: { at: number; trackId?: string } = { at: currentSeconds() }): void {
  const made = run('add_text', { text, at, preset, duration: secondsFor(text), style: brandStyle(preset, getProject().brand), ...(trackId ? { trackId } : {}) });
  if (made) select([made.output.clipId]);
}

export const titleDrag = (text: string, preset: string): DragPayload => ({ type: 'build', kind: 'video', seconds: secondsFor(text), build: (place) => addTitle(text, preset, place) });

/** Changes how titles on the timeline look and keeps what they say. */
export const restyle = (clipIds: string[], preset: string): void => void run('set_text', { clipIds, preset, style: brandStyle(preset, getProject().brand) });
export const reword = (clipIds: string[], text: string): void => void run('set_text', { clipIds, text });

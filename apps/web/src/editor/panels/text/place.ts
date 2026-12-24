/** Titles on their way to the timeline, in the brand's look. */
import { brandStyle, requiredLines, type TitlePreset } from '@cutroom/core';
import { lessonsNow } from '../../../brandkit/lessons';
import type { DragPayload } from '../../../lib/drag';
import { getProject, getSequence, run, select } from '../../../state/project';
import { currentSeconds } from '../../../state/transport';
import { showGraphic } from '../../inspector/Graphic';
import { staysFrom } from '../stay';
import { firstWords, secondsFor } from './words';

/** `look` is a preset, or the id of a style of this project, which the title follows from then on. */
export function addTitle(text: string, look: string, place?: { at: number; trackId?: string }): void {
  const { textStyles, brand } = getProject();
  const { at, trackId } = place ?? { at: currentSeconds() };
  const made = run('add_text', { text, at, duration: staysFrom(getSequence(), at, secondsFor(text)), ...(textStyles?.[look] ? { follows: look } : { preset: look, style: brandStyle(look, brand), readable: true }), ...(trackId ? { trackId } : {}) });
  if (!made) return;
  select([made.output.clipId]);
  if (!place) showGraphic(made.output.clipId);
}

/** What a style says in the open timeline before anybody has written anything. */
export const startsAs = (preset: TitlePreset): string => firstWords(preset, requiredLines(lessonsNow()), getSequence().tracks.flatMap((track) => track.clips.flatMap((c) => c.text?.text ?? [])));

export const titleDrag = (text: string, look: string): DragPayload => ({ type: 'build', kind: 'video', seconds: secondsFor(text), build: (place) => addTitle(text, look, place) });

/** Changes how titles on the timeline look and keeps what they say. */
export const restyle = (clipIds: string[], preset: string): void => void run('set_text', { clipIds, preset, style: brandStyle(preset, getProject().brand), readable: true });
export const reword = (clipIds: string[], text: string): void => void run('set_text', { clipIds, text });

import { findClip } from '@cutroom/core';
import { getSequence, select } from '../state/project';
import { seek } from '../state/transport';
import { setView } from '../state/view';
import { scrollToFrame, showTrack } from './timeline/view';

/** Selects a clip, puts the playhead on its first frame, and scrolls the timeline to it. */
export function goToClip(id: string): void {
  const found = findClip(getSequence(), id);
  if (!found) return;
  select([id]);
  seek(found.clip.start);
  scrollToFrame(found.clip.start);
  showTrack(found.track.id);
}

/** On when a person asks for the list of clips, as opposed to it being open since the last visit. It takes the keyboard then. */
export const listAsked = { on: false };

/** Opens the list of clips with the keyboard in its field. From there it closes again. */
export function findOnTimeline(): void {
  const field = document.querySelector<HTMLInputElement>('[data-find-clip]');
  if (!field) {
    listAsked.on = true;
    setView({ clipList: true });
  } else if (document.activeElement === field) setView({ clipList: false });
  else {
    field.focus();
    field.select();
  }
}

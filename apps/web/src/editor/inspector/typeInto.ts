/** Numbers people reach for with a key: the inspector opens at the number, and what is typed replaces it. */
import { findClip, type Clip } from '@cutroom/core';
import { toast } from '../../state/app';
import { getProject, getSequence, select, useProjectStore } from '../../state/project';
import { setView } from '../../state/view';
import { targets } from '../actions';
import { hasSound } from '../pairs';
import { hasSpeed } from './clips';
import { openSection } from './section';

/** Pictures the page may take to draw a panel that was closed. */
const TRIES = 20;

/** `section`: null for what stands above all sections. */
function typeInto(section: string | null, label: string, fits: (clip: Clip) => boolean, missing: string): void {
  const ids = targets();
  if (!ids.some((id) => fits(findClip(getSequence(), id)!.clip))) return void toast(missing);
  if (!useProjectStore.getState().selection.length) select(ids);
  setView({ rightTab: 'inspector' });
  if (section) openSection(section, true);
  const reach = (left: number): void => {
    const field = document.querySelector<HTMLInputElement>(`${section ? `[data-fold="${section}"]` : '[data-inspector] header'} input[aria-label="${label}"]`);
    if (field) {
      field.focus({ preventScroll: true });
      field.select();
    } else if (left) requestAnimationFrame(() => reach(left - 1));
  };
  requestAnimationFrame(() => reach(TRIES));
}

export const typeSpeed = (): void => typeInto('speed', 'Speed', hasSpeed, 'Select a video, a sound or a nested sequence first.');
export const typeLength = (): void => typeInto(null, 'Length', () => true, 'Put the playhead on a clip first.');
export const typeVolume = (): void => typeInto('sound', 'Volume', (clip) => hasSound(getProject(), clip), 'Nothing is heard here. Select a clip with sound first.');

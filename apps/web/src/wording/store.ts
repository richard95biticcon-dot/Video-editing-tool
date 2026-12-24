/** The window that finds a wording in the whole project and writes it anew. */
import { findClip, unstarred } from '@cutroom/core';
import { create } from 'zustand';
import { perProject } from '../state/perProject';
import { getSequence, useProjectStore } from '../state/project';

/** What was looked for stays, so that somebody who went to one of the places finds the others again. */
export const useWording = create(() => ({ open: false, find: '', replace: '' }));
perProject(useWording);

/** Longer ones are not what somebody looks for elsewhere. */
const SHORT = 60;

/** The words of the one title that is selected. Whoever does not say what to look for means those. */
function chosenWords(): string {
  const { selection } = useProjectStore.getState();
  const text = selection.length === 1 ? findClip(getSequence(), selection[0]!)?.clip.text?.text : undefined;
  return text && text.length <= SHORT ? unstarred(text).replace(/\s+/g, ' ') : '';
}

export function openWording(find = '', replace = ''): void {
  if (!useProjectStore.getState().project) return;
  const wanted = find.trim() || chosenWords();
  useWording.setState((was) => ({ open: true, ...(replace || (wanted && wanted !== was.find) ? { find: wanted, replace } : {}) }));
}
export const closeWording = (): void => useWording.setState({ open: false });

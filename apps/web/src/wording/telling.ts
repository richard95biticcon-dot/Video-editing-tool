/** Somebody writes a fact anew where it is kept, such as a new price on the page of the product. The videos go on saying the old one. */
import { writtenPlaces } from '@cutroom/core';
import { useRef } from 'react';
import { list, plural } from '../lib/format';
import { toast } from '../state/app';
import { endLive, useProjectStore } from '../state/project';
import { groupsOf } from './places';
import { openWording } from './store';

/** Tells where the old words are still written, with a way to change them there. */
export function tellStillWritten(before: string, after: string): void {
  const [was, now] = [before.trim(), after.trim()];
  const { project, transcripts } = useProjectStore.getState();
  if (!project || was === now || was.length < 2 || !now) return;
  const left = writtenPlaces(project, was, transcripts, now).filter((place) => !place.fixed);
  if (!left.length) return;
  const names = groupsOf(project, left).map((group) => group.title);
  toast(`"${was}" is still written in ${plural(left.length, 'place')}.`, {
    detail: `${list(names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names)}.`, life: 14_000, action: { label: 'Change it there too…', run: () => openWording(was, now) },
  });
}

/** For a field that is typed into live and holds such a fact. */
export function useTelling(value: string): { onFocus: () => void; onBlur: () => void } {
  const before = useRef(value);
  return {
    onFocus: () => { before.current = value; },
    onBlur: () => {
      endLive();
      tellStillWritten(before.current, value);
    },
  };
}

/** The words of the timeline that is open: what is said on it, where the voice is, and cutting some of it out. */
import { clipEnd, cutOf, exactFps, timelineWords, type Project, type Range, type Sequence } from '@cutroom/core';
import { useDeferredValue, useMemo, useRef } from 'react';
import { cleanly } from '../../../ai/shots';
import { run, runTogether, useProject, useProjectStore } from '../../../state/project';
import { currentSeconds, seekSeconds, useTransport } from '../../../state/transport';
import { offerCamera } from '../../cameras/actions';
import { tellStillSaid } from './elsewhere';
import type { Span, SpokenWord } from './text';
import { refsOf } from './voices';
import type { Clock } from './Words';

export const timelineClock: Clock = { now: currentSeconds, playing: () => useTransport.getState().playing, subscribe: (listener) => useTransport.subscribe(listener) };

/** The same list for as long as nothing about it changed, so moving a title does not lay out thousands of words again. */
function useSteady(words: SpokenWord[]): SpokenWord[] {
  const kept = useRef(words);
  const same = kept.current.length === words.length && kept.current.every((w, i) => {
    const now = words[i]!;
    return w.clipId === now.clipId && w.index === now.index && w.start === now.start && w.end === now.end && w.text === now.text && w.speaker === now.speaker;
  });
  if (!same) kept.current = words;
  return kept.current;
}

/** Everything that is said on it, with the project these words belong to, which may be a moment old while somebody drags. */
export function useTimelineWords(): { project: Project; words: SpokenWord[] } {
  const project = useDeferredValue(useProject((p) => p));
  const transcripts = useProjectStore((s) => s.transcripts);
  const seq = project.sequences[project.activeSequenceId]!;
  return { project, words: useSteady(useMemo(() => timelineWords(project, seq, transcripts), [project.assets, project.fixes, project.people, project.voices, project.brand.spellings, seq, transcripts])) };
}

/** Where each clip lies, in seconds. */
export function placesOf(seq: Sequence): Map<string, Range> {
  const fps = exactFps(seq.fps);
  return new Map(seq.tracks.flatMap((t) => t.clips).map((c): [string, Range] => [c.id, { start: c.start / fps, end: clipEnd(c) / fps }]));
}

/** Cuts words out, with the breath that belongs to them, and shows the place. */
export function cutWords(words: readonly SpokenWord[], span: Span, places: ReadonlyMap<string, Range>): boolean {
  const range = cleanly([cutOf(words, span, places)])[0]!;
  const said = refsOf(words, span);
  if (!runTogether(span.from === span.to ? 'Cut out a word' : `Cut out ${span.to - span.from + 1} words`, (o) => run('delete_ranges', { ranges: [range] }, o))) return false;
  if (!useTransport.getState().playing) seekSeconds(range.start);
  if (!tellStillSaid(said)) offerCamera(range.start);
  return true;
}

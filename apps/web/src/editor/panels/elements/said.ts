/** Numbers somebody says on the timeline, as graphics that are ready to go to their moment. */
import { audibleClips, cardTexts, clipEnd, exactFps, spokenCards, spokenNumbers, timelineWords, wasHeard, type Project, type Sequence, type SpokenCard, type SpokenNumber, type TranscriptWord, type Transcripts } from '@cutroom/core';
import { useDeferredValue, useMemo } from 'react';
import { clock } from '../../../lib/format';
import { toast } from '../../../state/app';
import { getProject, useProject, useProjectStore } from '../../../state/project';
import { openLeft } from '../../../state/view';
import type { Element } from './build';
import { lengthOf } from './scene';
import { setElements } from './store';

export type Said = SpokenNumber & { card: SpokenCard };

const CHARTS: ReadonlySet<string> = new Set(['number', 'bars', 'line', 'ring']);

const numbersIn = (words: TranscriptWord[], length: number): Said[] => {
  const numbers = spokenNumbers(words);
  const cards = spokenCards(numbers, length);
  return numbers.map((number, i) => ({ ...number, card: cards[i]! }));
};

/** The chart that has been made of it already. By now it may say something else, or stand a little earlier or later. */
export const chartMade = (seq: Sequence, { number, start, until, card: { at } }: Said): string | undefined => {
  const fps = exactFps(seq.fps);
  const charts = seq.tracks.flatMap((t) => t.clips).filter((c) => c.card && CHARTS.has(c.card.template) && c.start / fps < until && clipEnd(c) / fps > start);
  return (charts.find((c) => cardTexts(c.card!).some((text) => text.includes(number))) ?? charts.find((c) => Math.abs(c.start / fps - at) < 0.1))?.id;
};

/** Whether somebody talks on the timeline and nobody has written it down yet. */
const isMissing = (project: Project, seq: Sequence, transcripts: Transcripts): boolean => audibleClips(project, seq).some(({ asset }) => !transcripts[asset.id] && !wasHeard(asset));

/** The numbers on the open timeline right now. */
export function saidNow(): { said: Said[]; missing: boolean } {
  const project = getProject();
  const seq = project.sequences[project.activeSequenceId]!;
  const { transcripts } = useProjectStore.getState();
  return { said: numbersIn(timelineWords(project, seq, transcripts), lengthOf(seq)), missing: isMissing(project, seq, transcripts) };
}

/** Goes to them in the panel, or says why there are none. */
export function showSaid(): void {
  const { said, missing } = saidNow();
  if (!said.length && missing) {
    openLeft('transcript');
    return void toast('Not everything that is said here has words yet.', { detail: 'Get them in this panel. The numbers in them are then offered as graphics, in the Elements panel.' });
  }
  if (!said.length) return void toast('Nobody says a number here that a graphic could show.', { detail: 'Amounts, shares, prices and times are found. Years, dates and ages are left out.' });
  setElements({ tab: 'graphics', query: '' });
  openLeft('elements');
}

const element = ({ said, number, start, card: { duration, ...card } }: Said, made: string | undefined): Element => ({
  id: `said ${start}`, name: `${clock(start)}  ${number}`, about: `"${said}."${made ? ' Is there already.' : ''}`, words: 'numbers said speech spoken chart graph statistics', seconds: duration, rest: 0.9, at: card.at, ...(made ? { made } : {}),
  build: (act, { at, seconds, trackId }) => [act('add_card', { ...card, at, duration: seconds, ...(trackId ? { trackId } : {}) }).clipId],
});

export function useSaid(): { all: Element[]; missing: boolean } {
  const project = useDeferredValue(useProject((p) => p));
  const transcripts = useProjectStore((s) => s.transcripts);
  const seq = project.sequences[project.activeSequenceId]!;
  const words = useMemo(() => timelineWords(project, seq, transcripts), [project.assets, project.fixes, project.people, project.voices, project.brand.spellings, seq, transcripts]);
  const length = lengthOf(seq);
  // Moving a title changes the timeline, but nothing about what is said.
  const said = useMemo(() => numbersIn(words, length), [length, words.map((w) => `${w.start} ${w.text}`).join()]);
  const made = said.map((n) => chartMade(seq, n));
  const all = useMemo(() => said.map((n, i) => element(n, made[i])), [said, made.join()]);
  return { all, missing: isMissing(project, seq, transcripts) };
}

/** What a video says and shows, for whoever writes the text beside it. */
import { asksForIt, cardTexts, headlineOf, saidLines, sentences, timelineWords, visibleTracks, type Clip, type Project, type Sequence, type Transcripts } from '@cutroom/core';
import { headlinesFrom } from '../studios/clips/finder';
import { madeClips } from '../studios/clips/made';

export interface Subject {
  /** The recording it was cut from in the Clips studio. */
  recording: string | null;
  /** What it promises: the headline over it, or else its strongest line. Empty when it neither says nor shows a word. */
  headline: string;
  /** What is said, sentence by sentence. */
  lines: string[];
  /** The other words in the picture, in the order in which they come. Without captions, buttons and web addresses. */
  shown: string[];
}

const plain = (text: string): string => text.replaceAll('*', '').replace(/\s+/g, ' ').trim();
const same = (a: string, b: string): boolean => a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') === b.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const ADDRESS = /^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/;

/** A teaser is a line from further on, so it is not repeated. */
function heardOn(project: Project, seq: Sequence, transcripts: Transcripts) {
  const seen = new Set<string>();
  return sentences(timelineWords(project, seq, transcripts).toReversed().filter(({ assetId, index }) => !seen.has(`${assetId}:${index}`) && seen.add(`${assetId}:${index}`)).toReversed());
}

/** Titles and cards, also those inside of the small graphics that lie on it. Words that only name a thing come with it, in a card for example. */
function shownOn({ sequences }: Pick<Project, 'sequences'>, seq: Sequence, inside = false): string[] {
  const clips = visibleTracks(seq).filter((t) => t.role !== 'captions').flatMap((t) => t.clips).filter((c) => c.enabled).sort((a, b) => a.start - b.start || a.transform.y - b.transform.y);
  return clips.flatMap((clip: Clip): string[] => {
    const scene = clip.sequenceId ? sequences[clip.sequenceId] : undefined;
    if (scene) return inside ? [] : shownOn({ sequences }, scene, true);
    return clip.text ? [plain(clip.text.text)] : clip.card ? cardTexts(clip.card).map(plain) : [];
  }).filter((text) => text.length > 1 && /\p{L}|\d/u.test(text));
}

export function subjectOf(project: Project, seq: Sequence, transcripts: Transcripts): Subject {
  const moment = madeClips(project).find((m) => m.sequence.id === seq.id || m.versions.some((v) => v.id === seq.id))?.moment;
  const said = heardOn(project, seq, transcripts);
  const over = headlineOf(seq)?.text?.text;
  const strongest = said.length ? headlinesFrom(saidLines(said), { from: 0, to: said.length - 1 }, 1)[0] : undefined;
  const words = shownOn(project, seq);
  const headline = plain(over ?? moment?.headline ?? '') || strongest || words.find((t) => !ADDRESS.test(t)) || '';
  return {
    recording: moment?.assetId ?? null,
    headline,
    lines: said.map((s) => s.text),
    shown: words.filter((text, i) => !same(text, headline) && !ADDRESS.test(text) && !(asksForIt(text) && text.split(' ').length < 5) && words.findIndex((t) => same(t, text)) === i),
  };
}

const MOST_ALIKE = 0.6;

/** Whether two timelines are one video, in another shape or with another opening. A copy that was cut down to a part of it is another one. */
function alike(a: Subject, b: Subject): boolean {
  const [one, two] = [a, b].map(({ lines, shown }) => new Set([...lines, ...shown].map((t) => t.toLowerCase())));
  const both = [...one!].filter((t) => two!.has(t)).length;
  return both > 0 && both / (one!.size + two!.size - both) >= MOST_ALIKE;
}

/** The other timelines that show the same video, so that the same text fits beside them. Newest last. */
export function othersLike(project: Project, seq: Sequence, among: readonly Sequence[], transcripts: Transcripts): Sequence[] {
  const own = subjectOf(project, seq, transcripts);
  return among.filter((s) => s.id !== seq.id && alike(own, subjectOf(project, s, transcripts))).sort((a, b) => a.createdAt - b.createdAt);
}

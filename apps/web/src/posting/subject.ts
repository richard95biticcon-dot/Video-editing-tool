/** What a video says and shows, for whoever writes the text beside it. */
import {
  asksForIt, cardTexts, headlineOf, lessonsOf, requiredLines, saidLines, sentences, timelineWords, visibleTracks, type Clip, type Lesson, type Project, type Sequence, type Transcripts,
} from '@cutroom/core';
import { headlinesFrom } from '../studios/clips/finder';
import { madeClips } from '../studios/clips/made';

export interface Subject {
  /** The recording it was cut from in the Clips studio. */
  recording: string | null;
  /** What it promises: the headline over it, or else its strongest line. Empty when it neither says nor shows a word. */
  headline: string;
  /** What is said, sentence by sentence. */
  lines: string[];
  /** The other words in the picture, in the order in which they come. Without captions, buttons, web addresses and small print. */
  shown: string[];
  /** What has to stand in the picture and sells nothing, such as "Contains 180 mg caffeine per can". */
  small: string[];
}

const PRICE = /[$€£¥]\s?\d|\d[.,]\d\d(?!\d)/;
/** After one of these the sentence goes on in the next line: "Now only", "3 cans for". */
const GOES_ON = /[,;:.!?–—-]$|\b(?:for|at|from|only|now|just|to|is|was|or|and|plus|than|of|with|save)$/i;
/** On one line. Two prices below each other would run into one another: "$3.49 a can $13.50 for four". */
const plain = (text: string): string => text.replaceAll('*', '').split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean)
  .reduce((all, line) => `${all}${PRICE.test(all) && /^(?:[$€£¥]\s?)?\d/.test(line) && !GOES_ON.test(all) ? ',' : ''} ${line}`, '').trim();
const same = (a: string, b: string): boolean => a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') === b.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const ADDRESS = /^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/;
const SMALL_PRINT = new RegExp([
  /\bresults? (?:may |can |will )?(?:vary|differ)/, /\bterms\b.*\bapply/, /\bt&cs?\b/, /\bwhile (?:stocks?|supplies) lasts?/, /\bmay contain\b/, /\bnot (?:been )?evaluated\b/, /\bserving suggestion\b/,
  /^contains?\b.*(?:\d|\b(?:caffeine|alcohol|nicotine|nuts|milk|gluten|soya?|allergens?|sul(?:f|ph)ites|sweeteners?)\b)/, /\b(?:drink|gamble|bet|play) responsibly\b/, /^(?:for |ages |adults )*(?:18|21)\s?\+(?: only)?$/,
  /^based on an?\b.*\b(?:study|survey|test|trial)\b/, /\bn ?= ?\d/, /\b(?:dramati[sz]ation|simulated)\b/, /\bexclu(?:des|sions)\b/, /\bsee\b.*\bfor (?:details|terms)/, /\bconsult (?:a|your)\b/, /\bpaid partnership\b/,
].map((one) => one.source).join('|'), 'i');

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

/** The rules of the brand say which words every video has to show. The rest is known by how small print is written. */
export function subjectOf(project: Project, seq: Sequence, transcripts: Transcripts, lessons: readonly Lesson[] = lessonsOf(project.brand, null)): Subject {
  const moment = madeClips(project).find((m) => m.sequence.id === seq.id || m.versions.some((v) => v.id === seq.id))?.moment;
  const said = heardOn(project, seq, transcripts);
  const over = headlineOf(seq)?.text?.text;
  const strongest = said.length ? headlinesFrom(saidLines(said), { from: 0, to: said.length - 1 }, 1)[0] : undefined;
  const needed = requiredLines(lessons);
  const isSmall = (text: string) => SMALL_PRINT.test(text) || needed.some((line) => same(line.text, text));
  const all = shownOn(project, seq);
  const words = all.filter((text) => !isSmall(text));
  const headline = plain(over ?? moment?.headline ?? '') || strongest || words.find((t) => !ADDRESS.test(t)) || '';
  return {
    recording: moment?.assetId ?? null,
    headline,
    lines: said.map((s) => s.text),
    shown: words.filter((text, i) => !same(text, headline) && !ADDRESS.test(text) && !(asksForIt(text) && text.split(' ').length < 5) && words.findIndex((t) => same(t, text)) === i),
    small: all.filter((text, i) => isSmall(text) && all.findIndex((t) => same(t, text)) === i),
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

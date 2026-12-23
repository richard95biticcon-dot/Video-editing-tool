/** Words for titles that are one click away without any AI: from what is said in the video, from the product, and from the marketing library. */
import { sentences, timelineReactions, timelineWords, type ClipCandidate, type Project, type Sequence, type Transcripts } from '@cutroom/core';
import { CLIP_CTAS, CTAS, checkCompliance, fillSlots, hooksFor } from '@cutroom/core/marketing';
import { factsOf, type Facts } from '../../../studios/ads/craft/facts';
import { libraryLines } from '../../../studios/ads/craft/hooks';
import { endings } from '../../../studios/ads/craft/script';
import { countWords, sameLine, upper } from '../../../studios/ads/craft/wording';
import { headlinesFrom } from '../../../studios/clips/finder';
import { reactionBetween, type Line } from '../../../studios/clips/moments';

export type Purpose = 'hook' | 'offer' | 'cta';

export interface Idea {
  text: string;
  /** Why it works, or what has to be true before it may run. */
  note: string;
  /** False when `note` is something the person has to check. */
  sure: boolean;
}
export interface IdeaGroup {
  title: string;
  /** What goes for all of them. */
  about?: string;
  ideas: Idea[];
}

/** More than this cannot be read while a title stands. */
const MAX_WORDS = 9;

const sure = (text: string, note = ''): Idea => ({ text, note, sure: true });
const check = (text: string, note: string): Idea => ({ text, note, sure: false });
const short = (text: string): boolean => countWords(text) <= MAX_WORDS;
/** A title is not a sentence in a book. */
const asTitle = (line: string): string => upper(line.replace(/^"([^"]+)"$/, '“$1”').replace(/([^.])\.$/, '$1'));

function distinct(ideas: Idea[], limit: number): Idea[] {
  const seen = new Set<string>();
  return ideas.filter(({ text }) => {
    const key = sameLine(text);
    return key && !seen.has(key) && seen.add(key);
  }).slice(0, limit);
}

/** Everything said on the timeline, sentence by sentence. */
export function spokenLines(project: Project, seq: Sequence, transcripts: Transcripts): Line[] {
  const reactions = timelineReactions(project, seq, transcripts);
  return sentences(timelineWords(project, seq, transcripts)).map((s, i, all) => ({
    text: s.text, start: s.start, end: s.end, speaker: s.speaker, words: s.words.length, gap: i ? Math.max(0, s.start - all[i - 1]!.end) : s.start, level: null,
    reaction: reactionBetween(reactions, s, all[i + 1]),
  }));
}

/** Headlines of the clip that is open, then of the moments found so far, then lines from the timeline itself. */
function fromVideo(candidates: ClipCandidate[], sequenceId: string, lines: Line[]): Idea[] {
  const open = candidates.filter((c) => c.sequenceId === sequenceId);
  const kept = candidates.filter((c) => !open.includes(c) && c.status !== 'rejected').sort((a, b) => b.score - a.score).slice(0, 5);
  const said = lines.length ? headlinesFrom(lines, { from: 0, to: lines.length - 1 }, 6) : [];
  return distinct([...open.map((c) => c.headline), ...(open.length ? [] : kept.map((c) => c.headline)), ...said].filter((text) => countWords(text) >= 4 && short(text)).map((text) => sure(text)), 8);
}

/** Lines that name something about the product. The strongest of every pattern comes first, so the list shows different ways to open. */
function aboutProduct(facts: Facts, platforms: readonly string[]): Idea[] {
  const lines = libraryLines({ facts, awareness: facts.awareness, platforms }).sort((a, b) => b.score.total - a.score.total);
  const seen = new Set<string>();
  const first = lines.filter((l) => !seen.has(l.pattern.id) && seen.add(l.pattern.id));
  const specific = (template: string | undefined, text: string) => (template?.includes('{') && short(text) ? text : '');
  return distinct([...first, ...lines.filter((l) => !first.includes(l))].flatMap(({ verbal, onScreen, condition, pattern, line }) => {
    const text = specific(pattern.verbal[line], verbal) || specific(pattern.onScreen[line], onScreen);
    return text ? [condition ? check(asTitle(text), condition.text) : sure(asTitle(text), pattern.why)] : [];
  }), 12);
}

/** The library's spoken lines that also work when they are read, one of every pattern before the second of any. */
function openers(mode: 'ad' | 'clip', want: (line: string) => string | null, limit: number): Idea[] {
  // Patterns made for this kind of video alone come before those that do for both.
  const patterns = hooksFor({ mode, limit: 100 }).sort((a, b) => a.modes.length - b.modes.length).map(({ verbal, why }) => verbal.flatMap((line) => {
    const text = want(line);
    return text && countWords(text) >= 3 && short(text) ? [sure(asTitle(text), why)] : [];
  }));
  return distinct([0, 1, 2].flatMap((n) => patterns.flatMap((ideas) => ideas[n] ?? [])), limit);
}

const ready = (line: string): string | null => (line.includes('{') ? null : line);

/** What to put into a line, in words that say what is meant. */
const BLANKS: Record<string, string> = {
  pain: '[the problem]', competitor: '[the usual thing]', audience: '[who it is for]', outcome: '[the result]', product: '[your product]', ingredient: '[what is in it]', objection: '[what people say]', price: '[$20]', number: '[3]', time: '[30 days]',
};
const toFillIn = (line: string): string | null => ((line.match(/\{/g) ?? []).length === 1 ? fillSlots(line, BLANKS) : null);

/** A topic of a few words fits where the library names a problem. A whole sentence does not. */
const topicOf = (typed: string): string | null => {
  const topic = typed.trim().replace(/[.!?]+$/, '');
  return countWords(topic) > 0 && countWords(topic) <= 4 && !/^(?:how|why|what|when|who|that|if|he|she|they|we|i)\b/i.test(topic) ? topic : null;
};
const about = (topic: string) => (line: string): string | null => (/^[^{]*\{pain\}[^{]*$/.test(line) ? fillSlots(line, { pain: topic }) : null);

const OFFERS = ['*[20%] off*\nuntil [Sunday]', '*[2] for [1]*\nthis week only', 'Free shipping\nover *[$50]*', '*[30] days* to try it\nfree returns', 'First order: *[15%] off*'];
const FILL_IN = 'Click one to put your own words where the brackets are.';

function offers({ offer, product, rating, reviews, guarantee, stats, slots }: Facts, listPrice: string): Idea[] {
  const price = slots.price[0] ?? listPrice.trim();
  return distinct([
    ...(offer && short(offer) ? [sure(`*${upper(offer)}*`), ...(price ? [sure(`*${price}*\n${offer}`)] : [])] : []),
    ...(price ? [sure(slots.product.length ? `${upper(product)}\n*${price}*` : `*${price}*`)] : []),
    ...(guarantee && short(guarantee.text) ? [sure(upper(guarantee.text))] : []),
    ...(rating ? [sure(`*${rating} out of 5*${reviews ? `\n${reviews} reviews` : ''}`)] : []),
    ...stats.filter((s) => short(s.text) && !(rating && s.text.includes(rating))).slice(0, 2).map((s) => sure(upper(s.text))),
  ], 6);
}

const asks = (facts: Facts): Idea[] => distinct([
  sure('Shop now'), sure('See it up close'),
  ...endings(facts, facts.awareness).filter((e) => e.overlay && short(e.overlay)).map((e) => (e.sure ? sure(upper(e.overlay), e.why) : check(upper(e.overlay), 'Only if this is how it works for you.'))),
], 14);

const HAS_TO_EXIST: Record<string, string> = { 'part-two': 'Only when part two is already online.', 'full-episode': 'Only with the link in your profile. Name the real minute.' };
const clipAsks = (): Idea[] => distinct(CTAS.filter((c) => CLIP_CTAS.includes(c.id)).flatMap((c) => c.onScreen.map((text) => {
  const condition = HAS_TO_EXIST[c.id];
  return condition ? check(upper(text), condition) : sure(upper(text), c.why);
})), 12);

export type About = Pick<Project, 'kind' | 'ad' | 'clip' | 'activeSequenceId'>;

/** Ideas for one purpose, in groups that say where they come from. `typed` is what the person said it is about. */
export function localIdeas(purpose: Purpose, { kind, ad, clip, activeSequenceId }: About, lines: Line[], typed = ''): IdeaGroup[] {
  const facts = factsOf(ad.product);
  const known = facts.slots.product.length > 0;
  const selling = kind === 'ad' || known;
  const mode = kind === 'ad' ? 'ad' : 'clip';
  const topic = topicOf(typed) ?? topicOf(clip.topic);
  const groups: Record<Purpose, () => IdeaGroup[]> = {
    hook: () => [
      { title: 'From this video', ideas: fromVideo(clip.candidates, activeSequenceId, lines) },
      { title: `About ${topic}`, ideas: topic ? openers(mode, about(topic), 8) : [] },
      { title: `About ${facts.product}`, ideas: known ? aboutProduct(facts, ad.platforms) : [] },
      { title: 'Ready to use', about: 'Take one only when the video delivers what it says.', ideas: openers(mode, ready, 14) },
      { title: 'To fill in', about: FILL_IN, ideas: known ? [] : openers(mode, toFillIn, 10) },
    ],
    offer: () => [{ title: 'What you offer', ideas: offers(facts, ad.product.price) }, { title: 'To fill in', about: `${FILL_IN} State only what is really on offer.`, ideas: OFFERS.map((text) => sure(text)) }],
    cta: () => [{ title: 'For an ad', ideas: selling ? asks(facts) : [] }, { title: 'For a clip', ideas: kind === 'ad' ? [] : clipAsks() }],
  };
  return groups[purpose]().filter((g) => g.ideas.length);
}

/** What the ad platforms would object to in a line, in a few words. */
export function objection(text: string, platforms: readonly string[]): string | null {
  const [found] = checkCompliance([{ text: text.replace(/\*/g, ''), where: '' }], platforms);
  return found ? `${found.severity === 'block' ? `"${found.match}" gets ads rejected. ` : ''}${found.fix}` : null;
}

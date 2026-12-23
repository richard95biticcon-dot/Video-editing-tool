/** Claude goes over the captions: what was misheard, which words count, where an emoji fits, what can be written shorter. Its answers are only suggestions until the person takes them over. */
import { CLAUDE_MODELS, clipEnd, isEmoji, retimeWords, wordsText, type Clip, type CommandInput, type Project } from '@cutroom/core';
import { z } from 'zod';
import { ask, material } from '../../../ai/claude';

export interface Wants { correct: boolean; strong: boolean; emoji: boolean; shorter: boolean }

export interface Suggestion {
  clip: Clip;
  /** What was really said, when that was misheard. */
  said?: string;
  /** The same in fewer words. */
  short?: string;
  strong: string[];
  emoji?: string;
  /** Why it is sure that something was misheard. */
  why: string;
}

const SYSTEM = `You go over the captions of a short video, so that they are right and can be read at a glance. You get them with numbers, the way a transcriber wrote them. Each holds only a few words, so a sentence runs on over several of them. The person tells you which of these jobs to do. Do no other, and leave out every caption that needs nothing.

Correct
- Put right what was misheard: names, products, technical words, numbers, words that sound alike, a word that makes no sense where it stands. The names you are given are spelled right.
- Write what was said. Never improve grammar, slang or style, and never add words that nobody said.
- When you are not sure, leave it. A wrong correction is worse than a typo.
- Capital letters and punctuation stay the way the other captions have them.

Strong words
- One word, or a number together with what it counts, that carries the caption: the number, the outcome, the problem, the name, the turn. Never a little word such as "the" or "and".
- At most in every second caption. Where everything stands out, nothing does.

Emoji
- One that adds a picture to what is said, at most in every fourth caption, and never the same again soon. None on serious lines such as illness, loss, debt or legal notices.

Shorter
- For captions that are too long to be read in their time: leave out filler, repetition and beginnings that go nowhere. The words that stay keep their order and their form, because each lights up while it is said.
- Numbers, names, prices, conditions and every "not" stay. The meaning does not change.

A caption keeps its own part of the sentence. Never move words from one to the next.`;

const change = z.object({
  id: z.string().describe('The number of the caption, such as "12".'),
  said: z.string().describe('For "correct": the right wording of the whole caption. Empty when nothing was misheard.'),
  short: z.string().describe('For "shorter": the shorter wording of the whole caption. Empty when it stays as long.'),
  strong: z.array(z.string()).describe('For "strong words": the words, written as in the caption after your changes. Empty when none stands out.'),
  emoji: z.string().describe('For "emoji": one emoji. Empty for none.'),
  why: z.string().describe('For a correction: what makes you sure, in eight words or fewer. Otherwise empty.'),
});
const answer = z.object({ captions: z.array(change) });

/** Captions in one request. More would make the first answers late. */
const TOGETHER = 100;
/** So many before and after go along, to be read and not to be changed. */
const AROUND = 6;

/** What it costs, roughly, in dollars, with the thinking. */
export function roughCost(captions: number, model: string | undefined): number {
  const { input, output } = CLAUDE_MODELS.find((m) => m.id === model) ?? CLAUDE_MODELS[0];
  return (Math.ceil(captions / TOGETHER) * (1600 * input + 1200 * output) + captions * (24 * input + 38 * output)) / 1e6;
}

const flat = (text: string): string => text.replace(/\s+/g, ' ').trim();
const bare = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** The captions the way Claude reads them: with their numbers, how long they stand, and what is known about them already. */
export const listed = (clips: readonly Clip[], from: number, fps: number): string => clips.map((clip, i) => {
  const { words } = clip.caption!;
  const marked = (label: string, some: string[]) => (some.length ? [`${label}: ${some.join(' ')}`] : []);
  const about = [`${((clipEnd(clip) - clip.start) / fps).toFixed(1)} s`,
    ...marked('stands out', words.filter((w) => w.emphasis).map((w) => w.text)), ...marked('emoji', words.flatMap((w) => w.emoji ?? [])),
    ...marked('the transcriber was unsure about', words.filter((w) => w.unsure).map((w) => w.text))];
  return `${from + i} (${about.join('; ')}): ${wordsText(words)}`;
}).join('\n');

/** An answer as something the person can take over, or null when nothing in it can be used. Models are held to their job here: what was not asked for, does not fit or changes nothing is dropped. */
export function readSuggestion(item: unknown, clips: readonly Clip[], wants: Wants): Suggestion | null {
  const { data } = change.safeParse(item);
  const clip = data && clips[Number(data.id) - 1];
  if (!clip) return null;
  const now = wordsText(clip.caption!.words);
  const said = wants.correct && flat(data.said) !== flat(now) ? flat(data.said) : '';
  const right = said || flat(now);
  const short = wants.shorter && flat(data.short).length < right.length && flat(data.short) !== right ? flat(data.short) : '';
  const words = retimeWords(clip.caption!.words, short || right);
  const wished = wants.strong ? data.strong.flatMap((s) => s.split(/\s+/)).map(bare).filter(Boolean) : [];
  const strong = words.map((w) => w.text).filter((text) => wished.includes(bare(text)));
  const stands = words.filter((w) => w.emphasis).map((w) => w.text);
  const emoji = data.emoji.trim();
  const suggestion: Suggestion = {
    clip, strong: strong.join(' ') === stands.join(' ') ? [] : strong, why: said ? data.why.trim() : '',
    ...(said ? { said } : {}), ...(short ? { short } : {}),
    ...(wants.emoji && emoji && isEmoji(emoji) && !words.some((w) => w.emoji === emoji) ? { emoji } : {}),
  };
  return said || short || suggestion.strong.length || suggestion.emoji ? suggestion : null;
}

/** The chosen suggestions as one edit. A correction goes first, because it is remembered, and what is only shorter is not. */
export const asEdit = (chosen: readonly Suggestion[]): CommandInput<'edit_captions'> => ({
  captions: chosen.flatMap(({ clip, said, short, strong, emoji }) => {
    const dress = { ...(strong.length ? { strong } : {}), ...(emoji ? { emoji } : {}) };
    const last = short ? { clipId: clip.id, text: short, heard: false, ...dress } : { clipId: clip.id, ...(said ? { text: said } : {}), ...dress };
    return said && short ? [{ clipId: clip.id, text: said }, last] : [last];
  }),
});

/** Everything that is spelled right already and may be said in the video. */
export function namesIn({ brand, ad, people }: Pick<Project, 'brand' | 'ad' | 'people'>): string[] {
  const all = [brand.name, ad.product.name, ad.product.callIt, ...brand.spellings.map((s) => s.write), ...Object.values(people ?? {}).map((p) => p.name)];
  return [...new Set(all.map(flat).filter((name) => name && !/^Speaker \d+$/.test(name)))].slice(0, 80);
}

interface Asked { clips: readonly Clip[]; fps: number; wants: Wants; names: readonly string[]; /** What the person wants to be known. */ wish: string; signal: AbortSignal; onFound: (found: Suggestion[]) => void }

const JOBS: Record<keyof Wants, string> = { correct: 'correct', strong: 'strong words', emoji: 'emoji', shorter: 'shorter' };

/** Goes through all of them. Suggestions arrive while the rest is still being read. */
export async function goOver({ clips, fps, wants, names, wish, signal, onFound }: Asked): Promise<void> {
  const jobs = (Object.keys(JOBS) as (keyof Wants)[]).filter((job) => wants[job]).map((job) => JOBS[job]).join(', ');
  const read = async (from: number) => {
    const until = Math.min(clips.length, from + TOGETHER);
    const first = Math.max(0, from - AROUND);
    const mine = new Set(Array.from({ length: until - from }, (_, i) => String(from + i + 1)));
    const take = (items: readonly unknown[]) => onFound(items.flatMap((item) => {
      const found = readSuggestion(item, clips, wants);
      return found && mine.has(String((item as { id: unknown }).id)) ? [found] : [];
    }));
    const { captions } = await ask({
      purpose: 'captions', system: SYSTEM, schema: answer, effort: 'low', signal, onItems: take,
      prompt: [
        names.length > 0 && material('names, spelled right', names.join('\n')),
        material('the captions', listed(clips.slice(first, Math.min(clips.length, until + AROUND)), first + 1, fps)),
        wish && `The person says about it: ${wish}`,
        `Jobs: ${jobs}.`,
        clips.length > TOGETHER ? `Answer for captions ${from + 1} to ${until}. The others are only there to be read.` : 'Answer for those that need something.',
      ].filter(Boolean).join('\n\n'),
    });
    take(captions);
  };
  // Two at a time: the list fills quickly, and a long recording does not run into the vendor's rate limit.
  let next = 0;
  const work = async (): Promise<void> => {
    while (next < clips.length) await read((next += TOGETHER) - TOGETHER);
  };
  await Promise.all([work(), work()]);
}

/** What Claude is asked in this studio, and the shape of its answers. */
import type { BrandKit } from '@cutroom/core';
import { CLIP_CRITERIA, CLIP_EDITING_RULES, hooksFor } from '@cutroom/core/marketing';
import { z } from 'zod';
import { material } from '../../ai/claude';
import { placeText } from '../../editor/panels/transcript/text';
import type { Limits, Line, Picked, Stretch } from './moments';

/** Openings a recording can contain by itself. The rest of the list needs something filmed for it. */
const SPOKEN = new Set(['negative', 'curiosity', 'contrarian', 'question', 'proof', 'story', 'comparison', 'authority']);
const openings = hooksFor({ mode: 'clip' }).filter((h) => SPOKEN.has(h.family)).map((h) => `- ${h.name}: ${h.why}`).join('\n');
const criteria = CLIP_CRITERIA.map((c) => `- ${c.id} (${Math.round(c.weight * 100)}%): ${c.question} High: ${c.high} Low: ${c.low}`).join('\n');
/** The rules about where to begin and end. The rest is for whoever edits the clip. */
const cutting = CLIP_EDITING_RULES.slice(0, 8).map((rule) => `- ${rule}`).join('\n');

const HEADLINE = `The headline stands on screen for the first seconds. It gives a stranger the missing context: who is talking, or what is at stake. Nine words or fewer, in plain words, no full stop at the end. It adds to the first spoken line instead of repeating it, and it never promises something the clip does not deliver.`;

export const FIND_SYSTEM = `You find the moments in a long recording that work as short vertical clips on their own. Somebody who has never heard of the show meets the clip in a feed, stops, stays to the end and gets something out of it.

You get the transcript as numbered lines: [number] time, speaker, words. Notes in curly brackets were measured from the sound: a long silence, a loud reaction such as laughter, a raised voice. A loud reaction is only something loud without words: now and then it is a short line that the transcriber missed.

How to point at a moment
- "from" and "to" are the numbers of its first and last line, both included. The video is cut exactly there, so choose them as carefully as an editor would.
- Use only line numbers that are in the transcript. The clip plays everything in between: you cannot leave lines out or change their order.
- Do not begin on a line that points back, such as "I want to go back to something you said earlier", nor on a long question when the answer makes sense without it: begin with the answer.
- A loud reaction right after the last line stays in by itself, so end on the line that earns it. When somebody answers that line in a few words ("No way."), end on the answer instead. When the story turns out a few lines later, take that in as well, as far as the length allows.
- "open_on" is the number of a line inside the moment that is stronger than its first line. It is played first as a teaser, then the moment runs from its beginning. Give it only when the moment starts slowly and the line makes people want to know how it got there. Otherwise null.

What makes a moment worth posting, and how much it counts
${criteria}
Give each a mark from 0 to 10 and use the whole range. Most stretches of most recordings are a 3. A 9 is one you would post today without changing a word.

Openings that stop people. Look for lines in the recording that already work like this:
${openings}

Cutting
${cutting}

Leave out greetings, introductions, adverts, housekeeping, small talk and anything that only makes sense with the rest of the episode. Fewer good moments are better than filling the number asked for. If nothing in a part is worth posting, return an empty list.

For every moment also write
- title: what it is called in a list, up to eight words.
- headline: ${HEADLINE}
- why: one or two short sentences for the editor: what makes it work, and its weakest point.
- warnings: only what a person should check before posting. Missing context and what is missing. A claim about health, money or a named person or company. Music or footage that belongs to someone else. A name the transcript may have wrong. Leave the list empty when there is nothing.

Put the best moment first.`;

const picked = z.object({
  from: z.number().describe('Number of the first line.'),
  to: z.number().describe('Number of the last line, included.'),
  open_on: z.number().nullable().describe('Number of a stronger line inside the moment to play first as a teaser, or null.'),
  title: z.string(),
  headline: z.string(),
  why: z.string(),
  scores: z.object(Object.fromEntries(CLIP_CRITERIA.map((c) => [c.id, z.number().describe(`0 to 10. ${c.question}`)]))),
  warnings: z.array(z.string()),
});
export const findSchema = z.object({ moments: z.array(picked) });

/** Reads one entry of a reply that is still arriving. */
export function readPicked(item: unknown): Picked | null {
  const result = picked.safeParse(item);
  return result.success ? (result.data as Picked) : null;
}

export const numbered = (lines: Line[], { from, to }: Stretch): string => lines.slice(from, to + 1).map((l, i) => {
  const notes = [
    l.gap >= 1.2 && i > 0 ? `{silence ${l.gap.toFixed(1)} s}` : '',
    `[${from + i + 1}] ${placeText(l.start)} ${l.speaker ? `${l.speaker}: ` : ''}${l.text}`,
    (l.level ?? 1) > 1.3 ? '{raised voice}' : '', l.reaction ? '{loud reaction}' : '',
  ];
  return notes.filter(Boolean).join(' ');
}).join('\n');

export interface Context {
  /** File name of the recording. */
  name: string;
  topic: string;
  brand: Pick<BrandKit, 'spellings' | 'tone' | 'avoid'>;
}

/** What the person told the app about the show, for every question in this studio. */
export function about({ name, topic, brand }: Context): string {
  const names = [...new Set(brand.spellings.map((s) => s.write))];
  return [
    `The recording: "${name}".`,
    topic.trim() ? `What the person making the clips says about it: ${topic.trim()}` : '',
    names.length ? `Spell these exactly like this: ${names.join(', ')}.` : '',
    brand.tone ? `Tone of the brand: ${brand.tone}` : '',
    brand.avoid.length ? `Never use these words: ${brand.avoid.join(', ')}.` : '',
  ].filter(Boolean).join('\n');
}

export interface Search extends Limits {
  count: number;
  /** Look for this only. */
  subject?: string;
  /** Look for others that work like this one. */
  like?: { title: string; why: string; text: string };
  /** Stretches that are already on the list. */
  taken: Stretch[];
}

export function findPrompt(context: Context, lines: Line[], part: Stretch, place: { number: number; of: number }, { count, minSeconds, maxSeconds, subject, like, taken }: Search): string {
  const here = taken.filter((t) => t.to >= part.from && t.from <= part.to);
  return [
    about(context),
    place.of > 1 ? `This is part ${place.number} of ${place.of}. The parts overlap a little.` : '',
    `Find up to ${count} moments. Each runs between ${minSeconds} and ${maxSeconds} seconds, counted from the start of the first line to the end of the last.`,
    subject ? `Only moments about this: ${subject}. Judge by meaning, not by the word. Return an empty list if there is nothing about it.` : '',
    like ? `Find others that work the same way as this one, with the same kind of opening and the same kind of turn, about anything:\n"${like.title}". ${like.why}\n${material('the moment they like', like.text)}` : '',
    here.length ? `Already on the list, so do not return them or anything that mostly overlaps them: lines ${here.map((t) => `${t.from + 1} to ${t.to + 1}`).join(', ')}.` : '',
    material('transcript', numbered(lines, part)),
  ].filter(Boolean).join('\n\n');
}

// ---------------------------------------------------------------------------------------------------------------------
// One moment

export const HEADLINE_SYSTEM = `You write the on-screen headline of a short vertical clip cut from a long recording.

${HEADLINE}

Write five that work in different ways: the situation in plain words; the number or the stake; the question it answers; what the speaker admits or disputes; who this is for. No two may start with the same word. Quote the speaker only with words that are really in the transcript.`;
export const headlineSchema = z.object({ headlines: z.array(z.object({ text: z.string(), way: z.string().describe('In two or three words, how it works: "the stake", "the question".') })) });

export const OPENING_SYSTEM = `You choose the opening of a short vertical clip cut from a long recording. The clip can start with a teaser: one line from later in the moment is played first, then the moment runs from its beginning.

Point at lines by their number. A good teaser is one short line that raises a question the clip then answers: a number, an admission, a disagreement, a consequence. It must be understood without what came before it, and it must not give away the ending so completely that nobody needs to stay. Return the best two or three, strongest first, with a short reason each. Return an empty list when the first line is already the strongest.`;
export const openingSchema = z.object({ openings: z.array(z.object({ line: z.number().describe('Number of the line.'), why: z.string() })) });

export const POST_SYSTEM = `You write the text that goes with a short clip when it is posted. You get the clip's transcript and the platforms.

- The first line decides whether anybody reads on: say what is in it for them, or the most surprising concrete thing in the clip. Never start with "In this clip" or "Watch".
- Say something the clip does not say on screen: who the person is, why it matters, or a question people can answer from their own life. Only facts from the transcript and from what the maker says about the show.
- Use the words people would type to find this.
- tiktok: text up to 150 characters, then two or three specific hashtags. No title.
- instagram: text of one to three short paragraphs, the first 100 characters must work alone, then three hashtags at the end. No title.
- youtube: title up to 60 characters that makes sense in search, no clickbait. Text of one or two sentences with two hashtags.
- facebook: text of one or two sentences and a question. No title.
- linkedin: text of three to six short lines, one thought per line, starting with the lesson. No hashtags. No title.
- x: text up to 240 characters, no hashtags. No title.
- podcast: title up to 70 characters, the name of the episode, without the name of the show. Text of two to four sentences for the show notes: who talks, and what about. No hashtags.
- An empty title is an empty text.
Hashtags are welcome here where the list says so. No emoji.`;
export const postSchema = (platforms: readonly string[]) => z.object({ posts: z.array(z.object({ platform: z.enum(platforms), title: z.string(), text: z.string() })) });

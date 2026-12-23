/** Claude translates what is said and written in a video. Whether a line fits into its time is worked out here, because models are bad at counting letters. */
import { BRISK, languageName, lettersFor, paceFor, secondsToSay } from '@cutroom/core';
import { z } from 'zod';
import { getProject } from '../state/project';
import { ask, material } from './claude';

/** A line somebody says, with the seconds there are for it, or something that is written on the screen. */
export interface Wording {
  /** Its number, from "1". */
  id: string;
  text: string;
  speaker?: string;
  room?: number;
}

const SYSTEM = `You translate short videos, so that other voices can speak them in another language. You get what is said, line by line, and what is written on the screen. Every spoken line comes with the seconds there are for it and the most letters that can be said in them.

What makes a good translation
- It is spoken, not read. Write what somebody who grew up with the language would say here, not the words of the original one after the other.
- The number of letters is a limit, spaces and punctuation included. A longer line would have to be rushed. Say less: leave out filler and repetition, take the shorter word, turn the sentence around. Never drop a number, a name, a condition or the point of the line.
- Every line keeps its own part of what is said, because the picture belongs to it. A sentence that runs over several lines still does.
- Prices, amounts, dates, conditions and legal notices stay exactly as they are. A claim gets neither stronger nor weaker.
- Names of brands, products and people stay the way they are written.
- Address people the same way in every line, and the way such a video would in that language, formal or not.
- What is written on the screen is short in the original and stays short. Keep line breaks, and the *asterisks* around the words that matter most.

Answer with every line you are asked for, under its own number, and nothing but the translation in it.`;

const answer = z.object({
  lines: z.array(z.object({ id: z.string().describe('The number of the line as it was given, such as "12".'), text: z.string() })),
});

const letters = (text: string): number => [...text.trim()].length;

/** The most letters of a language that go into the time of a line. For what is written: a little more than the original. */
export const mostLetters = ({ text, room }: Wording, language: string): number => (room === undefined ? Math.max(12, Math.ceil(letters(text) * 1.25)) : lettersFor(room, language));

/** Whether it would have to be hurried. A letter or two too many nobody hears. */
export const isLong = (text: string, { room }: Wording): boolean => room !== undefined && paceFor(secondsToSay(text), room) > BRISK + 0.04;

/** The lines as a translator needs them: with their numbers, who says them, and how much fits into their time. */
export const withLimits = (lines: readonly Wording[], language: string): string => lines.map((line) => {
  const about = line.room === undefined ? 'written on the screen' : [line.speaker, `${line.room.toFixed(1)} s`].filter(Boolean).join(', ');
  return `${line.id} (${about}, at most ${mostLetters(line, language)} letters): ${line.text}`;
}).join('\n');

/** What has to be written the same in every language. */
function names(): string[] {
  const { brand, ad } = getProject();
  return [...new Set([brand.name, ad.product.name, ...brand.spellings.map((s) => s.write)].map((name) => name.trim()).filter(Boolean))].slice(0, 60);
}

interface Wish {
  /** What the person wants to be kept in mind. */
  wish?: string;
  signal?: AbortSignal;
}

async function request(lines: readonly Wording[], wanted: readonly Wording[], language: string, note: string, { wish, signal }: Wish, onItems?: (found: Map<string, string>) => void): Promise<Map<string, string>> {
  const known = new Set(wanted.map((l) => l.id));
  const keep = (items: readonly unknown[]) => new Map(items.flatMap((item) => {
    const { data } = answer.shape.lines.element.safeParse(item);
    return data && known.has(data.id) && data.text.trim() ? [[data.id, data.text.trim()] as const] : [];
  }));
  const stay = names();
  const reply = await ask({
    purpose: 'translation', system: SYSTEM, schema: answer, ...(signal ? { signal } : {}), ...(onItems ? { onItems: (items: unknown[]) => onItems(keep(items)) } : {}),
    prompt: [
      material('the video, line by line', withLimits(lines, language)),
      `Translate ${wanted.length === lines.length ? 'all of it' : `only ${wanted.length === 1 ? 'line' : 'the lines'} ${wanted.map((l) => l.id).join(', ')}`} into ${languageName(language) || language}.`,
      stay.length > 0 && material('names that stay the way they are written', stay.join('\n')),
      wish && `The person says about it: ${wish}`,
      note,
    ].filter(Boolean).join('\n\n'),
  });
  return keep(reply.lines);
}

const soFar = (lines: readonly Wording[], texts: ReadonlyMap<string, string>): string => lines.flatMap(({ id }) => (texts.get(id) ? [`${id}: ${texts.get(id)}`] : [])).join('\n');

/** Shorter words for lines that take too long. `now` is what they say at the moment. A line for which nothing shorter is found keeps its words. */
export async function shorten(lines: readonly Wording[], now: ReadonlyMap<string, string>, language: string, options: Wish = {}): Promise<Map<string, string>> {
  const tried = lines.map((line) => `${line.id} has ${letters(now.get(line.id) ?? '')} letters and may have ${mostLetters(line, language)}: ${now.get(line.id) ?? ''}`).join('\n');
  const found = await request(lines, lines, language, `These lines were translated before, and take too long to say. Write each of them shorter, so that it stays within its letters.\n\n${material('the earlier translation', tried)}`, options);
  return new Map(lines.map(({ id }) => {
    const [before, after] = [now.get(id) ?? '', found.get(id)];
    return [id, after && (!before || secondsToSay(after) < secondsToSay(before)) ? after : before];
  }));
}

/**
 * Lines in another language, by their ids. `have` is what is translated already: only the rest is asked for, and it is written to go with it. Lines that
 * come back missing or would have to be hurried are asked for once more. `onLines` gets what is there so far while it is being written.
 */
export async function translate(lines: readonly Wording[], language: string, { have = new Map(), onLines, ...options }: Wish & { have?: ReadonlyMap<string, string>; onLines?: (found: Map<string, string>) => void } = {}): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (let round = 0; round < 2; round++) {
    const missing = lines.filter(({ id }) => !have.has(id) && !found.has(id));
    if (!missing.length) break;
    const there = soFar(lines, new Map([...have, ...found]));
    const note = there && `The other lines are translated already. Write in the same voice, so that they go together.\n\n${material('the translation so far', there)}`;
    for (const [id, text] of await request(lines, missing, language, note, options, onLines && ((some) => onLines(new Map([...found, ...some]))))) found.set(id, text);
  }
  const long = lines.filter((line) => isLong(found.get(line.id) ?? '', line));
  if (long.length) for (const [id, text] of await shorten(long, found, language, options)) if (text) found.set(id, text);
  onLines?.(found);
  return found;
}

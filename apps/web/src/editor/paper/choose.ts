/** Claude makes the first cut: it reads what was said and chooses the lines, their order and the footage over them. */
import { describeAsset, type Asset } from '@cutroom/core';
import { z } from 'zod';
import { ask, askCost, material } from '../../ai/claude';
import { ApiFailure } from '../../lib/api';
import { getProject } from '../../state/project';
import { textOfLine, type Entry, type Script } from './lines';
import { listFrom, sheetOf } from './sheet';

const SYSTEM = `You make the first cut of raw footage. You get what was said on one or more recordings as numbered lines, in the order they were recorded, and a list of other footage. You choose which lines are used and in which order. The result is a draft that a person goes on working with.

What makes a good first cut
- It tells one thing from beginning to end. Leave out whole side thoughts instead of thinning everything out evenly.
- The first line has to make a stranger stay, and make sense with nothing before it. It is often not the first thing that was said.
- Nothing hangs in the air: when a line says "it", "that", "she" or "the second one", the line that explains it comes before it, or both go.
- Lines that belong together stay together and in their order. Move a line only when the story needs it somewhere else.
- Nobody may seem to say something they did not mean. An answer stays with its own question, and a condition or a doubt stays with the claim it belongs to. Never put two lines side by side to make a statement nobody made.
- Of a line that was said several times, use one take: a whole one without stumbling, usually the last. A line has a note when a comparison of the words found another take of it. The comparison does not understand meaning, so judge for yourself.
- Leave out false starts, test sentences, and what was said to the people behind the camera.
- End on the line that lands, not on a goodbye.

Other footage
- Put a file over a line only when it shows what the line is about, going by its name, tags and description. Never over the first line, and not where the face matters most. Use each file once at most. No footage is better than footage that does not fit.

Lines are used whole and word for word. You cannot shorten or reword them.`;

const answer = z.object({
  cut: z.array(z.object({ line: z.number().int(), over: z.string().nullable().describe('Id of the footage to show over it, or null.') })).describe('The lines that are used, in the order of the video.'),
  leftOut: z.array(z.object({ from: z.number().int(), to: z.number().int().describe('Last line, inclusive.'), why: z.string().describe('Six words at most.') })).describe('Lines the person may miss, with the reason. Leave out what is plainly of no use.'),
  why: z.string().describe('Two or three plain sentences for the person: what the cut is about, how it runs, and what was given up.'),
});

/** How much there is to read, in letters. A number, the length and the name of whoever speaks stand beside every line. */
export const lettersIn = (scripts: readonly Script[]): number => scripts.reduce((n, { lines }) => lines.reduce((sum, line) => sum + textOfLine(line).length + 25, n), 0);

/** What it costs to ask, roughly, in dollars. */
export const choosePrice = ({ letters, lines, footage, seconds }: { letters: number; lines: number; footage: number; seconds: number | null }): number =>
  (lines ? askCost({ system: SYSTEM, prompts: [''], more: letters + footage * 200, answer: 1200 + 28 * (seconds ? Math.min(lines, seconds / 4) : lines) }) : 0);

export async function chooseLines(scripts: readonly Script[], footage: readonly Asset[], { wish, seconds }: { wish: string; seconds: number | null }, signal: AbortSignal): Promise<{ entries: Entry[]; why: string }> {
  const { text, lines } = sheetOf(scripts);
  const question = (note: string) => [
    material('recordings, line by line', text),
    footage.length > 0 && material('other footage', footage.map(describeAsset).join('\n')),
    `This becomes ${getProject().kind === 'ad' ? 'an ad' : 'a video'}${seconds ? ` of about ${seconds} seconds. Every line comes with its length; add up what you use` : ', as long as the material is good'}.`,
    wish && `The person says about it: ${wish}`,
    note,
  ].filter(Boolean).join('\n\n');
  const request = async (note = '') => {
    const reply = await ask({ purpose: 'first-cut', system: SYSTEM, prompt: question(note), schema: answer, signal });
    return { ...listFrom(reply, lines, footage), why: reply.why, numbers: reply.cut.map((c) => c.line) };
  };
  let made = await request();
  // Models are bad at sums. Far off, another try gives a better story than trimming the first one mechanically.
  if (seconds && (made.seconds > seconds * 1.35 || made.seconds < seconds * 0.6)) made = await request(`An earlier try used the lines ${made.numbers.join(', ')}, which are ${made.seconds.toFixed(0)} seconds. That is ${made.seconds > seconds ? 'too long' : 'much shorter than it should be'}.`);
  if (!made.seconds) throw new ApiFailure('no_result', 'Claude found nothing in these recordings to use.', 'Say what the video should be about, or choose the lines yourself.', 200);
  return { entries: made.entries, why: made.why };
}

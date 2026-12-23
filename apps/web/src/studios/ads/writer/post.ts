/** The text beside an ad, written by Claude. */
import type { Project } from '@cutroom/core';
import { z } from 'zod';
import { ask, askCost, material } from '../../../ai/claude';
import type { PostPlace } from '../../../kit';
import type { Post } from '../craft/post';
import { factSheet, RULE_LIST } from './craft';

const SYSTEM = `You write the text that stands beside a video ad. The video has already stopped the person. The text gives them the reason to tap.

- Never repeat the first line of the video. They have just heard it.
- The first line has to work alone, because the rest is folded away.
- Say what it is, for whom, and the one proof that matters most. Then the offer or the terms, only as they are in the facts.
- Short paragraphs. No hashtags, no emoji, no capitals for effect.
- A headline names the product or the result and is not a question.
- The lengths are limits, spaces included. A longer text is refused or cut off, so stay under them.
- Follow the note for each place. When a place has no title, leave title empty.

What gets an ad rejected
${RULE_LIST}`;

const post = z.object({ place: z.string(), title: z.string(), text: z.string() });
const schema = z.object({ posts: z.array(post) });

export function readPosts(posts: readonly z.infer<typeof post>[], places: readonly PostPlace[]): Record<string, Post> {
  return Object.fromEntries(places.flatMap((p) => {
    const found = posts.find((x) => x.place.trim().toLowerCase() === p.id);
    return found?.text.trim() ? [[p.id, { title: p.title ? found.title.trim().slice(0, 200) : '', text: found.text.trim().slice(0, 5000) }]] : [];
  }));
}

function placeText({ id, name, title, most, shows, fields, tip }: PostPlace): string {
  const text = `${fields?.text ?? 'Caption'} up to ${most} characters${shows ? `, of which the first ${shows} show` : ''}`;
  return `- ${id}: ${name}. ${title ? `${fields?.title ?? 'Title'} up to ${title} characters. ` : ''}${text}. ${tip ?? ''}`;
}

export interface PostWish {
  project: Pick<Project, 'ad' | 'brand'>;
  places: readonly PostPlace[];
  /** The first lines of the ads that all get this text. */
  hooks: readonly string[];
  /** What is said after them. */
  said: string;
  /** Fields of the table the ads come from, each with the value of one row. */
  fields: readonly { name: string; value: string }[];
  /** What stands there now, when something else is wanted. */
  before: Record<string, Post>;
}

function promptFor({ project, places, hooks, said, fields, before }: PostWish): string {
  const old = places.flatMap((p) => (before[p.id]?.text.trim() ? [`${p.id}: ${[before[p.id]!.title, before[p.id]!.text].filter(Boolean).join(' / ')}`] : []));
  return [
    factSheet(project), material('what is said in the video', [hooks.length > 1 ? `It opens with one of these lines:\n${hooks.map((h) => `- ${h}`).join('\n')}` : hooks[0] ?? '', said].filter(Boolean).join('\n\n')),
    fields.length ? `There is one ad for every row of a table, and all of them get this text. Where the name, the price or another value of the row belongs, write its field in curly brackets, exactly as it is here, and nothing that is true for one of the rows only:\n${material('the fields, with the values of one row', fields.map((f) => `{${f.name}}: ${f.value}`).join('\n'))}` : '',
    old.length ? `Written before, so make a different point:\n${material('texts from before', old.join('\n\n'))}` : '',
    `Write the text for these places:\n${places.map(placeText).join('\n')}`,
  ].filter(Boolean).join('\n\n');
}

/** For the ads of one or more scripts, which get their own text each. */
export const postsCost = (wishes: readonly PostWish[]): number => askCost({ system: SYSTEM, prompts: wishes.map(promptFor), effort: 'low', answer: (wishes[0]?.places.length ?? 0) * 500 });

export async function askForPosts(wish: PostWish, signal: AbortSignal): Promise<Record<string, Post>> {
  return readPosts((await ask({ purpose: 'ads-post', system: SYSTEM, prompt: promptFor(wish), schema, signal, effort: 'low' })).posts, wish.places);
}

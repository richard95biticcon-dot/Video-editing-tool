/** The text beside the video, written by Claude. */
import type { Project } from '@cutroom/core';
import { z } from 'zod';
import { ask, material } from '../../../ai/claude';
import type { Post, PostPlace } from '../craft/post';
import { factSheet, RULE_LIST } from './craft';

const SYSTEM = `You write the text that stands beside a video ad. The video has already stopped the person. The text gives them the reason to tap.

- Never repeat the first line of the video. They have just heard it.
- The first line has to work alone, because the rest is folded away.
- Say what it is, for whom, and the one proof that matters most. Then the offer or the terms, only as they are in the facts.
- Short paragraphs. No hashtags, no emoji, no capitals for effect.
- A headline is at most 40 characters: the product or the result, not a question.
- Follow the note for each place. When a place has no title, leave title empty.

What gets an ad rejected
${RULE_LIST}`;

const post = z.object({ place: z.string(), title: z.string(), text: z.string() });
const schema = z.object({ posts: z.array(post) });

export function readPosts(posts: readonly z.infer<typeof post>[], places: readonly PostPlace[]): Record<string, Post> {
  return Object.fromEntries(places.flatMap((p) => {
    const found = posts.find((x) => x.place === p.id);
    return found?.text.trim() ? [[p.id, { title: p.title ? found.title.trim().slice(0, 200) : '', text: found.text.trim().slice(0, 5000) }]] : [];
  }));
}

export async function askForPosts(project: Pick<Project, 'ad' | 'brand'>, places: readonly PostPlace[], script: string, signal: AbortSignal): Promise<Record<string, Post>> {
  const prompt = [
    factSheet(project), material('what is said in the video', script),
    `Write the text for these places:\n${places.map((p) => `- ${p.id}: ${p.name}. ${p.title ? `${p.title} and ${p.text.toLowerCase()}` : p.text}. ${p.tip}`).join('\n')}`,
  ].join('\n\n');
  return readPosts((await ask({ purpose: 'ads-post', system: SYSTEM, prompt, schema, signal, effort: 'low' })).posts, places);
}

/** What is written beside a clip when it is posted, and a first version of it put together from the clip's own lines. */
import { sentences, timelineWords, type Project, type Sequence, type Transcripts } from '@cutroom/core';
import type { PostPlace } from '../../kit';
import { shorten, subjects } from './finder';

export interface Post {
  title: string;
  text: string;
}
export type Posts = Record<string, Post>;

export const PLACES: PostPlace[] = [
  { id: 'tiktok', name: 'TikTok', most: 2200 }, { id: 'instagram', name: 'Instagram', most: 2200 }, { id: 'youtube', name: 'YouTube', most: 5000, title: 100 },
  { id: 'linkedin', name: 'LinkedIn', most: 3000 }, { id: 'x', name: 'X', most: 280 }, { id: 'facebook', name: 'Facebook', most: 5000 },
];

/** What can be used of it: a text for every place that got one, no longer than it may be there. */
export const readPosts = (posts: Posts, places: readonly PostPlace[]): Posts => Object.fromEntries(places.flatMap((p) => {
  const [text, title] = [posts[p.id]?.text.trim() ?? '', posts[p.id]?.title.trim() ?? ''];
  return text ? [[p.id, { title: title.slice(0, p.title ?? 0), text: text.slice(0, p.most) }]] : [];
}));

/** The sentences heard on a finished clip, in order. A teaser is a line from further on, so it is not repeated. */
export function heardOn(project: Project, seq: Sequence, transcripts: Transcripts): string[] {
  const seen = new Set<string>();
  const words = timelineWords(project, seq, transcripts).toReversed().filter(({ assetId, index }) => !seen.has(`${assetId}:${index}`) && seen.add(`${assetId}:${index}`)).toReversed();
  return sentences(words).map((s) => s.text);
}

const end = (text: string): string => (/[.!?…]$/.test(text) ? text : `${text}.`);
/** Whole sentences up to a length. */
function upTo(lines: string[], most: number): string {
  let text = '';
  for (const line of lines) {
    if (text && text.length + line.length + 1 > most) break;
    text = text ? `${text} ${line}` : line.slice(0, most);
  }
  return text;
}

/** What the whole recording keeps coming back to, as far as it comes up in the clip or was named by the person who made it. */
function tagsFor(lines: string[], recording: string, topic: string): string[] {
  const root = (word: string) => word.slice(0, 5);
  const here = new Set([...subjects(lines.join(' '), 200), ...subjects(topic, 20)].map(root));
  // What the person typed counts twice, so one mention is enough.
  return subjects(`${topic} ${topic} ${recording}`, 200, 2).filter((word) => here.has(root(word))).slice(0, 3).map((word) => `#${word}`);
}

/** The first line is the headline: it was chosen because it stops people. The rest is what is said, and what it is about. */
export function draftPosts(headline: string, lines: string[], recording = lines.join(' '), topic = ''): Posts {
  const opening = end(headline.trim() || lines[0] || '');
  const said = lines.filter((l) => l.split(' ').length > 3 && !opening.includes(l.replace(/[.!?]$/, '')));
  const tags = tagsFor(lines, recording, topic);
  const question = lines.findLast((l) => l.endsWith('?') && l.split(' ').length > 3) ?? 'What would you have done?';
  const post = (text: string, title = ''): Post => ({ title, text });
  return {
    tiktok: post([opening, ...tags].join(' ')),
    instagram: post([opening, upTo(said, 220), tags.join(' ')].filter(Boolean).join('\n\n')),
    youtube: post([upTo(said, 160) || opening, tags.slice(0, 2).join(' ')].filter(Boolean).join('\n\n'), shorten(opening.replace(/[.]$/, ''), 12).slice(0, 100)),
    linkedin: post([opening, ...said.slice(0, 4)].join('\n\n')),
    x: post(upTo([opening, ...said], 240)),
    facebook: post([opening, question].filter((l, i, all) => all.indexOf(l) === i).join(' ')),
  };
}

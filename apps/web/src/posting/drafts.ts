/** What is written beside a video when it is posted, and a first version of it put together from what the video says and shows. */
import { asksForIt, type PostText } from '@cutroom/core';
import type { PostPlace } from '../kit';
import { upTo } from '../studios/ads/craft/post';
import { overlap } from '../studios/ads/craft/wording';
import { shorten, subjects } from '../studios/clips/finder';
import type { Subject } from './subject';

export type Posts = Record<string, PostText>;

export const PLACES: PostPlace[] = [
  { id: 'tiktok', name: 'TikTok', most: 2200 }, { id: 'instagram', name: 'Instagram', most: 2200 }, { id: 'youtube', name: 'YouTube', most: 5000, title: 100 },
  { id: 'linkedin', name: 'LinkedIn', most: 3000 }, { id: 'x', name: 'X', most: 280 }, { id: 'facebook', name: 'Facebook', most: 5000 },
  { id: 'podcast', name: 'Podcast', most: 4000, title: 100, fields: { title: 'Title of the episode', text: 'Show notes' }, tip: 'Who is in it, and what they talk about' },
];
/** Where a list of chapters under the text makes them. */
export const LISTS_CHAPTERS: readonly string[] = ['youtube', 'podcast'];

/** What can be used of it: a text for every place that got one, no longer than it may be there. */
export const readPosts = (posts: Posts, places: readonly PostPlace[]): Posts => Object.fromEntries(places.flatMap((p) => {
  const [text, title] = [posts[p.id]?.text.trim() ?? '', posts[p.id]?.title.trim() ?? ''];
  return text ? [[p.id, { title: title.slice(0, p.title ?? 0), text: text.slice(0, p.most) }]] : [];
}));

const end = (text: string): string => (/[.!?…]$/.test(text) ? text : `${text}.`);
/** Cut where a word ends when there is no room for all of it. */
const cut = (text: string, most: number): string => (text.length <= most ? text : `${text.slice(0, most - 1).replace(/\s+\S*$/, '').replace(/[\s.,;:–—-]+$/, '')}…`);
/** Whole sentences up to a length. */
function sentencesUpTo(lines: readonly string[], most: number): string {
  let text = '';
  for (const line of lines) {
    if (text && text.length + line.length + 1 > most) break;
    text = text ? `${text} ${line}` : cut(line, most);
  }
  return text;
}

/** What the whole recording keeps coming back to, as far as it comes up in the clip or was named by the person who made it. */
function tagsFor(lines: readonly string[], recording: string, topic: string): string[] {
  const root = (word: string) => word.slice(0, 5);
  const here = new Set([...subjects(lines.join(' '), 200), ...subjects(topic, 20)].map(root));
  // What the person typed counts twice, so one mention is enough.
  return subjects(`${topic} ${topic} ${recording}`, 200, 2).filter((word) => here.has(root(word))).slice(0, 3).map((word) => `#${word}`);
}

interface Around {
  /** Everything that is said in the recording it is from. */
  recording?: string | undefined;
  /** What the person who makes it says it is about. */
  topic?: string;
  /** Its chapters, one line each. */
  chapters?: string;
}

/** The first line is the headline: it was chosen because it stops people. The rest is what is said, and what it is about. */
export function draftPosts({ headline, lines, shown }: Pick<Subject, 'headline' | 'lines' | 'shown'>, { recording = lines.join(' '), topic = '', chapters = '' }: Around = {}): Posts {
  const opening = end(headline.trim() || lines[0] || '');
  const said = (lines.length ? lines : shown.map(end)).filter((l) => l.split(' ').length > 3 && !opening.includes(l.replace(/[.!?]$/, '')));
  const tags = tagsFor(lines, recording, topic);
  const question = lines.findLast((l) => l.endsWith('?') && l.split(' ').length > 3) ?? 'What would you have done?';
  const post = (text: string, title = ''): PostText => ({ title, text });
  const name = cut(shorten(opening.replace(/[.]$/, ''), 12), 100);
  return {
    tiktok: post([opening, ...tags].join(' ')),
    instagram: post([opening, sentencesUpTo(said, 220), tags.join(' ')].filter(Boolean).join('\n\n')),
    youtube: post([sentencesUpTo(said, 160) || opening, chapters, tags.slice(0, 2).join(' ')].filter(Boolean).join('\n\n'), name),
    linkedin: post([opening, ...said.slice(0, 4)].join('\n\n')),
    x: post(sentencesUpTo([opening, ...said], 240)),
    facebook: post([opening, question].filter((l, i, all) => all.indexOf(l) === i).join(' ')),
    podcast: post([sentencesUpTo(said, 400) || opening, chapters].filter(Boolean).join('\n\n'), name),
  };
}

const OFFER = /[$€£¥]\s?\d|\d\s?(?:€|£|%)|\d[.,]\d\d\b|\b(?:free|save|off|sale|deal|until|ends|today|guaranteed?|refund|shipping|delivery|trial)\b/i;

/** The text beside an ad that was put together by hand. Nothing is known but what it says and shows, so nothing else is claimed. */
export function draftAd(place: PostPlace, { headline, lines, shown }: Pick<Subject, 'headline' | 'lines' | 'shown'>, brand = ''): PostText | null {
  const offers = shown.filter((t) => OFFER.test(t));
  // The first line has just been heard, and the last one asks for a tap.
  const said = lines.slice(1).filter((l) => l.split(' ').length > 3 && !asksForIt(l));
  const points = shown.filter((t) => !offers.includes(t) && t.includes(' ') && !said.some((l) => overlap(t, l) > 0.5));
  // Where nobody speaks, its headline is the reason to look.
  const reasons = [...(lines.length || !headline ? [] : [end(headline)]), ...said, ...points.map(end)];
  const bare = [...offers, ...points, headline].map((t) => t.replace(/[.]$/, '')).filter(Boolean);
  const fits = (most: number) => bare.find((t) => t.length <= most) ?? '';
  const { title = 0, most, shows = most } = place;
  if (place.id === 'snapchat') return fits(most) ? { title: brand.length <= title ? brand : '', text: fits(most) } : null;
  const closing = offers.map(end).join(' ');
  const text = most <= 100
    ? upTo([...new Set([...reasons, ...offers.map(end), end(headline)])], most)
    : [upTo(reasons, Math.min(shows, 200)) || cut(reasons[0] ?? end(headline), shows), closing].filter((part, i, all) => part.length > 1 && all.indexOf(part) === i).join('\n\n').slice(0, most);
  return text.length > 1 ? { title: title ? fits(title) : '', text } : null;
}

/** One line of a list of chapters: "1:05 The first oven". */
const CHAPTER = /^(?:\d{1,2}:)?\d{1,2}:\d\d \S/;
export const chaptersIn = (text: string): string => text.split('\n').filter((line) => CHAPTER.test(line)).join('\n');

/** The text with this list of chapters in it, where the one before stood, or else at its end. */
export function withChapters(text: string, list: string): string {
  const rows = text.split('\n');
  const at = rows.findIndex((line) => CHAPTER.test(line));
  if (at < 0) return [text.trim(), list].filter(Boolean).join('\n\n');
  return [...rows.slice(0, at), list, ...rows.slice(at).filter((line) => !CHAPTER.test(line))].join('\n').trim();
}

/** The text that goes with a video when it is posted, as the studios wrote it into the sequence, and the chapters under it. */
import { chapterList, chaptersOf, chaptersUnseen, exactFps, sequenceDuration, type Chapter, type Sequence } from '@cutroom/core';
import { plural } from '../lib/format';
import { toast } from '../state/app';

export interface Post {
  id: string;
  name: string;
  title: string;
  text: string;
}

const NAMES: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', linkedin: 'LinkedIn', x: 'X', facebook: 'Facebook', snapchat: 'Snapchat', pinterest: 'Pinterest', podcast: 'Podcast' };

export const postsOf = ({ posts = {} }: Sequence): Post[] =>
  Object.entries(posts).filter(([, post]) => post.title.trim() || post.text.trim()).map(([id, post]) => ({ id, name: NAMES[id] ?? id, title: post.title.trim(), text: post.text.trim() }));

/** All of them under each other, for one file beside the videos. */
export const printPosts = (posts: Post[]): string => posts.map((p) => [`${p.name}:`, p.title, p.text].filter(Boolean).join('\n')).join('\n\n');

/** The chapters that are in a finished file, to be copied the same way. */
export const chapterPost = (chapters: readonly Chapter[]): Post => ({ id: 'chapters', name: 'Chapters', title: '', text: chapterList(chapters) });

/** `seconds`: how long the video is. */
export function copyChapters(chapters: readonly Chapter[], seconds: number): void {
  const text = chapterList(chapters);
  void navigator.clipboard.writeText(text).then(
    () => toast(`${plural(chapters.length, 'chapter')} copied.`, { tone: 'ok', detail: `Paste them into the text under the video. ${chaptersUnseen(chapters, seconds) ?? 'YouTube makes chapters of them.'}` }),
    () => toast('Your browser did not let us copy them.', { tone: 'error', detail: text }),
  );
}

/** Those of a whole timeline. */
export const copyChaptersOf = (seq: Sequence): void => copyChapters(chaptersOf(seq), sequenceDuration(seq) / exactFps(seq.fps));

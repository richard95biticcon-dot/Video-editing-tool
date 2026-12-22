/** The text that goes with a video when it is posted, as the studios wrote it into the sequence. */
import type { Sequence } from '@cutroom/core';

export interface Post {
  id: string;
  name: string;
  title: string;
  text: string;
}

const NAMES: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', linkedin: 'LinkedIn', x: 'X', facebook: 'Facebook', snapchat: 'Snapchat', pinterest: 'Pinterest' };

export const postsOf = ({ posts = {} }: Sequence): Post[] =>
  Object.entries(posts).filter(([, post]) => post.title.trim() || post.text.trim()).map(([id, post]) => ({ id, name: NAMES[id] ?? id, title: post.title.trim(), text: post.text.trim() }));

/** All of them under each other, for one file beside the videos. */
export const printPosts = (posts: Post[]): string => posts.map((p) => [`${p.name}:`, p.title, p.text].filter(Boolean).join('\n')).join('\n\n');

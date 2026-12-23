/** Naming the makers of what was taken from elsewhere, where their licence asks for it. */
import type { Asset, Sequence } from '@cutroom/core';

export const wantsCredit = ({ rights }: Pick<Asset, 'rights'>): boolean => /\bcc[ -]by|\battribution\b/i.test(rights?.license ?? '');

/** Everything that is known about where it is from. */
export function creditOf({ name, rights }: Pick<Asset, 'name' | 'rights'>): string {
  return [name, rights?.author && `by ${rights.author}`, rights?.source && `(${rights.source}${rights.license ? `, ${rights.license}` : ''})`, rights?.url].filter(Boolean).join(' ');
}

const KIND: Record<Asset['kind'], string> = { audio: 'Sound', video: 'Video', image: 'Picture', lut: 'Colours', font: 'Font', document: 'Document' };
const kindOf = ({ kind, role }: Asset): string => (role === 'music' ? 'Music' : KIND[kind]);
const titleOf = ({ name }: Asset): string => name.replace(/\.[a-z0-9]{2,4}$/i, '');

/** What the licences want to have said, in one line for each kind. An address only helps where somebody can click on it. */
export function creditText(assets: readonly Asset[], { links }: { links: boolean }): string {
  const lines = new Map<string, string[]>();
  for (const asset of assets) {
    const { author, source, license, url } = asset.rights!;
    const line = [`${titleOf(asset)} by ${author || source}`, `${license} (edited)`, ...(links && url ? [url] : [])].join(', ');
    lines.set(kindOf(asset), [...(lines.get(kindOf(asset)) ?? []), line]);
  }
  return [...lines].map(([kind, named]) => `${kind}: ${named.join('; ')}`).join('\n');
}

const plain = (text: string): string => text.toLowerCase().replace(/\s+/g, ' ');
const written = ({ posts = {} }: Pick<Sequence, 'posts'>): [place: string, text: string][] => Object.entries(posts).flatMap(([place, { title, text }]) => (title.trim() || text.trim() ? [[place, plain(`${title} ${text}`)] as [string, string]] : []));

/** Whether its maker is named: on the picture, or in every text that is posted beside the video. */
export function isCredited({ rights }: Pick<Asset, 'rights'>, seq: Pick<Sequence, 'posts'>, onPicture: readonly string[]): boolean {
  const name = plain(rights?.author || rights?.source || '');
  if (!name) return true;
  const texts = written(seq);
  return plain(onPicture.join(' ')).includes(name) || (texts.length > 0 && texts.every(([, text]) => text.includes(name)));
}

/** The post texts that do not name everybody yet, with what is missing added below. Null when nothing has been written. */
export function creditedPosts(seq: Pick<Sequence, 'posts'>, assets: readonly Asset[]): NonNullable<Sequence['posts']> | null {
  const places = written(seq);
  if (!places.length) return null;
  return Object.fromEntries(places.flatMap(([place, said]) => {
    const missing = assets.filter(({ rights }) => !said.includes(plain(rights?.author || rights?.source || '')));
    const post = seq.posts![place]!;
    return missing.length ? [[place, { ...post, text: `${post.text.trimEnd()}\n\n${creditText(missing, { links: true })}`.trim() }]] : [];
  }));
}

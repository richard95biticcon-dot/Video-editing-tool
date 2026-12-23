/**
 * Reads the feed of a podcast: RSS, or Atom as some sites write it. It takes only what somebody needs to choose an episode and to fetch it.
 * Feeds come from strangers. They are read from front to back once, and what they declare about themselves is never carried out.
 */
import type { Episode, Feed } from '@cutroom/core';
import { plainText, tokenize, type Attributes } from './ai/html';
import { decodeText } from './sniff';

/** A daily show has this many after thirteen years. */
const MAX_EPISODES = 5000;
/** The newest can stand at the end, so more are read than are shown. */
const MOST_READ = 4 * MAX_EPISODES;
/** Pieces of text and tags. A feed of twenty thousand episodes needs less; one that is made to keep this server busy ends here. */
const MOST_PIECES = 2e6;
const MOST_OF_A_PAGE = 20_000;
/** Blogs have one for the articles and one for the comments, and the podcast comes after them. */
const MOST_FEEDS = 4;
const MAX_TITLE = 300;
const MAX_ADDRESS = 4000;
/** Less than this is not a recording: many feeds say 0 or 1 because they do not know. */
const LEAST_BYTES = 10_000;

const RECORDING = /\.(mp3|m4a|m4b|aac|wav|flac|ogg|oga|opus|mp4|m4v|mov|webm|mkv)$/i;

/** The text of a feed or page, in the letters it says it is written in. */
export function xmlText(bytes: Uint8Array): string {
  const all = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const named = /^(?:\xef\xbb\xbf)?\s*<\?xml[^>]{0,200}?encoding\s*=\s*["']([\w-]+)/i.exec(all.toString('latin1', 0, 400))?.[1];
  try {
    return named ? new TextDecoder(named).decode(all) : decodeText(all);
  } catch {
    return decodeText(all);
  }
}

export function isFeed(text: string): boolean {
  for (const token of tokenize(text)) if (token.type === 'open') return ['rss', 'feed', 'rdf:rdf'].includes(token.name);
  return false;
}

/** Where a page says its feeds are. That stands in its head, for programs that look for a podcast by its web page. */
export function feedsOn(page: string, base: string): string[] {
  const found = new Set<string>();
  let pieces = 0;
  for (const token of tokenize(page)) {
    if (++pieces > MOST_OF_A_PAGE || found.size === MOST_FEEDS) break;
    if (token.type !== 'open' || token.name !== 'link') continue;
    const [rel = '', type = '', address = ''] = ['rel', 'type', 'href'].map((name) => token.attributes.get(name)?.trim() ?? '');
    if (/\balternate\b/i.test(rel) && /^application\/(rss|atom)\+xml\b/i.test(type) && address && address.length <= MAX_ADDRESS && URL.canParse(address, base)) found.add(new URL(address, base).href);
  }
  return [...found];
}

/** Titles are often escaped twice, or have tags in them. */
const line = (text: string): string => {
  const clean = plainText(text.slice(0, 20 * MAX_TITLE).replace(/<!\[CDATA\[|\]\]>/g, '')).replace(/\n/g, ' ');
  return clean.length > MAX_TITLE ? `${clean.slice(0, MAX_TITLE - 1).replace(/[\ud800-\udbff]$/, '').trimEnd()}…` : clean;
};

/** "3723", "62:03" and "1:02:03" are the same length. */
function toSeconds(text = ''): number {
  return /^\d{1,7}(:\d{1,3}){0,2}(\.\d+)?$/.test(text.trim()) ? text.split(':').reduce((sum, part) => sum * 60 + Number(part), 0) : 0;
}

/** The file an element points at, when it is a recording that can be fetched. */
function recording(at: Attributes, base: string): Pick<Episode, 'url' | 'sizeBytes' | 'seconds'> | null {
  const address = (at.get('url') ?? at.get('href') ?? '').trim();
  if (!address || address.length > MAX_ADDRESS || !URL.canParse(address, base)) return null;
  const url = new URL(address, base);
  const type = at.get('type')?.trim() ?? '';
  // Blogs attach pictures the same way. Without a usable type the ending of the address has to tell.
  if (!/^https?:$/.test(url.protocol) || !(/^(audio|video)\//i.test(type) || (/^(application\/.*)?$/i.test(type) && RECORDING.test(url.pathname)))) return null;
  const sizeBytes = Number(at.get('length') ?? at.get('filesize'));
  const seconds = toSeconds(at.get('duration'));
  return { url: url.href, ...(sizeBytes >= LEAST_BYTES && Number.isSafeInteger(sizeBytes) ? { sizeBytes } : {}), ...(seconds ? { seconds } : {}) };
}

export function readFeed(text: string, base: string): Feed {
  const show = new Map<string, string>();
  const episodes = new Map<string, Episode>();
  let entry: { said: Map<string, string>; file: ReturnType<typeof recording> } | null = null;
  let field = '';
  let picture = false;
  let pieces = 0;
  const finish = () => {
    if (entry?.file && !episodes.has(entry.file.url)) {
      const { said, file } = entry;
      const at = Date.parse(said.get('pubdate') ?? said.get('published') ?? said.get('dc:date') ?? said.get('updated') ?? '');
      const seconds = Math.round(toSeconds(said.get('itunes:duration'))) || file.seconds;
      episodes.set(file.url, { title: line(said.get('title') ?? said.get('itunes:title') ?? '') || 'Episode without a title', ...file, ...(Number.isFinite(at) ? { at } : {}), ...(seconds ? { seconds } : {}) });
    }
    entry = null;
  };
  for (const token of tokenize(text)) {
    if (++pieces > MOST_PIECES || episodes.size === MOST_READ) break;
    if (token.type === 'text') {
      // The picture of a show has a title as well.
      const said = entry ? entry.said : picture ? null : show;
      if (field && said && !said.has(field) && token.text.trim()) said.set(field, token.text);
      continue;
    }
    const { name } = token;
    const at = token.type === 'open' ? token.attributes : null;
    field = token.type === 'open' && !token.closed ? name : '';
    if (name === 'image') picture = field !== '';
    else if (name === 'item' || name === 'entry') {
      finish();
      if (at) entry = { said: new Map(), file: null };
    } else if (entry && at && (name === 'enclosure' || name === 'media:content' || (name === 'link' && at.get('rel') === 'enclosure'))) entry.file ??= recording(at, base);
  }
  finish();
  const found = [...episodes.values()];
  if (found.every((e) => e.at !== undefined)) found.sort((a, b) => b.at! - a.at!);
  return { title: line(show.get('title') ?? '') || new URL(base).hostname, episodes: found.slice(0, MAX_EPISODES) };
}

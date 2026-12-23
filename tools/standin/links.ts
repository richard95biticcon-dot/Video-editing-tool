/**
 * What the addresses lead to that are pasted into the stand-in: the podcast of a made-up shop, pages, and files. The code of the real server
 * follows them, so that a folder or a site without downloads is refused in the same words.
 */
import type { Feed } from '../../packages/core/src/index';
import { ServerError } from '../../apps/server/src/contracts';
import { openLink } from '../../apps/server/src/sharing';

const TALKS = [
  'Why your eggs stick, and what a pan can do about it', 'Carbon steel or cast iron: an honest hour', 'The baker who weighs everything', 'What restaurants know about heat',
  'A listener ruined her pan. We fixed it on air, with a knife maker, a chemist and a very patient neighbour who had never cooked before', 'Knives & how to keep them', 'Two chefs argue about butter', 'Seasoning without the myths',
];
const DAY = 86_400_000;
const EPISODES = 212;

const episode = (i: number): string => {
  const [number, minutes] = [EPISODES - i, 31 + ((i * 17) % 47)];
  const length = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${String((i * 13) % 60).padStart(2, '0')}`;
  return `<item><title><![CDATA[${number}: ${TALKS[i % TALKS.length]}]]></title><pubDate>${new Date(Date.now() - (i * 7 + 2) * DAY).toUTCString()}</pubDate><itunes:duration>${length}</itunes:duration><enclosure url="https://cdn.halden.example/hour/${number}.mp3" length="${minutes * 960_000}" type="audio/mpeg"/></item>`;
};
const podcast = (): string => `<?xml version="1.0"?><rss><channel><title>The Halden Hour</title>${Array.from({ length: EPISODES }, (_, i) => episode(i)).join('')}</channel></rss>`;

const show = '<!doctype html><title>The Halden Hour</title><link rel="alternate" type="application/rss+xml" href="https://feeds.halden.example/feed">';

/** Every address with an ending is a file, "feed" is the podcast, "show" the page about it, "gone" is nothing, and the rest are other pages. */
async function request(url: string): Promise<Awaited<ReturnType<Parameters<typeof openLink>[1]>>> {
  if (url.includes('gone')) throw new ServerError('not_found', 'There is no file at that address.', 'Check the link. It may have expired.', 404);
  const { hostname, pathname } = new URL(url);
  const [type, text] = hostname === 'itunes.apple.com' ? ['text/javascript', JSON.stringify({ results: [{ feedUrl: 'https://feeds.halden.example/feed' }] })]
    : /feed|rss/.test(pathname) ? ['application/rss+xml', podcast()]
    : /\.\w{3,4}$/.test(pathname) || /^(drive\.google|api\.onedrive)\.com$/.test(hostname) ? ['application/octet-stream', ''] : ['text/html', pathname === '/show' ? show : '<html>A page'];
  const bytes = Buffer.from(text!);
  return { url, status: 200, headers: new Headers({ 'content-type': type! }), body: (async function* () { yield bytes; })(), bytes: async () => bytes };
}

export async function follow(typed: string): Promise<{ feed: Feed } | { sound: boolean } | { refused: ServerError }> {
  try {
    const found = await openLink(typed, request);
    return 'feed' in found ? found : { sound: /\.(mp3|m4a|wav)$/i.test(new URL(found.url).pathname) };
  } catch (error) {
    if (error instanceof ServerError) return { refused: error };
    throw error;
  }
}

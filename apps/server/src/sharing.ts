/**
 * What people paste is seldom the address of a file. It is what "Copy link" gave them, and that leads to a page about the file. Where the
 * maker of a service says how to get from there to the file, that is done here. Everywhere else the answer is what the link is and what to do
 * instead. Nothing here opens a connection: that is left to the fetcher that was given, with all its rules.
 */
import type { Feed } from '@cutroom/core';
import { ServerError, type SafeFetch } from './contracts';
import { feedsOn, isFeed, readFeed, xmlText } from './feed';

type Response = Awaited<ReturnType<SafeFetch>>;

export interface FileLink {
  /** What to ask for the file. */
  url: string;
  /** Whose sharing link it was. The address of a file itself has none. */
  service?: 'Google Drive' | 'Dropbox' | 'OneDrive' | 'Apple Podcasts';
}

/** Enough for the show notes of thousands of episodes. */
const MAX_TEXT = 24 << 20;
const READ_MS = 60_000;
/** From a short link to a sharing link, to the entry of a podcast, to its feed. */
const MAX_STEPS = 4;

const BY_HAND = 'Open the link in your browser, download the file there, and drop it here.';
const refuse = (message: string, hint: string): ServerError => new ServerError('unsupported', message, hint, 415);

// ---------------------------------------------------------------------------------------------------------------------
// Services that allow no downloads, or have none

const NOT_YOURS = 'If it is not, ask its maker for the file, and for permission to use it.';
const YOURS = `If it is yours, use the file you put up there. ${NOT_YOURS}`;
const ON_THE_PAGE = 'If its owner allows it, there is a download button on the page. Otherwise ask its maker for the file.';
const CLOSED: [name: string, address: RegExp, hint?: string][] = [
  ['YouTube', /^((www|m|music|studio)\.)?youtube(-nocookie)?\.com\/|^youtu\.be\//, `If the video is yours, YouTube Studio has it: Content, the three dots beside the video, Download. ${NOT_YOURS}`],
  ['Vimeo', /^(www\.)?vimeo\.com\/|^player\.vimeo\.com\/video\//, ON_THE_PAGE],
  ['SoundCloud', /^((www|m|on)\.)?soundcloud\.com\//, ON_THE_PAGE],
  ['Spotify', /^open\.spotify\.com\/|^spotify\.link\//, 'For a podcast, paste its page on Apple Podcasts, its own web page or the address of its feed (RSS) instead.'],
  ['TikTok', /^((www|m|vm|vt)\.)?tiktok\.com\//],
  ['Instagram', /^(www\.)?instagram\.com\//],
  ['Facebook', /^((www|m|web)\.)?facebook\.com\/|^fb\.watch\//],
  ['X', /^((www|mobile)\.)?(x|twitter)\.com\//],
  ['Twitch', /^((www|m|clips)\.)?twitch\.tv\//],
];

const PAGES: [name: string, address: RegExp][] = [
  ['Google Photos', /^photos\.(google\.com|app\.goo\.gl)\//],
  ['iCloud', /^(www|share|photos)\.icloud\.com\//],
  ['WeTransfer', /^([\w-]+\.)?wetransfer\.com\/|^we\.tl\//],
  ['MEGA', /^(www\.)?mega\.(nz|io)\//],
  ['SharePoint', /^[\w-]+\.sharepoint\.com\//],
];

const folder = (service: string, hint = 'Paste the link of each file you need. Or download the folder, unpack it, and drop it here.'): ServerError => refuse(`That is a folder on ${service}, not one file.`, hint);
const own = (service: string): ServerError =>
  refuse(`That address shows your own ${service}, and only you can open it.`, 'Choose "Share" and then "Copy link" at the file itself, and paste that.');
const keptBack = (): ServerError => refuse('OneDrive did not give this file out.', BY_HAND);

// ---------------------------------------------------------------------------------------------------------------------
// From the link to the file

/** In the form of the "webContentLink" that Google gives every file for fetching it with a browser. It holds for files that are shared with everybody. */
function onDrive(url: URL): FileLink | null {
  const { pathname: path, searchParams: query } = url;
  if (/^\/(a\/[^/]+\/)?(document|spreadsheets|presentation|forms|drawings|videos)\//.test(path)) throw refuse('That is a document of Google, not a video, sound or picture.', 'Open it, save what you need with File and then Download, and drop it here.');
  if (/\/folders\/|^\/(embedded)?folderview/.test(path)) throw folder('Google Drive');
  const id = /\/file\/(?:u\/\d+\/)?d\/([\w-]{10,200})(?:\/|$)/.exec(path)?.[1] ?? (/^\/(a\/[^/]+\/)?(open|uc)$/.test(path) ? /^[\w-]{10,200}$/.exec(query.get('id') ?? '')?.[0] : null);
  if (!id) {
    if (/^\/(drive(\/.*)?)?$/.test(path)) throw own('Google Drive');
    return null;
  }
  const key = query.get('resourcekey');
  return { service: 'Google Drive', url: `https://drive.google.com/uc?${new URLSearchParams({ export: 'download', id, ...(key ? { resourcekey: key } : {}) })}` };
}

/** "dl=1" is Dropbox's own way of asking for the file instead of the page. */
function onDropbox(url: URL): FileLink | null {
  if (/^\/(sh|scl\/fo)\//.test(url.pathname)) throw folder('Dropbox');
  if (/^\/(home|work|personal|h|preview)(\/|$)|^\/$/.test(url.pathname)) throw own('Dropbox');
  if (!/^\/(s|scl\/fi)\//.test(url.pathname)) return null;
  url.searchParams.delete('raw');
  url.searchParams.set('dl', '1');
  return { service: 'Dropbox', url: url.href };
}

/** Microsoft takes the whole link, written in letters that fit into an address. It says so itself in the description of its "shares". */
function onOneDrive(url: URL): FileLink | null {
  if (url.hostname === '1drv.ms' ? /^\/f\//.test(url.pathname) : url.searchParams.get('ithint')?.startsWith('folder')) throw folder('OneDrive');
  if (url.hostname !== '1drv.ms' && !/id=/i.test(url.search)) throw own('OneDrive');
  return { service: 'OneDrive', url: `https://api.onedrive.com/v1.0/shares/u!${Buffer.from(url.href).toString('base64url')}/root/content` };
}

/** The address to ask for the file behind a link. Throws when it is known that there is none, with what to do instead. */
export function fileLink(typed: string): FileLink {
  const address = typed.trim().replace(/^(feed|pcast|itpc|podcasts?):\/\//i, 'https://');
  if (!URL.canParse(address)) return { url: address };
  const url = new URL(address);
  if (!/^https?:$/.test(url.protocol)) return { url: address };
  const place = `${url.hostname}${url.pathname}`;
  for (const [name, known, hint = YOURS] of CLOSED) if (known.test(place)) throw refuse(`${name} does not let other programs download from it.`, hint);
  if (/^[\w-]+\.sharepoint\.com\/:f:\//.test(place)) throw folder('SharePoint', 'Download it, unpack it, and drop it here.');
  for (const [name, known] of PAGES) if (known.test(place)) throw refuse(`${name} shows a page, and does not give out the file itself.`, BY_HAND);
  const link =
    /^(drive|docs)\.google\.com$/.test(url.hostname) ? onDrive(url)
    // Where a browser fetches it from, once somebody has agreed to a file that is too large to be checked.
    : url.hostname === 'drive.usercontent.google.com' ? { service: 'Google Drive' as const, url: address }
    : /^((www|m)\.)?dropbox\.com$/.test(url.hostname) ? onDropbox(url)
    : /^(1drv\.ms|onedrive\.live\.com)$/.test(url.hostname) ? onOneDrive(url)
    : null;
  if (link) return link;
  const show = /^(podcasts|itunes)\.apple\.com$/.test(url.hostname) && /\/podcast\/.*?\bid(\d{1,20})\b/.exec(url.pathname)?.[1];
  // Apple's own register of podcasts says where the feed of each one is.
  return show ? { service: 'Apple Podcasts', url: `https://itunes.apple.com/lookup?id=${show}` } : { url: address };
}

/** Why a page came instead of the file. */
function whyAPage({ service }: FileLink, from: string, page: string): ServerError {
  const { hostname } = new URL(from);
  if (service === 'Google Drive') {
    // The page that asks first has a form for it, in whatever language it speaks.
    if (/id="?download-form|name="?confirm\b/.test(page)) return refuse('Google cannot check a file this large for viruses, and asks you first.', 'Open the link in your browser, choose "Download anyway", and drop the file here.');
    if (/quota exceeded|too many users/i.test(page)) return refuse('Google Drive holds this file back for now, because too many people have downloaded it.', 'Try again tomorrow, or ask for the file in another way.');
    return refuse(hostname === 'accounts.google.com' ? 'This file on Google Drive is not shared with everybody.' : 'Google Drive shows a page instead of the file. It may not be shared with everybody.', 'Choose "Share" there and set it to "Anyone with the link", then add it again. Or download it and drop it here.');
  }
  if (service === 'OneDrive') return keptBack();
  if (service === 'Dropbox') return refuse('Dropbox shows a page instead of the file. The link may ask for a password or a sign-in, or it has ended.', BY_HAND);
  if (/^(accounts\.google|login\.(live|microsoftonline))\.com$/.test(hostname)) return refuse('That address asks for a sign-in, so it cannot be fetched from here.', BY_HAND);
  return refuse('That address is a web page, not a media file.', 'Copy the address of the picture or video itself, or download it in your browser and drop it here.');
}

// ---------------------------------------------------------------------------------------------------------------------

const typeOf = ({ headers }: Response): string => headers.get('content-type')?.split(';')[0]!.trim().toLowerCase() ?? '';
const isText = (type: string, url: string): boolean => !/^(image|audio|video)\//.test(type) && (/html|xml/.test(type) || /\.(rss|xml)$|\/(rss|feed)\/?$/i.test(new URL(url).pathname));

async function textOf({ body }: Response): Promise<string> {
  const chunks: Uint8Array[] = [];
  const end = Date.now() + READ_MS;
  let size = 0;
  for await (const chunk of body) {
    chunks.push(chunk);
    size += chunk.length;
    if (size > MAX_TEXT || Date.now() > end) throw refuse('That address is a page or a feed that is too large to be read here.', BY_HAND);
  }
  return xmlText(Buffer.concat(chunks));
}

function feedOnApple(answer: string): FileLink {
  let feedUrl: unknown;
  try {
    feedUrl = (JSON.parse(answer) as { results?: { feedUrl?: unknown }[] }).results?.[0]?.feedUrl;
  } catch {
    // Handled like an answer without a feed.
  }
  if (typeof feedUrl !== 'string') throw refuse('Apple Podcasts does not say where the feed of this podcast is.', 'Paste the address of the feed (RSS). It is often on the podcast\'s own site.');
  return { url: feedUrl };
}

async function ask({ url, service }: FileLink, request: (url: string) => Promise<Response>): Promise<Response> {
  try {
    return await request(url);
  } catch (error) {
    // Microsoft refuses many links that open well in a browser.
    throw service === 'OneDrive' && error instanceof ServerError && ['unsupported', 'not_found'].includes(error.code) ? keptBack() : error;
  }
}

/** Where a page leads, when that is known: a short link can end at a sharing link, and an entry in the register at its feed. */
function onward({ service }: FileLink, from: string, page: string): FileLink | null {
  if (service === 'Apple Podcasts') return feedOnApple(page);
  const next = service ? null : fileLink(from);
  return next?.service ? next : null;
}

/** The podcast a page is about. A feed without recordings belongs to a blog, and one that cannot be had changes nothing: it stays a page. */
async function podcastOn(page: string, from: string, request: (url: string) => Promise<Response>): Promise<Feed | null> {
  for (const url of feedsOn(page, from)) {
    try {
      const answer = await request(url);
      const text = await textOf(answer);
      const feed = isFeed(text) ? readFeed(text, answer.url) : null;
      if (feed?.episodes.length) return feed;
    } catch (error) {
      if (!(error instanceof ServerError)) throw error;
    }
  }
  return null;
}

/**
 * Follows a link to the file it stands for, or to the episodes when it is the feed of a podcast or a page that names one. `request` opens an address and throws when it
 * is refused. The `url` that comes back is the one that keeps: where it led to is often good for a few hours only.
 */
export async function openLink(typed: string, request: (url: string) => Promise<Response>): Promise<{ file: Response; type: string; url: string } | { feed: Feed }> {
  let link = fileLink(typed);
  for (let step = 1; ; step++) {
    const answer = await ask(link, request);
    const type = typeOf(answer);
    if (link.service !== 'Apple Podcasts' && !isText(type, answer.url)) return { file: answer, type, url: link.url };
    const text = await textOf(answer);
    if (isFeed(text)) {
      const feed = readFeed(text, answer.url);
      if (feed.episodes.length) return { feed };
      throw refuse(`The feed "${feed.title}" has no recordings in it.`, 'It may be the feed of a blog. Look for the feed of the podcast itself.');
    }
    const next = step < MAX_STEPS ? onward(link, answer.url, text) : null;
    if (!next) {
      const feed = link.service ? null : await podcastOn(text, answer.url, request);
      if (feed) return { feed };
      throw whyAPage(link, answer.url, text);
    }
    link = next;
  }
}

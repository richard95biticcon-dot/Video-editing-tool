/**
 * The sheet of an ad account as the pattern for new ads: which column is what, and what the new rows say. No column is made up, because an account takes
 * a sheet only with the names it wrote itself. Nothing here touches the window.
 */
import type { PostPlace } from '../kit';
import { renamed } from './leads';

export type Part = 'name' | 'video' | 'title' | 'text' | 'link';

/** What the columns are called in Meta, TikTok, Google and others, in small letters. The first that is there counts. */
const CALLED: Record<Part, string[]> = {
  name: ['ad name', 'ads name', 'name of the ad', 'name'],
  video: ['video file name', 'video name', 'video file', 'video', 'creative file name', 'media file name', 'file name'],
  title: ['title', 'headline', 'ad title', 'ad headline', 'long headline', 'headline 1', 'long headline 1'],
  text: ['body', 'primary text', 'text', 'ad text', 'ad copy', 'introductory text', 'intro text', 'message', 'caption', 'description', 'description 1', 'description line 1'],
  link: ['link', 'website url', 'final url', 'url', 'landing page url', 'landing page', 'destination url', 'destination link', 'web url', 'click url'],
};
export const PARTS = Object.keys(CALLED) as Part[];

/** What only the old ad has: its number, its video, the picture and the address of its preview. */
const OWN = [/^(?:ad|creative|post|story|object story|pin|asset|material|media) ids?$/, /^(?:video|image|picture|thumbnail|cover)\b.*\b(?:ids?|hash|urls?|links?)$/, /\bpreview link$/, /^permalink$/];
const ABOVE = /^(campaign|ad ?set|ad ?group|ad ?squad) (id|name)$/;
const STATUS = /^(?:ad(?: run| operation)? )?status$/;
/** Whose sheet it is, by the words that only one of them has. By the key of the texts for that place. */
const WHOSE: [place: string, column: RegExp][] = [
  ['facebook', /^(?:ad ?set|instagram|facebook)\b/], ['snapchat', /^ad ?squad\b/], ['linkedin', /^(?:campaign group|introductory text)\b/], ['pinterest', /\bpin\b/],
  ['youtube', /^(?:final url|long headline|ad group type)\b/], ['tiktok', /^(?:ad ?group|tiktok|identity)\b/],
];
/** What a table with results has and a sheet for making ads does not. */
const RESULTS = /^(?:impressions|impr|amount spent|results|reach|cost per .*|clicks|cpm|ctr|cost|conversions)\b/;

const plain = (name = ''): string => name.replace(/\([^)]*\)/g, ' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const find = (names: readonly string[], wanted: (name: string) => boolean): number | null => {
  const at = names.findIndex(wanted);
  return at < 0 ? null : at;
};

export interface Pattern {
  /** The columns, with the names as they stand there. */
  columns: string[];
  /** How many rows from the top stay: the names, and what explains them below. */
  keep: number;
  /** The rows that hold an ad. */
  ads: number[];
  parts: Record<Part, number | null>;
  /** Columns that only make sense for the ad they stand beside. */
  own: number[];
  campaign: { id: number | null; name: number | null };
  /** One level below: an ad set, or an ad group. `word` is what this account calls it. */
  group: { id: number | null; name: number | null; word: string };
  status: number | null;
  place: string;
}

/** The second row of a blank template explains the columns, and the account wants to see it again. */
function explains(row: readonly string[]): boolean {
  const cells = row.filter(Boolean);
  const sentences = cells.filter((cell) => (cell.length > 24 && cell.includes(' ')) || /^(?:required|optional)\b/i.test(cell));
  return cells.length > 2 && sentences.length > cells.length / 2;
}

const knownIn = (row: readonly string[]): number => new Set(row.map(plain).filter((name) => ABOVE.test(name) || PARTS.some((part) => part !== 'link' && CALLED[part].includes(name)))).size;

/** Reads what the sheet is. Throws a sentence for the person when it cannot be a pattern for ads. */
export function patternOf(rows: readonly (readonly string[])[]): Pattern {
  // Some templates begin with a line about themselves.
  const head = rows.slice(0, 6).reduce((best, row, i) => (knownIn(row) > knownIn(rows[best]!) ? i : best), 0);
  const columns = [...(rows[head] ?? [])];
  const names = columns.map(plain);
  const parts = Object.fromEntries(PARTS.map((part) => [part, CALLED[part].map((called) => find(names, (n) => n === called)).find((at) => at !== null) ?? null])) as Pattern['parts'];
  if (parts.name === null && parts.video === null) throw new Error('None of its columns is the name or the video of an ad.');
  if (parts.video === null && parts.text === null && names.filter((n) => RESULTS.test(n)).length > 1) throw new Error('That is the table with the results of your ads. It takes the one that ads are made from.');
  let keep = head + 1;
  while (rows[keep] && explains(rows[keep]!)) keep++;
  const above = (word: RegExp, which: string) => find(names, (n) => word.test(n) && ABOVE.exec(n)?.[2] === which);
  const group = { id: above(/^ad ?(?:set|group|squad)/, 'id'), name: above(/^ad ?(?:set|group|squad)/, 'name') };
  const filled = [parts.name, parts.video, parts.text].filter((at) => at !== null);
  return {
    columns, keep, parts, group: { ...group, word: columns[group.name ?? group.id ?? -1]?.replace(/\s+(?:id|name)$/i, '').toLowerCase() ?? 'ad set' },
    ads: rows.flatMap((row, i) => (i >= keep && filled.some((at) => row[at]) ? [i] : [])),
    own: names.flatMap((n, i) => (OWN.some((is) => is.test(n)) ? [i] : [])),
    campaign: { id: above(/^campaign/, 'id'), name: above(/^campaign/, 'name') },
    status: find(names, (n) => n === 'ad status') ?? find(names, (n) => STATUS.test(n)),
    place: WHOSE.find(([, column]) => names.some((n) => column.test(n)))?.[0] ?? 'facebook',
  };
}

/** The ad whose row is copied: the first with a video, because one with a picture is set up differently. */
export const likeFirst = ({ ads, parts }: Pattern, rows: readonly (readonly string[])[]): number | null => ads.find((i) => parts.video !== null && rows[i]![parts.video]) ?? ads[0] ?? null;

/** "PAUSED" for "ACTIVE", in the letters the account uses. Null for any other word: what stops an ad there is not known. */
export function pausedFor(status = ''): string | null {
  if (!/^(?:active|enabled)$/i.test(status)) return null;
  return status === status.toUpperCase() ? 'PAUSED' : status === status.toLowerCase() ? 'paused' : 'Paused';
}

/** Where the new ads go: beside the one they are made like, or into something new that the account sets up the same way. */
export type Into = 'same' | 'group' | 'campaign';

export interface NewAd {
  name: string;
  /** The file as it was exported. */
  video: string;
  title: string;
  text: string;
}

export interface How {
  into: Into;
  /** The names of what is new. */
  campaign: string;
  group: string;
  paused: boolean;
  /** Where people land. Empty: where the ad leads that is copied. */
  link: string;
}

/** The name of the ad that is copied. A name as short as "H1" stands in anything, so nothing is looked for then. */
const oldName = ({ parts }: Pattern, like: readonly string[] | null): string => (parts.name !== null && plain(like?.[parts.name]).length > 4 ? like![parts.name]! : '');

/**
 * Puts the new name where the tags that count visits hold the old one, written in the same way: "halden+h1" becomes "halden+h2". Of an address only what
 * stands behind its "?" counts, because the rest is a page that exists. Null when it is not in there.
 */
export function retagged(cell: string, old: string, name: string): string | null {
  const from = /^https?:/i.test(cell) ? cell.indexOf('?') + 1 || cell.length : 0;
  const words = old.match(/[\p{L}\p{N}]+/gu);
  if (!words || !/^\S*=\S*$/.test(cell.slice(from))) return null;
  const there = new RegExp(`(?<=^|[^\\p{L}\\p{N}]|%[\\da-f]{2})${words.map((w) => `(?:${w}|${encodeURIComponent(w)})`).join('((?:%[\\da-f]{2}|[^\\p{L}\\p{N}&=])+)')}(?![\\p{L}\\p{N}])`, 'giu');
  const tags = cell.slice(from).replace(there, (was: string, joint: unknown) => {
    const next = was === was.toLowerCase() && old !== old.toLowerCase() ? name.toLowerCase() : name;
    return encodeURIComponent(next).replaceAll('%20', words.length > 1 && /^[+_-]$/.test(String(joint)) ? String(joint) : '%20');
  });
  return tags === cell.slice(from) ? null : cell.slice(0, from) + tags;
}

/** What each new row says that differs from the row it is a copy of. A text that is missing stays the one of the pattern. */
export function newRows(pattern: Pattern, like: readonly string[] | null, { into, link, paused, ...names }: How, ads: readonly NewAd[]): Map<number, string>[] {
  const { parts, own, campaign, group, status } = pattern;
  const ending = !like || parts.video === null || !like[parts.video] || /\.\w{2,4}$/.test(like[parts.video]!);
  const stop = status !== null && paused ? pausedFor(like?.[status]) : null;
  const old = oldName(pattern, like);
  const led = (parts.link !== null && like?.[parts.link]) || '';
  return ads.map((ad) => {
    const cells = new Map<number, string>();
    const put = (column: number | null, text: string) => void (column !== null && cells.set(column, text));
    for (const [column, cell] of like?.entries() ?? []) {
      const text = (old && retagged(cell, old, ad.name)) || (link && renamed(cell, led, link));
      if (text) put(column, text);
    }
    for (const column of own) if (like?.[column]) put(column, '');
    if (into !== 'same') {
      put(group.id, '');
      put(group.name, names.group);
    }
    if (into === 'campaign') {
      put(campaign.id, '');
      put(campaign.name, names.campaign);
    }
    if (stop) put(status, stop);
    if (link && link !== led) put(parts.link, (old && retagged(link, old, ad.name)) || link);
    if (ad.title) put(parts.title, ad.title);
    if (ad.text) put(parts.text, ad.text);
    put(parts.name, ad.name);
    // Some accounts list videos without the ending of their files.
    put(parts.video, ending ? ad.video : ad.video.replace(/\.\w{2,4}$/, ''));
    return cells;
  });
}

/** Other columns in which the old ad is named: those where each new row says the name of its own ad, and those that a person has to look at. */
export function naming(pattern: Pattern, like: readonly string[] | null): { changed: string[]; left: string[] } {
  const { columns, parts, own } = pattern;
  const name = oldName(pattern, like);
  const named = name ? columns.flatMap((_, i) => (i !== parts.name && i !== parts.video && !own.includes(i) && ` ${plain(unescaped(like![i]))} `.includes(` ${plain(name)} `) ? [i] : [])) : [];
  const changes = (i: number) => retagged(like![i]!, name, 'another') !== null;
  return { changed: named.filter(changes).map((i) => columns[i]!), left: named.filter((i) => !changes(i)).map((i) => columns[i]!) };
}

const WORDS = /\b(?:body|title|headline|description|subtitle|text)s?(?: \d+)?$/;
/** Columns in which the new ads keep words of the old one that people read, such as "Free returns" below the headline. */
export const keptWords = ({ columns, parts }: Pattern, like: readonly string[] | null): { column: string; words: string }[] =>
  columns.flatMap((column, i) => (like?.[i]?.trim() && WORDS.test(plain(column)) && !Object.values(parts).includes(i) ? [{ column, words: like[i]!.trim() }] : []));

/** "Winter%20H1" and "Winter+H1" as they were typed. */
function unescaped(text = ''): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** What the account cuts off or refuses in this ad. */
export function tooLong({ title, text }: Pick<NewAd, 'title' | 'text'>, place: PostPlace | undefined): string[] {
  const { title: most, fields } = place ?? {};
  return [
    most && title.length > most && `${fields?.title ?? 'Title'} is ${title.length - most} letters longer than the ${most} there is room for`,
    place && text.length > place.most && `${fields?.text ?? 'Text'} is ${text.length - place.most} letters longer than the ${place.most} there is room for`,
  ].filter((said) => typeof said === 'string');
}

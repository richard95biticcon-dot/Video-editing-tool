/**
 * The papers of a client's folder, each read for what it is: the brief says what the ads are about, the brand guide how they look, the price list what it
 * costs. What an export of the ad account or a list of corrections says is about ads and not about the product, so nothing is taken from those.
 */
import { LESSON_LENGTH, type FontFamily } from '@cutroom/core';
import { lookOf, type GuideLook } from '../../../brandkit/guide';
import type { ShopBrand } from '../../../brandkit/shop';
import type { Block, Written } from '../../../lib/docs';
import { headAt } from '../../../lib/table';
import { readBrief, rulesOf, type FoundRule } from './brief';
import { factsFrom, SINGLE, type FoundFact, type FoundPeople } from './found';
import { hostOf, quotesIn, readPage } from './page';
import { asPrice, countWords, lower, sameLine, upper } from './wording';

export type PaperKind = 'brief' | 'guide' | 'prices' | 'account' | 'notes' | 'other';
export interface Paper {
  name: string;
  written: Pick<Written, 'text' | 'blocks'>;
}
type Rows = readonly (readonly string[])[];

const tablesIn = (blocks: readonly Block[]): Rows[] => blocks.flatMap((b) => (b.type === 'table' ? [b.rows] : []));
const stemOf = (name: string): string => name.replace(/\.\w{2,8}$/, '');

const GUIDE = /[\s_-]*\b(?:brand(?:ing)?|style|corporate|ci|visual identity)[\s_-]*(?:guide(?:line)?s?|book|manual|identity|design|sheet)\b.*$/i;
const ACCOUNT = /^(?:campaign|ad ?set|ad ?group|ad ?squad)(?: (?:name|id|status|objective|run status))?$|^(?:ad (?:name|id|status)|creative type|buying type)$/i;
/** "Ad B", "in all ads", "at 0:07": whoever writes so has seen the videos. */
const SEEN = /\b(?:ad|video|clip|version|cut|hook|spot)s? (?:[a-h]|\d{1,2})\b|\b(?:all|both|every|first|second|third|last) (?:ads?|videos?|clips?|versions?|cuts?|spots?)\b|\b\d{1,2}:[0-5]\d\b/i;
const CHANGE = /\b(?:please|can (?:you|we|it)|could|should|would|instead|typo|too (?:long|short|loud|quiet|fast|slow|small|big|large|dark|bright)|a bit|remove|replace|change|shorter|longer|larger|bigger|smaller|louder|quieter)\b/i;

export function kindOf({ name, written: { blocks, text } }: Paper): PaperKind {
  const tables = tablesIn(blocks);
  if (tables.some((rows) => rows.slice(0, 6).some((row) => row.filter((cell) => ACCOUNT.test(cell.trim())).length > 2))) return 'account';
  if (GUIDE.test(stemOf(name)) || GUIDE.test(text.split('\n').find((line) => line.trim() && !line.startsWith('[')) ?? '')) return 'guide';
  if (readBrief(blocks, name)) return 'brief';
  if (tables.some((rows) => pricesIn(rows))) return 'prices';
  const lines = text.split(/\n|(?<=[.!?])\s+(?=\p{Lu})/u);
  return lines.filter((line) => SEEN.test(line)).length > 1 && lines.filter((line) => CHANGE.test(line)).length > 1 ? 'notes' : 'other';
}

/** What something cost before, or costs the shop, is not what it costs. */
const OTHER_PRICE = /\b(?:old|before|was|previous|wholesale|purchase|net|cost)\b/i;
const NUMBER = /^\d+(?:[.,]\d{2})?$/;
const valueOf = (price: string): number => Number(price.replace(/[^\d.,]/g, '').replace(/,(?=\d{2}$)/, '.').replace(/,/g, ''));

/** What a table asks for its things, as one line: "From $3.49 per can, from $12.90 per pack of 4". Null when it is no price list. */
export function pricesIn(rows: Rows): string | null {
  const [head = [], ...body] = rows.slice(headAt(rows));
  const found = head.flatMap((name, i) => {
    if (!/\b(?:prices?|rrp|msrp)\b/i.test(name) || OTHER_PRICE.test(name)) return [];
    const currency = /[$€£¥]|\b(?:USD|EUR|GBP|CHF)\b/.exec(name)?.[0] ?? '';
    const amounts = body.flatMap((row) => {
      const cell = (row[i] ?? '').trim();
      return asPrice(cell) ?? asPrice(/^[$€£¥]/.test(currency) ? `${currency}${cell}` : `${cell} ${currency}`) ?? (NUMBER.test(cell) ? [cell] : []);
    });
    if (!amounts.length || amounts.length < body.length / 2) return [];
    const lowest = amounts.reduce((a, b) => (valueOf(b) < valueOf(a) ? b : a));
    const unit = name.replace(/\([^)]*\)|[$€£¥]|\b(?:retail|prices?|rrp|msrp|in|per|for|an?|the|USD|EUR|GBP|CHF)\b/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    return [`${amounts.some((a) => valueOf(a) !== valueOf(lowest)) ? 'from ' : ''}${lowest}${unit ? ` per ${unit}` : ''}`];
  });
  return found.length ? upper(found.join(', ')) : null;
}

/** The shop that all links of a table lead to. */
function shopIn(rows: Rows): string {
  const hosts = new Set(rows.flat().filter((cell) => /^https?:\/\/\S+$/i.test(cell.trim())).map((cell) => hostOf(cell.trim())));
  return hosts.size === 1 ? [...hosts][0]! : '';
}

/** What the export window puts in place of each blank. The first that fits counts. */
const BLANKS: [RegExp, string][] = [
  [/\b(?:format|ratio|aspect|shape|placement)/i, 'shape'], [/\b(?:size|dimensions?|resolution|pixels?)\b/i, 'size'], [/\b(?:date|yy\w*|dd\w*)\b/i, 'date'], [/^(?:number|nr|no|#|n+|x+)$/i, 'number'],
  [/\b(?:campaign|client|project|brand)\b/i, 'project'], [/\b(?:ad|name|title|concept|hook|video|clip|variant)\b/i, 'sequence'],
];
/** "File names: BRSK_JAN_<ad>_<format>_v1" as a pattern for the export window. Null when there is none, or none that tells the videos apart. */
export function namesIn(text: string): string | null {
  const [, wanted] = /\b(?:file ?names?|naming(?: convention)?|name the files?)\b[^\n<[{]{0,60}?([\w.-]*(?:[<[{][^>\]}\n]{1,30}[>\]}][\w.-]*)+)/i.exec(text) ?? [];
  const pattern = wanted?.replace(/[<[{]([^>\]}]+)[>\]}]/g, (_, blank: string) => { const part = BLANKS.find(([names]) => names.test(blank))?.[1]; return part ? `{${part}}` : blank.trim(); }).replace(/\.+$/, '').replace(/\.(?:mp4|mov)$/i, '');
  return pattern?.includes('{sequence}') ? pattern : null;
}

/** "One ad per flavour (3)" says what to make and is nothing that anybody hears or reads. */
const TASK = /\b(?:ads?|videos?|clips?|versions?)\b.*\b(?:per|each|for)\b|\(\d+\)/i;

export interface PapersRead {
  papers: { name: string; as: PaperKind }[];
  facts: FoundFact[];
  people: FoundPeople[];
  rules: FoundRule[];
  shop: ShopBrand | null;
}

const rule = (about: FoundRule['about'], text: string): FoundRule => ({ id: `${about}:${sameLine(text)}`, about, text, on: true });

/** What each colour is for has no place in the brand kit but as a rule. */
function colourRule({ swatches }: GuideLook): FoundRule[] {
  const named = swatches.filter((s) => s.name && s.use).map((s) => `${s.name} for ${lower(s.use)}`);
  const text = `Colours: ${named.join('; ')}.`;
  return named.length > 1 && text.length <= LESSON_LENGTH ? [rule('rule', text)] : [];
}

/** The guide's look with the name and the address that the other papers know. */
function brandOf(look: GuideLook | null, name: string, website: string): ShopBrand | null {
  const { colors, headingFont, headingWeight, bodyFont, instead = null, captions } = look ?? {};
  const kit: ShopBrand['kit'] = { ...(name ? { name } : {}), ...(website ? { website } : {}), ...(colors ? { colors } : {}), ...(headingFont ? { headingFont } : {}), ...(headingWeight ? { headingWeight } : {}), ...(bodyFont ? { bodyFont } : {}) };
  return Object.keys(kit).length || captions ? { kit, instead, ...(captions ? { captions } : {}) } : null;
}

/** "No exclamation marks" holds everywhere, so nobody needs "no exclamation marks in captions" as well. There is one tone, the first. */
const lean = (rules: FoundRule[]): FoundRule[] =>
  rules.filter((r, i) => !rules.some((o, n) => o.about === r.about && (n < i && (o.id === r.id || r.about === 'tone') || (r.about === 'rule' && r.id !== o.id && `${sameLine(r.text)} `.startsWith(`${sameLine(o.text)} `)))));

/** Null when none of the papers is of a kind that says what is in it, such as a saved page or a list of reviews. */
export function readTogether(papers: readonly Paper[], here: readonly FontFamily[], colors: string[]): PapersRead | null {
  const known = papers.map((paper) => ({ ...paper, as: kindOf(paper), blocks: paper.written.blocks }));
  const of = (...kinds: PaperKind[]) => known.filter((p) => kinds.includes(p.as));
  if (known.every((p) => p.as === 'other')) return null;
  const from = (name: string) => <T extends object>(item: T): T & { paper?: string } => (papers.length > 1 ? { ...item, paper: name } : item);

  const briefs = of('brief').map((p) => ({ ...p, brief: readBrief(p.blocks, p.name)! }));
  const priced = of('prices', 'brief').flatMap((p) => tablesIn(p.blocks).map((rows) => ({ name: p.name, rows, price: pricesIn(rows) })).filter((t) => t.price));
  const facts = [
    ...priced.map(({ name, price }) => from(name)<FoundFact>({ id: `price:${sameLine(price!)}`, field: 'price', text: price!, evidence: null, by: 'page', on: true })),
    ...briefs.flatMap((p) => p.brief.facts.map(from(p.name))),
    // Reviews can be believed wherever they stand. What else a paper of no known kind says would only be guessed at.
    ...of('other').flatMap((p) => factsFrom(readPage({ url: '', title: '', description: '', brand: '', price: '', images: [], rating: '', ...quotesIn(p.written.text), text: p.written.text })).filter((f) => f.field === 'proof').map(from(p.name))),
  ];
  const singles = new Set<string>(SINGLE);
  const looks = [...of('guide'), ...of('brief')].map((p) => ({ name: p.name, look: lookOf(p.blocks, here, colors) })).filter((p) => p.look);
  const texts = [...of('guide'), ...of('brief')];
  const names = texts.map((p) => ({ name: p.name, pattern: namesIn(p.written.text) })).find((p) => p.pattern);
  const client = briefs.map((p) => p.brief.client).find(Boolean) ?? of('guide').map((p) => stemOf(p.name).replace(GUIDE, '').trim()).find((name) => name && countWords(name) < 5) ?? '';
  return {
    papers: known.map(({ name, as }) => ({ name, as })),
    // The first paper that knows a price or a name is believed. What another one says instead is shown, for the person to choose.
    facts: facts.filter((f, i) => !facts.some((o, n) => n < i && o.id === f.id)).map((f, i, all) => ({ ...f, on: f.on && !(singles.has(f.field) && all.some((o, n) => n < i && o.field === f.field)) })),
    people: briefs.flatMap((p) => p.brief.people),
    rules: lean([
      ...texts.flatMap((p) => rulesOf(p.blocks).map(from(p.name))), ...looks.slice(0, 1).flatMap((p) => colourRule(p.look!).map(from(p.name))),
      ...briefs.flatMap((p) => p.brief.hooks.map((text) => ({ ...from(p.name)(rule('hook', text)), on: !TASK.test(text) }))), ...(names ? [from(names.name)(rule('names', names.pattern!))] : []),
    ]),
    shop: brandOf(looks[0]?.look ?? null, client, priced.map((t) => shopIn(t.rows)).find(Boolean) ?? ''),
  };
}

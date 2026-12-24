/** Reads a brief without AI, by its headings: nearly every brief says who it is for, what the product does and what it costs, in whatever order. */
import { LESSON_LENGTH, type ProofPoint } from '@cutroom/core';
import type { Block } from '../../../lib/docs';
import type { FactField, FoundFact, FoundPeople } from './found';
import { lastOrdersIn } from './known';
import { readPage } from './page';
import { asPrice, countWords, lower, sameLine, spokenName, upper } from './wording';

type Topic = Exclude<FactField, 'callIt' | 'category'> | 'people' | 'client' | 'tone' | 'avoid' | 'never' | 'must' | 'logo' | 'hooks' | 'other';

/** The first that fits counts. "Other" is what belongs into a brief and says nothing about the product. */
const TOPICS: [heading: RegExp, topic: Topic][] = [
  [/^(?:the )?(?:client|brand|company)(?: name)?$/i, 'client'],
  [/^(?:what we (?:sell|make|offer|do)|who we are)$/i, 'description'],
  [/\b(?:in their (?:own )?words|what (?:they|customers) say|voice of (?:the )?customers?)\b/i, 'language'],
  [/\b(?:never say|don'?t say|do not say|not to say|words? to avoid|avoid)\b/i, 'avoid'],
  [/^(?:please )?(?:do not|don'?ts?|never|no[- ]?gos?)$/i, 'never'],
  [/\btone\b|\bhow we (?:talk|sound|speak|write)\b|^(?:our |brand )?(?:voice|personality)$/i, 'tone'],
  [/\b(?:has|have|needs?) to be (?:in|there|shown|said)\b|\bmust(?:[- ]haves?| be (?:in|shown|said))\b|\bmandator\w+|^(?:legal|required|always in|always include|please include)\b/i, 'must'],
  [/^(?:the |our )?logos?(?: usage| use| rules)?$/i, 'logo'],
  [/^(?:the |our )?(?:hooks?|openings?|opening lines?)(?: ideas| lines)?$/i, 'hooks'],
  [/\b(?:do'?s? and don'?ts?|never|voice|deliver\w*|formats?|channels?|platforms?|budget|time ?line|schedule|deadline|to make|logo|colou?rs?|fonts?|legal|objectives?|goals?|kpis?|contact|agency|file ?names?|hooks?|scripts?|storyboard|references?|music)\b/i, 'other'],
  [/\b(?:audiences?|target(?: groups?| markets?)?|customers?|personas?|who (?:it|this|we|is|are|buys)\b.{0,12}|for whom)\b/i, 'people'],
  [/\b(?:pains?|pain points?|problems?|frustrations?|struggles?)\b/i, 'pains'],
  [/\b(?:desires?|dreams?|wishes|what they want)\b/i, 'desires'],
  [/\b(?:objections?|doubts?|barriers?|hesitations?|concerns?|faqs?|questions?)\b/i, 'objections'],
  [/\b(?:competitors?|competition|alternatives?|instead)\b/i, 'competitors'],
  [/\b(?:reviews?|testimonials?|proof|awards?|press (?:quotes?|coverage|mentions?)|in the press|stud(?:y|ies)|results|guarantees?)\b|^press$/i, 'proof'],
  [/\b(?:offers?|promotions?|promo|deals?|discounts?)\b/i, 'offer'],
  [/\boccasions?\b/i, 'occasion'],
  [/\b(?:prices?|pricing|rrp|costs?)\b/i, 'price'],
  [/\b(?:benefits?|why (?:people|buy|it|us|choose)|reasons?|usps?|selling points?|key points?|talking points?|messages?|advantages?)\b|^what (?:(?:the|our|your|each|every) )?(?:ads?|videos?|films?|clips?|spots?) (?:should|must|have to|has to|needs? to) (?:say|tell)$/i, 'benefits'],
  [/\b(?:features?|specs?|specifications?|materials?|ingredients?|facts|details|how it works|what makes it)\b/i, 'features'],
  [/^(?:the )?(?:product|name|product name)$/i, 'name'],
  [/\b(?:product|about|overview|descriptions?|background|summary|what (?:it|this) is)\b/i, 'description'],
];
const topicOf = (heading: string): Topic | undefined => (countWords(heading) <= 6 ? TOPICS.find(([names]) => names.test(heading.replace(/’/g, '\'')))?.[1] : undefined);

const LEAD = /^(?:(?:the|our|your|key|main|top|core|primary|secondary|customer|product|special|current|unique|typical|common)\s+)+/i;
/** In plain text a heading is a short line of its own that says nothing else. "Fast results" is not one. */
function isLabel(line: string): boolean {
  const rest = line.replace(/’/g, '\'').replace(LEAD, '');
  return countWords(line) <= 6 && TOPICS.some(([names]) => { const found = names.exec(rest); return found?.index === 0 && found[0].length > rest.length * 0.7; });
}

const TITLE = /^(?:(?:creative|marketing|campaign|ad|video|project|content|ugc|influencer)\s+)*brief(?:ing)?\b\s*(?:for\b)?\s*[:–—|-]?\s*|\s*[–—|:-]\s*(?:(?:creative|marketing|campaign|ad|video|project|content)\s+)*brief(?:ing)?$/gi;
const WHEN = /,?\s*\b(?:q[1-4]|(?:early |late )?(?:spring|summer|autumn|fall|winter|christmas|holidays?|black friday)|january|february|march|april|may(?= (?:20\d\d|campaign|launch))|june|july|august|september|october|november|december|campaign|launch|20\d\d)\b.*$/i;
/** When the work is due says nothing about the product. */
const JOB = /\b(?:due|deadline|first (?:round|draft|cut)|final (?:files?|cut)|kick-?off)\b/i;

interface Entry {
  topic: Topic;
  /** An item of a list, a line of a table or a sentence. */
  text: string;
  listed: boolean;
  /** The heading it stands under. */
  under: string;
}

const sentences = (text: string): string[] => text.split(/\n|(?<=[.!?…])\s+(?=[\p{Lu}\d"“])/u).map((s) => s.trim()).filter(Boolean);
/** "Price: €34.90", wherever it stands. */
const LABELLED = /^(\p{Lu}[^:.!?\t]{2,32}):\s+(.+)$/su;

function entriesOf(blocks: readonly Block[]): { title: string; entries: Entry[]; topics: number } {
  const entries: Entry[] = [];
  const topics = new Set<string>();
  let title = '';
  let topic: Topic = 'description';
  let above = '';
  const under = (heading: string): boolean => {
    const found = topicOf(heading);
    if (found) topics.add(sameLine(heading));
    topic = found ?? 'other';
    above = heading;
    return !!found;
  };
  const add = (text: string, listed: boolean) => {
    const [, label, value] = LABELLED.exec(text) ?? [];
    // "Voice: a woman in her thirties" is about who speaks.
    const own = label && (/^voice$/i.test(label) ? 'other' : topicOf(label));
    if (own) topics.add(sameLine(label));
    entries.push(own ? { topic: own, text: value!, listed, under: label } : { topic, text, listed, under: above });
  };
  for (const block of blocks) {
    if (block.type === 'heading') {
      // The product may be a "burger press", so a title is anything but a label.
      if (!title && !entries.length && !isLabel(block.text.replace(TITLE, ''))) title = block.text;
      else under(block.text);
    } else if (block.type === 'list') for (const item of block.items) add(item, true);
    else if (block.type === 'text') {
      for (const line of block.text.split('\n')) {
        const [, alone = '', colon] = /^(.{3,48}?)(:?)$/.exec(line.trim()) ?? [];
        if (!title && !entries.length && /\bbrief(?:ing)?\b/i.test(alone)) title = alone;
        else if (alone && !/[.!?,;]$/.test(alone) && (colon ? topicOf(alone) : isLabel(alone))) under(alone);
        else for (const sentence of sentences(line)) add(sentence, false);
      }
    } else if (block.type === 'table' && block.rows.filter(([name, ...rest]) => rest.some(Boolean) && topicOf(name ?? '')).length > 1) {
      // Many briefs are one table: what it is about on the left, what is to be said on the right.
      for (const [name = '', ...rest] of block.rows) if (under(name)) for (const text of rest.flatMap((cell) => cell.split(/[\v\n]/)).map((t) => t.trim()).filter(Boolean)) add(text, true);
      topic = 'other';
    } else if (block.type === 'table') {
      const [head, ...rows] = block.rows;
      // "We say" beside "We never say", and the openings among the ads that are wanted.
      head?.forEach((name, i) => {
        const of = /^(?:we )?never\b/i.test(name) ? 'avoid' : topicOf(name);
        if (of === 'avoid' || of === 'hooks') for (const row of rows) entries.push({ topic: of, text: row[i] ?? '', listed: true, under: name });
      });
    }
  }
  return { title, entries, topics: topics.size };
}

const proofKind = (text: string): ProofPoint['kind'] => (/^["“„]/.test(text) ? 'testimonial' : /\b(?:guarantee|refund|money.back|returns?)\b/i.test(text) ? 'guarantee' : /\baward\b/i.test(text) ? 'award' : /\bstudy|\btested\b/i.test(text) ? 'study' : /\d/.test(text) ? 'stat' : 'testimonial');

/** What a brief wants kept to, for the brand kit. An opening it asks for goes to the ads, and how files are to be named to the export window. */
export interface FoundRule {
  id: string;
  about: 'tone' | 'avoid' | 'rule' | 'hook' | 'names';
  text: string;
  on: boolean;
  /** Which paper says it, when several were read. */
  paper?: string;
}

export interface Brief {
  /** Who it is for, when the brief says so. */
  client: string;
  facts: FoundFact[];
  people: FoundPeople[];
  rules: FoundRule[];
  /** The openings it asks for, word for word. */
  hooks: string[];
}

const QUOTED = /["“„]([^"“”„]{2,80})["”“]/g;
const FORBIDS = /\b(?:never|don'?t|do not|avoid|not)\b/i;
const ORDERS = /^(?:please )?(?:never|don'?t|do not|avoid|always|do|must|make sure|we (?:never|always|write|spell))\b/i;
/** An order in the middle of a sentence. "Not bitter" and "it never burns" are none. */
const ASKS = /\b(?:do not|don'?t|must|should|please)\b/i;
/** Where somebody tells what to do. A benefit such as "Never burns" is no order. */
const ORDERED: readonly Topic[] = ['other', 'tone', 'avoid', 'never', 'must', 'logo', 'offer', 'description'];
/** Here "no" forbids something: "No exclamation marks". In a description it is praise: "No sugar". */
const STRICT: readonly Topic[] = ['other', 'tone', 'avoid', 'never'];
/** A rule about one of these says so, because it is read alone later. */
const THING = /\b(?:logos?|typography|type|typefaces?|fonts?|captions?|subtitles?|photos?|photography|images?|imagery|music|voice ?over|offers?|packshots?)\b/i;

function aboutIt({ topic, text, under }: Entry): string {
  if (topic === 'never') return ORDERS.test(text) || /^no\b/i.test(text) ? text : `Never ${lower(text)}`;
  const bare = text.replace(QUOTED, '');
  if (topic === 'must') return ASKS.test(bare) || /\b(?:never|always|is|are|has|have|be)\b/i.test(bare) ? text : `Has to be in every video: ${lower(text)}`;
  const [thing] = countWords(under) < 4 ? (THING.exec(under) ?? []) : [];
  return !thing || LABELLED.test(text) || new RegExp(`\\b${thing.replace(/s$/i, '')}`, 'i').test(text) ? text : `${upper(under)}: ${lower(text)}`;
}

/** "Artisanal, energy, healthy" are three words nobody should say, "words that promise healing" is a rule. */
function wordsIn(text: string): string[] {
  const parts = text.replace(/[.\s]+$/, '').split(/\s*[,;/]\s*(?:(?:and|or)\s+)?|\s+or\s+/i).filter(Boolean);
  return parts.every((part) => countWords(part) <= (parts.length > 1 ? 4 : 5)) ? parts : [];
}

function isRule({ topic, text, under }: Entry, quotes: number): boolean {
  const said = text.replace(/’/g, '\'');
  if (text.length > LESSON_LENGTH || countWords(text.replace(QUOTED, '')) < 3) return false;
  if (topic === 'offer') return /\b(?:has|have|needs?) to\b/i.test(said) || ORDERS.test(said);
  if (topic === 'logo') return !/\b(?:attach\w*|enclosed|folder|files?|dropbox|drive|see)\b/i.test(said);
  return topic === 'must' || topic === 'never' || quotes > 0 || ORDERS.test(said) || (STRICT.includes(topic) && /^no\b/i.test(said))
    || (THING.test(under) && /\b(?:never|always)\b/i.test(said));
}

/** What to keep to. A guide has it as well as a brief. */
export const rulesOf = (blocks: readonly Block[]): FoundRule[] => rulesIn(entriesOf(blocks).entries);

function rulesIn(entries: readonly Entry[]): FoundRule[] {
  const out: FoundRule[] = [];
  const add = (about: FoundRule['about'], text: string): void => {
    const id = `${about}:${sameLine(text)}`;
    if (text.trim() && !out.some((r) => r.id === id)) out.push({ id, about, text: text.trim(), on: true });
  };
  add('tone', entries.filter((e) => e.topic === 'tone' && !isRule(e, 0)).map((e) => e.text).join(' ').slice(0, 400));
  for (const entry of entries) {
    const { topic, text } = entry;
    if (!ORDERED.includes(topic)) continue;
    const quotes = topic !== 'must' && (FORBIDS.test(text.replace(/’/g, '\'').replace(QUOTED, '')) || topic === 'avoid') ? [...text.matchAll(QUOTED)].map((m) => m[1]!.replace(/[.,;:]$/, '')) : [];
    const words = topic === 'avoid' && !quotes.length ? wordsIn(text) : [];
    for (const one of [...quotes, ...words]) add('avoid', one);
    // What is said about the words tells why, and that counts too.
    if (!words.length && isRule(entry, quotes.length)) add('rule', aboutIt(entry));
  }
  return out;
}

/** A price in a sentence, also without a currency: "One can costs 3.49". */
const COSTS = /\b(?:costs?|sells? for|priced? at)\b[^.]*?\d/i;
/** "Steeped for 18 hours, no sugar, not bitter" names three things. "It is light, strong and cheap" is somebody talking. */
function listedIn(sentence: string): string[] {
  const parts = sentence.replace(/[.\s]+$/, '').split(/,\s*(?:and\s+)?/);
  return parts.length > 2 && !sentence.includes(':') && !/^(?:it|we|they|this|that|the|a|an|our|you)\b/i.test(sentence) && parts.every((part) => countWords(part) <= 5) ? parts : [];
}

/** Null when it is no brief, but a saved page, an email or a list of reviews. */
export function readBrief(blocks: readonly Block[], file: string): Brief | null {
  const { title, entries, topics } = entriesOf(blocks);
  if (topics < 2) return null;
  const of = (topic: Topic) => entries.filter((e) => e.topic === topic);
  const facts: FoundFact[] = [];
  const add = (field: FactField, text: string, over: Partial<FoundFact> = {}): void => {
    const clean = text.replace(/\s+/g, ' ').trim();
    const id = `${field}:${sameLine(clean)}`;
    if (clean && !facts.some((f) => f.id === id)) facts.push({ id, field, text: clean, evidence: null, by: 'page', on: true, ...over });
  };
  const short = (text: string): string => upper(text.replace(/[.\s]+$/, ''));
  const about = entries.filter((e) => (e.topic === 'description' || (e.topic === 'name' && countWords(e.text) > 8)) && !JOB.test(e.text) && !ORDERS.test(e.text) && !ASKS.test(e.text.replace(/’/g, '\'')));

  const client = (of('client').find((e) => countWords(e.text) <= 5)?.text ?? '').replace(/[.\s]+$/, '');
  const titled = title.replace(TITLE, '').replace(WHEN, '').replace(/[.:\s–—|-]+$/, '');
  // "Brisk: January campaign" is about what "Client: Brisk Cold Brew" names in full.
  const name = (of('name').find((e) => countWords(e.text) <= 8)?.text ?? (!titled || sameLine(client).includes(sameLine(titled)) ? client : titled)).replace(/[.\s]+$/, '');
  if (name && countWords(name) <= 8) {
    add('name', name);
    add('callIt', spokenName(name));
  }
  const costs = [...of('price'), ...of('offer')];
  const priced = about.filter((e) => asPrice(e.text) || COSTS.test(e.text));
  // Without its currency nobody can say a price aloud, but whoever reads it here can add that.
  const price = [...costs, ...priced].map((e) => asPrice(e.text)).find(Boolean) ?? priced[0]?.text;
  if (price) add('price', short(price));
  const offer = of('offer').find((e) => !isRule(e, 0))?.text ?? of('price').find((e) => /\b(?:instead|until|off|was|free|save|bundle)\b/i.test(e.text))?.text;
  if (offer) add('offer', short(offer));
  const occasion = of('occasion')[0]?.text ?? lastOrdersIn(entries.filter((e) => e.topic !== 'offer').map((e) => e.text))?.occasion;
  if (occasion) add('occasion', short(occasion));
  let description = '';
  for (const entry of about) if (!priced.includes(entry) && `${description} ${entry.text}`.length <= 400) description = `${description} ${entry.text}`.trim();
  if (description) add('description', description);

  const said = of('benefits');
  const inside = said.length ? [] : readPage({ url: '', title: name, description, brand: '', price: '', images: [], rating: '', reviews: [], text: '' }).benefits.filter((b) => !sentences(description).some((s) => sameLine(s) === sameLine(b)));
  for (const text of [...said.map((e) => e.text), ...inside]) if (countWords(text) <= 24) add('benefits', short(text));
  const made = of('features').map((e) => e.text);
  for (const text of made.length ? made : about.flatMap((e) => listedIn(e.text))) if (countWords(text) <= 24) add('features', short(text));
  for (const { text, listed } of of('competitors')) for (const one of listed ? [text] : text.split(/,|\band\b|\bor\b/)) if (countWords(one) <= 8) add('competitors', one.replace(/[.\s]+$/, '').trim());
  for (const { text } of of('objections')) add('objections', text);
  for (const { text } of of('proof')) add('proof', text, { kind: proofKind(text), source: file });
  for (const field of ['pains', 'desires', 'language'] as const) for (const { text } of of(field)) if (countWords(text) <= 24) add(field, text.replace(/[.\s]+$/, ''));

  const people = of('people').filter((e) => countWords(e.text) > 0).slice(0, 4).map(({ text }): FoundPeople => ({ name: short(text).slice(0, 200), pains: [], desires: [], language: [], awareness: 'problem', on: true, why: `Named in "${file}".` }));
  return { client, facts, people, rules: rulesIn(entries), hooks: [...new Set(of('hooks').map((e) => e.text.replace(/^["“„]|["”“]$/g, '').trim()).filter(Boolean))] };
}

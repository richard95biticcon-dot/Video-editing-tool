/** Reads a brief without AI, by its headings: nearly every brief says who it is for, what the product does and what it costs, in whatever order. */
import { LESSON_LENGTH, type ProofPoint } from '@cutroom/core';
import type { Block } from '../../../lib/docs';
import type { FactField, FoundFact, FoundPeople } from './found';
import { lastOrdersIn } from './known';
import { readPage } from './page';
import { asPrice, countWords, sameLine, spokenName, upper } from './wording';

type Topic = Exclude<FactField, 'callIt' | 'category'> | 'people' | 'tone' | 'avoid' | 'other';

/** The first that fits counts. "Other" is what belongs into a brief and says nothing about the product. */
const TOPICS: [heading: RegExp, topic: Topic][] = [
  [/\b(?:in their (?:own )?words|what (?:they|customers) say|voice of (?:the )?customers?)\b/i, 'language'],
  [/\b(?:never say|don'?t say|do not say|not to say|words? to avoid|avoid)\b/i, 'avoid'],
  [/\btone\b|\bhow we (?:talk|sound|speak|write)\b|^(?:our |brand )?(?:voice|personality)$/i, 'tone'],
  [/\b(?:do'?s? and don'?ts?|never|voice|deliver\w*|formats?|channels?|platforms?|budget|time ?line|schedule|deadline|to make|logo|colou?rs?|fonts?|legal|mandator\w+|objectives?|goals?|kpis?|contact|hooks?|scripts?|storyboard|references?|music)\b/i, 'other'],
  [/\b(?:audiences?|target(?: groups?| markets?)?|customers?|personas?|who (?:it|this|we|is|are|buys)\b.{0,12}|for whom)\b/i, 'people'],
  [/\b(?:pains?|pain points?|problems?|frustrations?|struggles?)\b/i, 'pains'],
  [/\b(?:desires?|dreams?|wishes|what they want)\b/i, 'desires'],
  [/\b(?:objections?|doubts?|barriers?|hesitations?|concerns?|faqs?|questions?)\b/i, 'objections'],
  [/\b(?:competitors?|competition|alternatives?|instead)\b/i, 'competitors'],
  [/\b(?:reviews?|testimonials?|proof|awards?|press (?:quotes?|coverage|mentions?)|in the press|stud(?:y|ies)|results|guarantees?)\b|^press$/i, 'proof'],
  [/\b(?:offers?|promotions?|promo|deals?|discounts?)\b/i, 'offer'],
  [/\boccasions?\b/i, 'occasion'],
  [/\b(?:prices?|pricing|rrp|costs?)\b/i, 'price'],
  [/\b(?:benefits?|why (?:people|buy|it|us|choose)|reasons?|usps?|selling points?|messages?|advantages?)\b/i, 'benefits'],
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
const WHEN = /,?\s*\b(?:q[1-4]|(?:early |late )?(?:spring|summer|autumn|fall|winter|christmas|holidays?|black friday)|campaign|launch|20\d\d)\b.*$/i;

interface Entry {
  topic: Topic;
  /** An item of a list, a line of a table or a sentence. */
  text: string;
  listed: boolean;
}

const sentences = (text: string): string[] => text.split(/\n|(?<=[.!?…])\s+(?=[\p{Lu}\d"“])/u).map((s) => s.trim()).filter(Boolean);
/** "Price: €34.90", wherever it stands. */
const LABELLED = /^(\p{Lu}[^:.!?\t]{2,32}):\s+(.+)$/su;

function entriesOf(blocks: readonly Block[]): { title: string; entries: Entry[]; topics: number } {
  const entries: Entry[] = [];
  const topics = new Set<string>();
  let title = '';
  let topic: Topic = 'description';
  const under = (heading: string): boolean => {
    const found = topicOf(heading);
    if (found) topics.add(sameLine(heading));
    topic = found ?? 'other';
    return !!found;
  };
  const add = (text: string, listed: boolean) => {
    const [, label, value] = LABELLED.exec(text) ?? [];
    // "Voice: a woman in her thirties" is about who speaks.
    const own = label && (/^voice$/i.test(label) ? 'other' : topicOf(label));
    if (own) topics.add(sameLine(label));
    entries.push(own ? { topic: own, text: value!, listed } : { topic, text, listed });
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
      // "We say" beside "We never say".
      head?.forEach((name, i) => { if (topicOf(name) === 'avoid' || /^(?:we )?never\b/i.test(name)) for (const row of rows) entries.push({ topic: 'avoid', text: row[i] ?? '', listed: true }); });
    }
  }
  return { title, entries, topics: topics.size };
}

const proofKind = (text: string): ProofPoint['kind'] => (/^["“„]/.test(text) ? 'testimonial' : /\b(?:guarantee|refund|money.back|returns?)\b/i.test(text) ? 'guarantee' : /\baward\b/i.test(text) ? 'award' : /\bstudy|\btested\b/i.test(text) ? 'study' : /\d/.test(text) ? 'stat' : 'testimonial');

/** What a brief wants kept to, for the brand kit. */
export interface FoundRule {
  id: string;
  about: 'tone' | 'avoid' | 'rule';
  text: string;
  on: boolean;
}

export interface Brief {
  facts: FoundFact[];
  people: FoundPeople[];
  rules: FoundRule[];
}

const QUOTED = /["“„]([^"“”„]{2,80})["”“]/g;
const FORBIDS = /\b(?:never|don'?t|do not|avoid|not)\b/i;
const ORDERS = /^(?:please )?(?:never|don'?t|do not|avoid|always|do|must|make sure)\b/i;
/** Where somebody tells what to do. A benefit such as "Never burns" is no order. */
const ORDERED: readonly Topic[] = ['other', 'tone', 'avoid', 'description'];

function rulesIn(entries: readonly Entry[]): FoundRule[] {
  const out: FoundRule[] = [];
  const add = (about: FoundRule['about'], text: string): void => {
    const id = `${about}:${sameLine(text)}`;
    if (text.trim() && !out.some((r) => r.id === id)) out.push({ id, about, text: text.trim(), on: true });
  };
  add('tone', entries.filter((e) => e.topic === 'tone' && !ORDERS.test(e.text)).map((e) => e.text).join(' ').slice(0, 400));
  for (const { topic, text } of entries) {
    if (!ORDERED.includes(topic)) continue;
    const said = text.replace(/’/g, '\'');
    const quotes = FORBIDS.test(said.replace(QUOTED, '')) || topic === 'avoid' ? [...text.matchAll(QUOTED)].map((m) => m[1]!.replace(/[.,;:]$/, '')) : [];
    for (const words of quotes) add('avoid', words);
    if (topic === 'avoid' && !quotes.length && countWords(text) <= 5) add('avoid', text.replace(/[.\s]+$/, ''));
    // What is said about the words tells why, and that counts too.
    else if ((ORDERS.test(said) || quotes.length) && text.length <= LESSON_LENGTH && countWords(text.replace(QUOTED, '')) > 2) add('rule', text);
  }
  return out;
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

  const name = (of('name').find((e) => countWords(e.text) <= 8)?.text ?? title.replace(TITLE, '').replace(WHEN, '')).replace(/[.\s]+$/, '');
  if (name && countWords(name) <= 8) {
    add('name', name);
    add('callIt', spokenName(name));
  }
  const costs = [...of('price'), ...of('offer')];
  const price = costs.map((e) => asPrice(e.text)).find(Boolean);
  if (price) add('price', price);
  const offer = of('offer')[0]?.text ?? of('price').find((e) => /\b(?:instead|until|off|was|free|save|bundle)\b/i.test(e.text))?.text;
  if (offer) add('offer', short(offer));
  const occasion = of('occasion')[0]?.text ?? lastOrdersIn(entries.filter((e) => e.topic !== 'offer').map((e) => e.text))?.occasion;
  if (occasion) add('occasion', short(occasion));
  const about = entries.filter((e) => e.topic === 'description' || (e.topic === 'name' && countWords(e.text) > 8));
  let description = '';
  for (const { text } of about) if (!FORBIDS.test(text.replace(/’/g, '\'')) && `${description} ${text}`.length <= 400) description = `${description} ${text}`.trim();
  if (description) add('description', description);

  const said = of('benefits');
  const inside = said.length ? [] : readPage({ url: '', title: name, description, brand: '', price: '', images: [], rating: '', reviews: [], text: '' }).benefits.filter((b) => !sentences(description).some((s) => sameLine(s) === sameLine(b)));
  for (const text of [...said.map((e) => e.text), ...inside]) if (countWords(text) <= 24) add('benefits', short(text));
  for (const { text } of of('features')) if (countWords(text) <= 24) add('features', short(text));
  for (const { text, listed } of of('competitors')) for (const one of listed ? [text] : text.split(/,|\band\b|\bor\b/)) if (countWords(one) <= 8) add('competitors', one.replace(/[.\s]+$/, '').trim());
  for (const { text } of of('objections')) add('objections', text);
  for (const { text } of of('proof')) add('proof', text, { kind: proofKind(text), source: file });
  for (const field of ['pains', 'desires', 'language'] as const) for (const { text } of of(field)) if (countWords(text) <= 24) add(field, text.replace(/[.\s]+$/, ''));

  const people = of('people').filter((e) => countWords(e.text) > 0).slice(0, 4).map(({ text }): FoundPeople => ({ name: short(text).slice(0, 200), pains: [], desires: [], language: [], awareness: 'problem', on: true, why: `Named in "${file}".` }));
  return { facts, people, rules: rulesIn(entries) };
}

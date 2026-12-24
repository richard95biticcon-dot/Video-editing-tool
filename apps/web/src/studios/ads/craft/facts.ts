/** What is known about the product, in the shapes the templates can use. Anything not known stays empty, so no line claims it. */
import { authorIn, type Product, type ProofPoint } from '@cutroom/core';
import { fillSlots, type Awareness } from '@cutroom/core/marketing';
import { inBritish } from './english';
import { crowdIn, isBritish, knownOf, makingIn, type Known } from './known';
import { aboutMany, asDoubt, asOutcome, asPain, asPeople, asPrice, asRival, asSentence, countWords, isPlural, several, spokenName, thingIn, toMe } from './wording';

export type ProductKind = 'thing' | 'consumable' | 'software' | 'service';
/** The slots of the marketing data that a product can answer. {time} and {number} mean something else in every line, see `lines.ts`. */
export type Slot = 'product' | 'audience' | 'pain' | 'outcome' | 'competitor' | 'ingredient' | 'objection' | 'price';

export interface Said {
  text: string;
  source: string;
}

export interface Facts {
  /** As it is said: "the Halden pan". */
  product: string;
  /** As it is written. */
  name: string;
  kind: ProductKind;
  slots: Record<Slot, string[]>;
  /** Small certain things for our own lines: what it smells of, what an hour of it costs, who made it. */
  known: Known;
  /** Boots and sheets: "they", not "it". */
  many: boolean;
  /** Its owner spells the British way. */
  british: boolean;
  /** Out of five, and from how many reviews. */
  rating: string | null;
  reviews: string | null;
  /** Word for word from customers. */
  quotes: (Said & { author: string | null })[];
  /** What these people say about the problem, in their own words. */
  language: string[];
  stats: Said[];
  /** Awards, studies and press. */
  badges: Said[];
  guarantee: Said | null;
  offer: string;
  /** The description, as it was typed. */
  about: string;
  /** Said out loud: "It heats evenly." */
  benefits: string[];
  features: string[];
  /** The feature that explains why it works, as opposed to one that only measures it. */
  mechanism: string | null;
  /** A duration the product itself promises: "10 minutes". */
  quick: string | null;
  awareness: Awareness;
}

const distinct = <T>(list: (T | null | undefined)[]): T[] => [...new Set(list.filter((v): v is T => v !== null && v !== undefined && v !== ''))];

function kindOf(product: Product): ProductKind {
  const text = [product.category, product.name, product.description, ...product.features, ...product.benefits].join(' ').toLowerCase();
  if (/\b(?:app|software|saas|dashboard|plugin|browser extension|web tool|log ?in|integrat\w+|ios|android|workspace)\b/.test(text)) return 'software';
  if (/\b(?:consult\w+|coaching|agency|appointment|booking|lessons?|clinic|cleaning service|per session|membership)\b/.test(text)) return 'service';
  if (/\b(?:serum|cream|lotion|shampoo|soap|balm|powder|capsules?|gumm(?:y|ies)|drink|snack|coffee|tea|supplement|vitamins?|protein|sauce|oil|spray|ingredients?|flavou?rs?|servings?|detergent|toothpaste|ml)\b/.test(text)) return 'consumable';
  // These only count where it is named: a lamp may be the colour of honey.
  const named = `${product.category} ${product.name}`;
  if (/\b(?:courses?|class(?:es)?|workshops?|services?|repairs?|cleaning|tours?|trips?|studio|salon|photograph(?:y|er))\b/i.test(named)) return 'service';
  return /\b(?:foods?|kibble|treats?|chocolates?|honey|granola|jams?|biscuits?|cookies?|crisps|pasta|cheeses?|breads?|wines?|beers?|gins?|juices?|candles?|wax melts?|conditioner|deodorant|moisturi[sz]er|sunscreen|lipstick|mascara)\b/i.test(named) ? 'consumable' : 'thing';
}

const EXPLAINS = /\b(?:made (?:of|from|with)|because|instead of|rather than|unlike|core|layers?|coat(?:ed|ing)|pre-?\w+ed|patent\w*|sensor|motor|weave|filter|built.in|without|by itself|automatic\w*|no \w+)\b|, not\b/i;
/** "1.4 kg", "No ads", "Yours to keep" and where it is made are true and explain nothing. */
const EXPLAINS_NOTHING = /^(?:\d|no\b|yours\b|free\b|works? with\b|you get\b)|\b(?:lasts?|burns? for|or)\b/i;
const explainsNothing = (sentence: string): boolean => { const text = sentence.replace(/^(?:It's|They're|It|They) /, ''); return EXPLAINS_NOTHING.test(text) || makingIn(text) !== null; };
/** What makes it work. Anything with three words may be that for a thing to hold, never for an app or a course. */
export function mechanismIn(features: readonly string[], benefits: readonly string[] = [], canBeHeld = true): string | null {
  const [parts, gains] = [features, benefits].map((list) => list.filter((f) => !explainsNothing(f))) as [string[], string[]];
  return parts.find((f) => EXPLAINS.test(f)) ?? (canBeHeld ? parts.find((f) => countWords(f) >= 3) : null) ?? gains.find((f) => EXPLAINS.test(f)) ?? null;
}

/** The name to say. Without a product yet, "it" keeps every sentence readable. */
export const callIt = (product: Pick<Product, 'callIt' | 'name'>): string => product.callIt.trim() || spokenName(product.name) || 'it';

/** `audienceId` puts that group's words first. */
export function factsOf(product: Product, audienceId: string | null = null): Facts {
  const audiences = [...product.audiences].sort((a, b) => Number(b.id === audienceId) - Number(a.id === audienceId));
  const proof = (...kinds: ProofPoint['kind'][]): Said[] => product.proof.filter((p) => kinds.includes(p.kind) && p.text.trim()).map(({ text, source }) => ({ text: text.trim(), source }));
  const { rating, reviews } = crowdIn(product.proof);
  const promise = [...product.benefits, ...product.features, product.description].join(' · ');
  const said = callIt(product);
  const kind = kindOf(product);
  const many = several(said) && thingIn(product.name) !== null;
  const sentence = many ? (text: string) => aboutMany(asSentence(text)) : asSentence;
  const [benefits, features] = [product.benefits, product.features].map((list) => distinct(list.map(sentence))) as [string[], string[]];
  const material = /\b(?:made (?:of|from|with)|with|contains?|100%)\s+((?:[a-z-]+ ){0,2}(?:steel|iron|cotton|linen|wool|leather|wood|oak|bamboo|ceramic|glass|silicone|titanium|aluminium|aluminum|copper|cashmere|silk|down|foam|magnesium|zinc|retinol|niacinamide|collagen|caffeine|protein|oats|honey|cocoa|vitamin [a-z]\d*|acid))\b/i.exec(promise)?.[1];
  return {
    product: said,
    name: product.name.trim() || said,
    kind, many,
    slots: {
      product: product.name.trim() || product.callIt.trim() ? [said] : [],
      audience: distinct(audiences.map((a) => asPeople(a.name))),
      pain: distinct(audiences.flatMap((a) => a.pains.map(asPain))),
      outcome: distinct([...audiences.flatMap((a) => a.desires.map(asOutcome)), ...product.benefits.map(asOutcome)]),
      competitor: distinct(product.competitors.map(asRival)),
      ingredient: distinct([material?.toLowerCase()]),
      objection: distinct(product.objections.map(asDoubt)),
      price: distinct([asPrice(product.price)]),
    },
    known: knownOf({ ...product, audiences }, { name: said, many, usedUp: kind === 'consumable', software: kind === 'software' }),
    british: isBritish(product), rating, reviews,
    quotes: proof('testimonial').map((q) => ({ ...q, text: q.text.replace(/^["“”']+|["“”']+$/g, '').trim(), author: authorIn(q.source) })),
    language: distinct(audiences.flatMap((a) => a.language.map((l) => l.replace(/^["“”']+|["“”']+$/g, '').trim()))),
    stats: proof('stat'),
    badges: proof('award', 'press', 'study'),
    guarantee: proof('guarantee')[0] ?? null,
    offer: product.offer.trim(),
    about: product.description.trim(),
    benefits, features, mechanism: mechanismIn(features, benefits, kind === 'thing' || kind === 'consumable'),
    quick: /\b(?:in|under|only|just|takes?|within)\s+(?:about |under |only |just )?(\d+\s?(?:seconds?|minutes?|mins?))\b/i.exec(promise)?.[1]?.replace(/mins?$/i, 'minutes') ?? null,
    awareness: audiences[0]?.awareness ?? 'problem',
  };
}

/** The names of the facts in a template. */
export const slotsOf = (template: string): string[] => [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))];

/** Fills a template, or gives null when something it needs is not known. `turn` picks among several facts of a kind. */
export function fill(template: string, values: Partial<Record<string, string[]>>, turn = 0): string | null {
  const chosen: Record<string, string> = {};
  for (const slot of slotsOf(template)) {
    const options = values[slot];
    if (!options?.length) return null;
    chosen[slot] = options[turn % options.length]!;
  }
  return fillSlots(template, chosen);
}

/** Templates are written for one of a thing. For boots and sheets they change with it. */
const IN_PLURAL: [RegExp, string][] = [
  [/This is \{product\}/, 'These are {product}'], [/\bIt's (\{price\}|for )/, "They're $1"], [/\bit's there for/, "they're there for"], [/\{product\} (come|cost|work)s\b/g, '{product} $1'], [/\blike it\b/g, 'like them'],
  [/\bthis isn't\b/, "these aren't"], [/\bthere's this\./, 'there are these.'], [/\bHere it is\b/, 'Here they are'],
];

/** The template in its owner's English, with verbs that agree with what is going to stand beside them. */
function agree(template: string, values: Partial<Record<string, string[]>>, turn: number, { many, british }: Facts): string {
  const said = (slot: string): string => { const all = values[slot] ?? []; return all[turn % all.length] ?? ''; };
  let text = british ? inBritish(template) : template;
  if (isPlural(said('competitor'))) text = text.replace(/\{competitor\} is\b/g, '{competitor} are').replace(/\{competitor\} gets\b/g, '{competitor} get').replace(/that's \{competitor\}/g, 'those are {competitor}');
  if (many) text = IN_PLURAL.reduce((line, [from, to]) => line.replace(from, to), text);
  return several(said('rivals')) ? text : text.replace('There are {rivals}', "There's {rivals}");
}

/** In a line in which somebody talks about themselves, the problem and the wish are theirs and not the viewer's: "I told everyone I'd fixed …". */
function toldBy(template: string, values: Partial<Record<string, string[]>>): Partial<Record<string, string[]>> {
  if (!/\b(?:I|[Mm]y|[Mm]e)\b/.test(template) || /\byou/i.test(template)) return values;
  return { ...values, pain: values.pain?.map(toMe) ?? [], outcome: values.outcome?.map(toMe) ?? [] };
}

/** A template of the library as this shop would say it. */
export const sayFor = (template: string, values: Partial<Record<string, string[]>>, facts: Facts, turn = 0): string | null => fill(agree(template, values, turn, facts), toldBy(template, values), turn);

/** Text for the screen. It may come in several versions, best first, split by " | ": the first whose facts are all known is used. */
export function labelFor(template: string, values: Partial<Record<string, string[]>>, facts: Facts, turn = 0): string | null {
  return template.split(' | ').map((version) => sayFor(version, values, facts, turn)).find((text) => text !== null) ?? null;
}

/** What the template would need and the product does not have yet. */
export const missingSlots = (template: string, values: Partial<Record<string, string[]>>): string[] => slotsOf(template).filter((slot) => !values[slot]?.length);

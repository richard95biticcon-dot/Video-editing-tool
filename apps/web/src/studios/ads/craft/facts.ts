/** What is known about the product, in the shapes the templates can use. Anything not known stays empty, so no line claims it. */
import type { Product, ProofPoint } from '@cutroom/core';
import { fillSlots, type Awareness } from '@cutroom/core/marketing';
import { asDoubt, asOutcome, asPain, asPeople, asPrice, asRival, asSentence, countWords, spokenName } from './wording';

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
  /** Out of five, and from how many reviews. */
  rating: string | null;
  reviews: string | null;
  /** Word for word from customers. */
  quotes: Said[];
  /** What these people say about the problem, in their own words. */
  language: string[];
  stats: Said[];
  /** Awards, studies and press. */
  badges: Said[];
  guarantee: Said | null;
  offer: string;
  /** Said out loud: "It heats evenly." */
  benefits: string[];
  features: string[];
  /** The feature that explains why it works, as opposed to one that only measures it. */
  mechanism: string | null;
  /** A duration the product itself promises: "10 minutes". */
  quick: string | null;
  awareness: Awareness;
}

const known = <T>(list: (T | null | undefined)[]): T[] => [...new Set(list.filter((v): v is T => v !== null && v !== undefined && v !== ''))];

function kindOf(product: Product): ProductKind {
  const text = [product.category, product.name, product.description, ...product.features, ...product.benefits].join(' ').toLowerCase();
  if (/\b(?:app|software|saas|dashboard|plugin|browser extension|web tool|log ?in|integrat\w+|ios|android|workspace)\b/.test(text)) return 'software';
  if (/\b(?:consult\w+|coaching|agency|appointment|booking|lessons?|clinic|cleaning service|per session|membership)\b/.test(text)) return 'service';
  if (/\b(?:serum|cream|lotion|shampoo|soap|balm|powder|capsules?|gumm(?:y|ies)|drink|snack|coffee|tea|supplement|vitamins?|protein|sauce|oil|spray|ingredients?|flavou?rs?|servings?|detergent|toothpaste|ml)\b/.test(text)) return 'consumable';
  return 'thing';
}

const EXPLAINS = /\b(?:made (?:of|from|with)|because|instead of|unlike|core|layers?|coat(?:ed|ing)|pre-?\w+ed|patent\w*|sensor|motor|weave|filter|built.in|without|by itself|automatic\w*|no \w+)\b/i;
/** "1.4 kg" is a feature, but it explains nothing. */
export const mechanismIn = (features: string[]): string | null => features.find((f) => EXPLAINS.test(f)) ?? features.find((f) => countWords(f) >= 3 && !/^(?:It's )?\d/.test(f)) ?? null;

const REVIEWS = /(\d[\d.,]*\+?)\s*(?:k\+?\s*)?(?:verified |customer |five-star |5-star )?(?:reviews?|ratings?)/i;
const RATING = /\b([1-5](?:[.,]\d)?)\s*(?:\/\s*5|out of (?:5|five)|stars?|★)/i;

/** The name to say. Without a product yet, "it" keeps every sentence readable. */
export const callIt = (product: Pick<Product, 'callIt' | 'name'>): string => product.callIt.trim() || spokenName(product.name) || 'it';

/** `audienceId` puts that group's words first. */
export function factsOf(product: Product, audienceId: string | null = null): Facts {
  const audiences = [...product.audiences].sort((a, b) => Number(b.id === audienceId) - Number(a.id === audienceId));
  const proof = (...kinds: ProofPoint['kind'][]): Said[] => product.proof.filter((p) => kinds.includes(p.kind) && p.text.trim()).map(({ text, source }) => ({ text: text.trim(), source }));
  const stats = proof('stat');
  const numbers = stats.map((s) => s.text).join(' · ');
  const guarantee = proof('guarantee')[0] ?? null;
  const promise = [...product.benefits, ...product.features, product.description].join(' · ');
  const features = known(product.features.map(asSentence));
  const material = /\b(?:made (?:of|from|with)|with|contains?|100%)\s+((?:[a-z-]+ ){0,2}(?:steel|iron|cotton|linen|wool|leather|wood|oak|bamboo|ceramic|glass|silicone|titanium|aluminium|aluminum|copper|cashmere|silk|down|foam|magnesium|zinc|retinol|niacinamide|collagen|caffeine|protein|oats|honey|cocoa|vitamin [a-z]\d*|acid))\b/i.exec(promise)?.[1];
  return {
    product: callIt(product),
    name: product.name.trim() || callIt(product),
    kind: kindOf(product),
    slots: {
      product: product.name.trim() || product.callIt.trim() ? [callIt(product)] : [],
      audience: known(audiences.map((a) => asPeople(a.name))),
      pain: known(audiences.flatMap((a) => a.pains.map(asPain))),
      outcome: known([...audiences.flatMap((a) => a.desires.map(asOutcome)), ...product.benefits.map(asOutcome)]),
      competitor: known(product.competitors.map(asRival)),
      ingredient: known([material?.toLowerCase()]),
      objection: known(product.objections.map(asDoubt)),
      price: known([asPrice(product.price)]),
    },
    rating: RATING.exec(numbers)?.[1]?.replace(',', '.') ?? null,
    reviews: REVIEWS.exec(numbers)?.[1] ?? null,
    quotes: proof('testimonial').map((q) => ({ ...q, text: q.text.replace(/^["“”']+|["“”']+$/g, '').trim() })),
    language: known(audiences.flatMap((a) => a.language.map((l) => l.replace(/^["“”']+|["“”']+$/g, '').trim()))),
    stats,
    badges: proof('award', 'press', 'study'),
    guarantee,
    offer: product.offer.trim(),
    benefits: known(product.benefits.map(asSentence)),
    features, mechanism: mechanismIn(features),
    quick: /\b(?:in|under|only|just|takes?|within)\s+(?:about |under |only |just )?(\d+\s?(?:seconds?|minutes?|mins?))\b/i.exec(promise)?.[1]?.replace(/mins?$/i, 'minutes') ?? null,
    awareness: audiences[0]?.awareness ?? 'problem',
  };
}

/** Fills a template, or gives null when something it needs is not known. `turn` picks among several facts of a kind. */
export function fill(template: string, values: Partial<Record<string, string[]>>, turn = 0): string | null {
  const chosen: Record<string, string> = {};
  for (const [, slot] of template.matchAll(/\{(\w+)\}/g)) {
    const options = values[slot!];
    if (!options?.length) return null;
    chosen[slot!] = options[turn % options.length]!;
  }
  return fillSlots(template, chosen);
}

/** What the template would need and the product does not have yet. */
export const missingSlots = (template: string, values: Partial<Record<string, string[]>>): string[] => [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).filter((slot) => !values[slot]?.length))];

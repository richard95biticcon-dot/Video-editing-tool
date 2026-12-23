/** The product page as the hooks and angles see it: which field answers which fact, and what would open up more. */
import type { Product, ProofPoint } from '@cutroom/core';
import type { TypedExamples } from '@cutroom/core/marketing';
import { examplesOf } from './examples';
import { missingSlots, type Facts, type ProductKind } from './facts';
import { readyLines, valuesFor } from './hooks';
import { isInside, makingIn, perUse, senseIn } from './known';
import { isOffered, PATTERNS, suits } from './patterns';
import { does, isWhole, lower } from './wording';

export type TextField = 'name' | 'callIt' | 'category' | 'description' | 'price' | 'offer' | 'occasion';
export type ListField = 'benefits' | 'features' | 'objections' | 'competitors';
/** Of the first group, the one everything is written for. */
export type PeopleField = 'people' | 'pains' | 'desires' | 'language';
export type ProductField = TextField | ListField | PeopleField | ProofPoint['kind'];

interface Fact {
  /** In the middle of a sentence. */
  name: string;
  field: ProductField;
  /** What it is called where it is asked for. Left out, it is not. */
  title?: string;
  /** How to put it so that a hook can take it, with an example from the same kind of shop. */
  say?: (like: TypedExamples) => string;
  /** The field takes many things, and this is one of them. So how to put it is always said, not only once something is there. */
  among?: true;
  /** What it makes sense to ask of. Left out: of everything. */
  of?: (kind: ProductKind, like: TypedExamples) => boolean;
}

const isThing = (kind: ProductKind): boolean => kind === 'thing' || kind === 'consumable';
/** The first example that says something of this sort. */
const oneThat = ({ benefits, features }: TypedExamples, test: (text: string) => unknown): string | undefined => [...benefits, ...features].find((text) => test(text));
const aSense = (like: TypedExamples) => oneThat(like, senseIn);
const aSpan = (like: TypedExamples) => oneThat(like, (text) => perUse(like.price, [text])?.typed);

/** Every fact a line can ask for, with the slots that are made of it. */
const LIST: (Fact & { slots: string })[] = [
  { slots: 'pain painsaid painasked costly', name: 'a problem they have', field: 'pains', title: 'What bothers them', say: (like) => `Say what goes wrong, like "${lower(like.pains[0]!)}".` },
  { slots: 'quote author', name: 'a review', field: 'testimonial', title: 'A real review', say: () => 'Add one of 16 words or fewer.' },
  { slots: 'senses sense senserun', name: 'what it smells, tastes or feels like', field: 'benefits', title: 'What it smells or tastes like', say: (like) => `Like "${aSense(like)}".`, among: true, of: (_, like) => !!aSense(like) },
  { slots: 'lasting unitprice sum', name: 'how long one lasts', field: 'features', title: 'How long one lasts', say: (like) => `Like "${aSpan(like)}". The price becomes a small sum.`, among: true, of: (_, like) => !!aSpan(like) },
  { slots: 'made maderun madeby mademore place', name: 'who makes it, and where', field: 'features', title: 'Who makes it, and where', say: (like) => `Like "${oneThat(like, makingIn) ?? 'Made by hand in Bristol'}".`, among: true, of: isThing },
  { slots: 'contents inside without', name: 'what is in it', field: 'features', title: 'What is in it, or what is not', say: (like) => { const inside = oneThat(like, isInside); return inside ? `Like "${inside}".` : 'What it is made of, or what you left out of it.'; }, among: true, of: isThing },
  { slots: 'claim happens difference contrast', name: 'what it does', field: 'benefits', title: 'What it does for them', say: (like) => `What somebody notices when they use it, like "${like.benefits.find((b) => (does(b) || isWhole(b)) && !senseIn(b)) ?? like.benefits[0]}".`, among: true },
  { slots: 'competitor rivals', name: 'what they use instead', field: 'competitors', title: 'What they use today', say: (like) => `Name a kind of thing, like "${like.competitors[0]}".` },
  { slots: 'audience', name: 'who it is for', field: 'people', title: 'Who it is for', say: (like) => `Name them as people, like "${lower(like.people)}".` },
  { slots: 'language', name: 'their own words', field: 'language', title: 'Their own words', say: () => 'Add a sentence of 14 words or fewer.' },
  { slots: 'price', name: 'the price', field: 'price', title: 'The price', say: (like) => `Put the amount with its currency, like "${like.price}".` },
  { slots: 'agift occasion', name: 'whether it is a present', field: 'occasion', title: 'What people buy it for', say: () => 'A date or a present, like "Christmas" or "birthdays".', of: (_, like) => !!like.occasion },
  { slots: 'orderby', name: 'the last day to order', field: 'occasion', title: 'The last day to order', say: () => 'Like "Christmas, last orders 18 December".', among: true, of: (_, like) => !!like.occasion },
  { slots: 'crowd rating reviews stat number', name: 'a rating or a number', field: 'stat', title: 'A rating, or how many bought it', say: () => 'Like "4.9 out of 5 from 212 reviews".' },
  { slots: 'objection doubt reply answer', name: 'a doubt that your facts answer', field: 'objections', title: 'What makes them hesitate', say: (like) => `One short doubt, like "${lower(like.objections[0]!)}". Its answer has to be among your facts.` },
  { slots: 'terms', name: 'a guarantee', field: 'guarantee', title: 'A guarantee' },
  { slots: 'offer', name: 'an offer', field: 'offer', title: 'An offer', say: (like) => `A price for several, a discount or a date, like "${like.offer}".` },
  { slots: 'bundle each share', name: 'a price for several', field: 'offer' },
  { slots: 'athing opening', name: 'the kind of thing it is', field: 'category', title: 'The kind of product', say: () => 'One word for it, like "candle" or "jumper".', of: isThing },
  { slots: 'badge', name: 'an award, a test or an article', field: 'award' }, { slots: 'outcome', name: 'what they want', field: 'desires' }, { slots: 'ingredient', name: 'what it is made of', field: 'features' },
  { slots: 'time', name: 'how long it takes', field: 'benefits' }, { slots: 'product title', name: 'the name', field: 'name' },
];
/** By slot. Slots that are made of the same thing share one fact. */
export const FACTS: Record<string, Fact> = Object.fromEntries(LIST.flatMap(({ slots, ...fact }) => slots.split(' ').map((slot) => [slot, fact])));

export const PROOF_KINDS: readonly ProofPoint['kind'][] = ['testimonial', 'stat', 'guarantee', 'award', 'study', 'press'];
export const isProof = (field: string | null): field is ProofPoint['kind'] => PROOF_KINDS.includes(field as ProofPoint['kind']);

/** What is typed in a field already. */
export function textsIn(product: Product, field: ProductField): string[] {
  const { audiences, proof } = product;
  const texts = isProof(field) ? proof.filter((p) => p.kind === field).map((p) => p.text)
    : field === 'people' ? audiences.map((a) => a.name)
    : field === 'pains' || field === 'desires' || field === 'language' ? audiences.flatMap((a) => a[field])
    : [product[field] ?? ''].flat();
  return texts.filter((t) => t.trim());
}

export interface Gap {
  title: string;
  field: ProductField;
  /** How many more hooks it opens up. */
  lines: number;
  /** How to put it, when that is not plain from the title. */
  say: string | null;
}

/** What would open up more hooks, most first. */
export function gapsIn(product: Product, facts: Facts): Gap[] {
  const counts = new Map<Fact, number>();
  for (const pattern of PATTERNS.filter((p) => isOffered(p.id) && suits(p.id, facts.kind))) {
    pattern.verbal.forEach((template, line) => {
      const values = valuesFor(pattern, line, facts);
      // Somebody who told half of it is not asked again.
      const isKnown = (fact: Fact) => Object.keys(FACTS).some((slot) => FACTS[slot] === fact && values[slot]?.length);
      const [missing, ...more] = new Set(missingSlots(template, values).map((slot) => FACTS[slot]!));
      if (missing && !more.length && !isKnown(missing)) counts.set(missing, (counts.get(missing) ?? 0) + 1);
    });
  }
  const like = examplesOf(product);
  return [...counts].flatMap(([{ title, field, say, among, of }, lines]) => {
    if (!title || (of && !of(facts.kind, like))) return [];
    const tried = !among && textsIn(product, field).length > 0;
    return [{ title, field, lines, say: tried ? `No hook can take it as it is. ${say?.(like) ?? ''}`.trim() : among ? say!(like) : null }];
  }).sort((a, b) => b.lines - a.lines);
}

/** How much of what a hook can ask for is known, 0..1. */
export function shareKnown(product: Product, facts: Facts): number {
  const ready = new Set(readyLines({ facts, awareness: facts.awareness, platforms: [] }).map((l) => `${l.pattern.id}/${l.line}`)).size;
  const open = gapsIn(product, facts).reduce((sum, gap) => sum + gap.lines, 0);
  return ready / Math.max(1, ready + open);
}

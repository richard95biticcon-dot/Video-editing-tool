/** The product page as the hooks and angles see it: which field answers which fact, and what would open up more. */
import type { Product, ProofPoint } from '@cutroom/core';
import type { Facts } from './facts';
import { unlocks } from './hooks';

export type TextField = 'name' | 'callIt' | 'category' | 'description' | 'price' | 'offer';
export type ListField = 'benefits' | 'features' | 'objections' | 'competitors';
/** Of the first group, the one everything is written for. */
export type PeopleField = 'people' | 'pains' | 'desires' | 'language';
export type ProductField = TextField | ListField | PeopleField | ProofPoint['kind'];

interface Fact {
  /** In the middle of a sentence. */
  name: string;
  field: ProductField;
  /** The heading of its field, for the facts that are asked for on the page itself. */
  title?: string;
  /** How to put it so that a hook can take it, when there is something in the field already. */
  say?: string;
}

/** Every slot of a hook line. */
export const FACTS: Record<string, Fact> = {
  competitor: { name: 'what they use instead', field: 'competitors', title: 'What they use today', say: 'Name a kind of thing, like "plastic bottles".' },
  pain: { name: 'a problem they have', field: 'pains', title: 'What bothers them', say: 'Say what goes wrong, like "eggs stick to the pan".' },
  audience: { name: 'who it is for', field: 'people', title: 'Who it is for', say: 'Name them as people, like "home cooks".' },
  objection: { name: 'a doubt', field: 'objections', title: 'What makes them hesitate', say: 'Put one short doubt, like "it\'s too heavy".' },
  price: { name: 'the price', field: 'price', title: 'The price', say: 'Put the amount with its currency.' },
  benefit: { name: 'a benefit', field: 'benefits', title: 'What it does for them', say: 'Say one of them in nine words or fewer.' },
  quote: { name: 'a review', field: 'testimonial', title: 'A real review', say: 'Add one of 16 words or fewer.' },
  guarantee: { name: 'a guarantee', field: 'guarantee', title: 'A guarantee' },
  offer: { name: 'an offer', field: 'offer', title: 'An offer' },
  language: { name: 'their own words', field: 'language', title: 'Their own words', say: 'Add a sentence of 14 words or fewer.' },
  outcome: { name: 'what they want', field: 'desires' }, ingredient: { name: 'what it is made of', field: 'features' }, rating: { name: 'a rating', field: 'stat' }, reviews: { name: 'the number of reviews', field: 'stat' },
  number: { name: 'a real number', field: 'stat' }, time: { name: 'how long it takes', field: 'benefits' }, product: { name: 'the name', field: 'name' },
};

export const PROOF_KINDS: readonly ProofPoint['kind'][] = ['testimonial', 'stat', 'guarantee', 'award', 'study', 'press'];
export const isProof = (field: string | null): field is ProofPoint['kind'] => PROOF_KINDS.includes(field as ProofPoint['kind']);

/** What is typed in a field already. */
export function textsIn(product: Product, field: ProductField): string[] {
  const { audiences, proof } = product;
  const texts = isProof(field) ? proof.filter((p) => p.kind === field).map((p) => p.text)
    : field === 'people' ? audiences.map((a) => a.name)
    : field === 'pains' || field === 'desires' || field === 'language' ? audiences.flatMap((a) => a[field])
    : [product[field]].flat();
  return texts.filter((t) => t.trim());
}

export interface Gap extends Required<Pick<Fact, 'title' | 'field'>> {
  /** How many more hooks it opens up. */
  lines: number;
  /** Something is there, in words that no line can take: how to put it. */
  say: string | null;
}

/** What would open up more hooks, most first. */
export const gapsIn = (product: Product, facts: Facts): Gap[] => unlocks(facts).flatMap(({ slot, lines }) => {
  const { title, field, say = null } = FACTS[slot] ?? {};
  return title && field ? [{ title, field, lines, say: textsIn(product, field).length ? say : null }] : [];
});

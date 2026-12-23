/** Facts about a product read by Claude from a page, reviews or notes. */
import type { Product, ProductPage } from '@cutroom/core';
import { z } from 'zod';
import { ask, askCost, material } from '../../../ai/claude';
import { isIn, type FactField, type FoundFact, type FoundPeople } from '../craft/found';
import { sameLine } from '../craft/wording';
import { awarenessGuide } from './craft';

const SYSTEM = `You read product pages, reviews and notes for the person who will make the ads. You collect facts. You do not write copy, and you never add anything that is not there: every fact you return ends up in front of customers, and an invented one can cost the advertiser their account.

Fields
- name: the full name of the product.
- callIt: what people would call it in the middle of a sentence, for example "the Halden pan".
- category: what kind of thing it is, in one or two words.
- price: as written.
- offer: a discount, bundle or deadline that is running now. Free shipping and return terms are not an offer.
- occasion: the day people buy it for as a present, such as Christmas, with the last day to order when it is given: "Christmas, last orders 18 December".
- description: one or two plain sentences saying what it is and what it does.
- benefits: what it does for people. Something you could film happening. Short: "Eggs slide right off".
- features: materials, parts, numbers and methods. What makes it work.
- competitors: the kinds of things people use instead, never brand names.
- objections: doubts people have, in their words. Look at low reviews and at questions on the page.
- proof: reviews word for word, ratings with their number, guarantees, awards, studies, press. Give proof_kind and source. Take the three to six most specific reviews, not the friendliest.
- pains: what goes wrong for people today, as they would say it: "eggs stick to the pan".
- desires: what they want instead.
- language: striking phrases from reviews or comments, word for word.

For every fact
- text: the fact, short and plain. For reviews and language, the exact words.
- evidence: the words it comes from, copied exactly from the material, at most 25 words.
- Leave out fields the material says nothing about.

people: one to three groups who buy this, only when the material shows them. Each with a name a neighbour would understand ("people who cook every evening"), their pains, desires and phrases from the material, how much they know, and in why the evidence for it.

How much people know
${awarenessGuide}`;

const FIELDS = ['name', 'callIt', 'category', 'price', 'offer', 'occasion', 'description', 'benefits', 'features', 'objections', 'competitors', 'proof', 'pains', 'desires', 'language'] as const satisfies FactField[];
const fact = z.object({
  field: z.enum(FIELDS), text: z.string(),
  proof_kind: z.enum(['testimonial', 'stat', 'award', 'study', 'press', 'guarantee']).nullable().describe('Only for proof.'),
  source: z.string().describe('For proof: where it can be checked. Else empty.'), evidence: z.string(),
});
const people = z.object({ name: z.string(), pains: z.array(z.string()), desires: z.array(z.string()), language: z.array(z.string()), awareness: z.enum(['unaware', 'problem', 'solution', 'product', 'most']), why: z.string() });
const schema = z.object({ facts: z.array(fact), people: z.array(people) });

const LIMITS: Partial<Record<FactField, number>> = { name: 200, callIt: 80, category: 200, price: 100, offer: 500, occasion: 200, description: 6000 };

/** One finished fact. It starts ticked only when the words it was read from are really there. */
export function readFact(item: unknown, text: string): FoundFact | null {
  const { data } = fact.safeParse(item);
  const words = data?.text.trim();
  if (!data || !words) return null;
  const evidence = data.evidence.trim();
  return {
    id: `${data.field}:${sameLine(words)}`, field: data.field, text: words.slice(0, LIMITS[data.field] ?? 600), evidence: evidence && sameLine(evidence) !== sameLine(words) ? evidence : null, by: 'claude', on: isIn(evidence || words, text),
    ...(data.field === 'proof' ? { kind: data.proof_kind ?? 'testimonial', source: data.source.trim().slice(0, 500) } : {}),
  };
}

const promptFor = (page: ProductPage, product: Product): string => [
  material(page.url || 'text the person pasted', [`Title: ${page.title}`, `Description: ${page.description}`, `Brand: ${page.brand}`, `Price: ${page.price}`, `Rating: ${page.rating}`, page.text].join('\n')),
  page.reviews.length ? material('reviews', page.reviews.map((r) => `- ${r}`).join('\n')) : '',
  product.name && sameLine(product.name) !== sameLine(page.title) ? `The product is "${product.name}".` : '',
  'Collect the facts.',
].filter(Boolean).join('\n\n');

/** The more there is to read, the more is found, up to a point. */
export function factsCost(page: ProductPage, product: Product): number {
  const prompt = promptFor(page, product);
  return askCost({ system: SYSTEM, prompts: [prompt], answer: Math.min(9000, 1500 + prompt.length) });
}

export async function askForFacts(page: ProductPage, product: Product, { signal, onFact }: { signal: AbortSignal; onFact: (fact: FoundFact) => void }): Promise<FoundPeople[]> {
  const text = [page.title, page.description, page.price, page.rating, ...page.reviews, page.text].filter(Boolean).join('\n');
  const seen = new Set<string>();
  const take = (items: unknown[]) => {
    for (const item of items) {
      const found = readFact(item, text);
      if (!found || seen.has(found.id)) continue;
      seen.add(found.id);
      onFact(found);
    }
  };
  const reply = await ask({ purpose: 'ads-product', system: SYSTEM, prompt: promptFor(page, product), schema, signal, onItems: take });
  take(reply.facts);
  return reply.people.filter((p) => p.name.trim()).slice(0, 3).map((p) => ({ ...p, name: p.name.trim().slice(0, 200), on: true }));
}

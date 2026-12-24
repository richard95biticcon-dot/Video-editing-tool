import { emptyProduct, type Product } from '@cutroom/core';
import { expect, it } from 'vitest';
import { callIt, factsOf, fill, labelFor, missingSlots, sayFor } from './facts';

const product = (over: Partial<Product>): Product => ({ ...emptyProduct(), name: 'Halden 26 cm carbon steel pan', ...over });
const proof = (kind: Product['proof'][number]['kind'], text: string) => ({ id: text, kind, text, source: '' });

it('knows only what was typed', () => {
  const facts = factsOf(emptyProduct());
  expect(Object.values(facts.slots).flat()).toEqual([]);
  expect(facts).toMatchObject({ product: 'it', rating: null, reviews: null, guarantee: null, mechanism: null, quick: null, awareness: 'problem' });
});

it('reads ratings, reviews and terms out of the proof', () => {
  const facts = factsOf(product({ proof: [proof('stat', '4,8 out of 5 from 2,140 reviews'), proof('testimonial', '"Eggs slide off."'), proof('guarantee', '100 days to return it'), proof('award', 'Red Dot 2026')] }));
  expect(facts).toMatchObject({ rating: '4.8', reviews: '2,140' });
  expect(facts.quotes[0]!.text).toBe('Eggs slide off.');
  expect(facts.badges.map((b) => b.text)).toEqual(['Red Dot 2026']);
});

it('puts the words of the chosen audience first', () => {
  const audiences = [{ id: 'a', name: 'Home cooks', pains: ['Stuck eggs'], desires: [], language: [], awareness: 'solution' as const }, { id: 'b', name: 'Campers', pains: ['Heavy bags'], desires: [], language: [], awareness: 'unaware' as const }];
  expect(factsOf(product({ audiences })).slots.pain[0]).toBe('stuck eggs');
  expect(factsOf(product({ audiences }), 'b')).toMatchObject({ awareness: 'unaware', slots: { pain: ['heavy bags', 'stuck eggs'], audience: ['campers', 'home cooks'] } });
});

it('finds the feature that explains, not the one that measures', () => {
  expect(factsOf(product({ features: ['1.4 kg', 'Oven safe to 260 °C', 'Made of carbon steel'] })).mechanism).toBe("It's made of carbon steel.");
  expect(factsOf(product({ features: ['1.4 kg'] })).mechanism).toBeNull();
});

it('tells what kind of product it is', () => {
  expect(factsOf(product({})).kind).toBe('thing');
  expect(factsOf(product({ name: 'Tidyfox', category: 'Budgeting app' })).kind).toBe('software');
  expect(factsOf(product({ name: 'Calm magnesium gummies' })).kind).toBe('consumable');
});

it('fills a template completely or not at all', () => {
  const values = { pain: ['stuck eggs', 'scrubbing'], product: ['the Halden pan'] };
  expect(fill('{pain}? Try {product}.', values)).toBe('Stuck eggs? Try the Halden pan.');
  expect(fill('{pain}? Try {product}.', values, 1)).toBe('Scrubbing? Try the Halden pan.');
  expect(fill('{pain} for {price}', values)).toBeNull();
  expect(missingSlots('{pain} for {price} or {price}', values)).toEqual(['price']);
});

it('says a line of the library the way this shop would', () => {
  const say = (over: Partial<Product>, template: string) => { const facts = factsOf(product(over)); return sayFor(template, { ...facts.slots, ...facts.known }, facts); };
  expect(say({ price: '£79' }, 'Go have a look at {product}.')).toBe('Go and have a look at the Halden pan.');
  expect(say({ price: '$79' }, 'Go have a look at {product}.')).toBe('Go have a look at the Halden pan.');
  expect(say({ name: 'Linen bed sheets', price: '£120' }, "This is {product}. It's {price}.")).toBe("These are the linen bed sheets. They're £120.");
  expect(say({ competitors: ['cast iron'] }, 'There are {rivals}.')).toBe("There's cast iron.");
});

it('gives the problem to whoever the line is about', () => {
  const facts = factsOf(product({ audiences: [{ id: 'a', name: 'Renters', pains: ['Sprays give me a headache'], desires: [], language: [], awareness: 'problem' }] }));
  const say = (template: string) => sayFor(template, facts.slots, facts);
  expect(say('If you can live with {pain}, keep your money.')).toBe('If you can live with sprays giving you a headache, keep your money.');
  expect(say("I told everyone I'd fixed {pain}. I hadn't.")).toBe("I told everyone I'd fixed sprays giving me a headache. I hadn't.");
  expect(say('My whole plan for {pain} was denial.')).toBe('My whole plan for sprays giving me a headache was denial.');
  expect(say("If you're dealing with {pain}, there's one thing I'd stop doing today.")).toContain('giving you a headache');
  expect(say('I want {outcome}.')).toBeNull();
});

it('takes the first text for the screen whose facts are known', () => {
  const label = (over: Partial<Product>) => { const facts = factsOf(product(over)); return labelFor('{title}, {price} | {title}', { ...facts.slots, ...facts.known }, facts); };
  expect([label({ price: '$79' }), label({})]).toEqual(['Halden pan, $79', 'Halden pan']);
});

it('uses the spoken name somebody typed', () => {
  expect(callIt({ name: 'Halden 26 cm carbon steel pan', callIt: '' })).toBe('the Halden pan');
  expect(callIt({ name: 'Halden 26 cm carbon steel pan', callIt: 'the Halden' })).toBe('the Halden');
});

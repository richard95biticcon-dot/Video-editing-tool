import { emptyProduct, type Product } from '@cutroom/core';
import { expect, it } from 'vitest';
import { callIt, factsOf, fill, missingSlots } from './facts';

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

it('uses the spoken name somebody typed', () => {
  expect(callIt({ name: 'Halden 26 cm carbon steel pan', callIt: '' })).toBe('the Halden pan');
  expect(callIt({ name: 'Halden 26 cm carbon steel pan', callIt: 'the Halden' })).toBe('the Halden');
});

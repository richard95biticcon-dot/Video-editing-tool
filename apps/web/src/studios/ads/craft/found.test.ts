import { emptyProduct, type Product } from '@cutroom/core';
import { expect, it } from 'vitest';
import { alreadyThere, factsFrom, isIn, withFacts, type FoundFact } from './found';
import { readPage } from './page';

const page = { url: 'https://halden.example/pan', title: 'Halden carbon steel pan', brand: 'Halden', price: '$79', images: [], rating: '4.8 (2,140 reviews)', description: 'A pan that heats fast.', reviews: ['My eggs slide right off.', 'No more scrubbing!'], text: 'Free returns for 100 days. 1.4 kg.' };
const facts = factsFrom(readPage(page));
const none = { who: '', bothers: '', awareness: 'problem' as const };

it('fills an empty product with what was agreed to', () => {
  const next = withFacts(emptyProduct(), facts, [], { who: 'Home cooks', bothers: 'Eggs stick\nPans wear out', awareness: 'solution' });
  expect(next).toMatchObject({ name: 'Halden carbon steel pan', price: '$79', benefits: ['Heats fast'], features: ['1.4 kg'] });
  expect(next.proof!.map((p) => p.kind)).toEqual(['stat', 'guarantee', 'testimonial', 'testimonial']);
  expect(next.audiences).toEqual([{ id: '', name: 'Home cooks', pains: ['Eggs stick', 'Pans wear out', 'scrubbing'], desires: ['eggs that slide right off'], language: [], awareness: 'solution' }]);
});

it('leaves out what was switched off, and what is there already', () => {
  const product: Product = { ...emptyProduct(), name: 'My name', benefits: ['heats FAST!'], audiences: [{ id: 'a', name: 'Campers', pains: ['Weight'], desires: [], language: [], awareness: 'unaware' }] };
  const next = withFacts(product, facts.map((f) => ({ ...f, on: f.field !== 'name' })), [], none);
  expect(next.name).toBeUndefined();
  expect(next.benefits).toEqual(['heats FAST!']);
  expect(next.audiences).toMatchObject([{ id: 'a', name: 'Campers', pains: ['Weight', 'scrubbing'], awareness: 'unaware' }]);
});

it('says what a fact would replace', () => {
  const price = facts.find((f) => f.field === 'price') as FoundFact;
  expect(alreadyThere({ ...emptyProduct(), price: '$99' }, price)).toEqual({ same: false, replaces: '$99' });
  expect(alreadyThere({ ...emptyProduct(), price: '$79' }, price)).toEqual({ same: true, replaces: null });
  expect(alreadyThere(emptyProduct(), price)).toEqual({ same: false, replaces: null });
});

it('does not offer once more what a longer line says already', () => {
  const [weight] = facts.filter((f) => f.field === 'features');
  expect(alreadyThere({ ...emptyProduct(), benefits: ['Only 1.4 kg, so one hand is enough'] }, weight!).same).toBe(true);
  expect(alreadyThere({ ...emptyProduct(), features: ['11.4 kg'] }, weight!).same).toBe(false);
});

it('finds quoted words, and notices invented ones', () => {
  expect(isIn('my eggs slide right off', page.reviews.join(' '))).toBe(true);
  expect(isIn('Eggs slide off right', page.reviews.join(' '))).toBe(true);
  expect(isIn('Rated best pan of 2025 by chefs', page.text)).toBe(false);
});

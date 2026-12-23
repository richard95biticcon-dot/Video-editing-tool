import { expect, it } from 'vitest';
import { emptyProduct } from './defaults';
import { authorIn, reviewCard, reviewIn, reviewOf } from './reviews';

const product = {
  ...emptyProduct(),
  proof: [
    { id: 'n', kind: 'stat' as const, text: '4.9 out of 5 from 212 reviews', source: 'page' },
    { id: 'p', kind: 'testimonial' as const, text: '“My whole flat smells like a cabin.”', source: 'Priya' },
    { id: 't', kind: 'testimonial' as const, text: 'Third order. That says it.', source: 'Trustpilot' },
  ],
};

it('names a customer, and never the place where the review was', () => {
  expect(['Priya', 'Review by Anna, March 2026', 'Sam, about Biscuit', 'Anna K.', 'a review from Tom'].map(authorIn)).toEqual(['Priya', 'Anna', 'Sam', 'Anna K.', 'Tom']);
  expect(['App Store', 'Trustpilot', 'page', 'Review', ''].map(authorIn)).toEqual([null, null, null, null, null]);
});

it('finds a review by its id, by its words, and in the line that reads it out', () => {
  expect([reviewOf(product, 'p')?.id, reviewOf(product, 'third order, that says it')?.id, reviewOf(product, 'n')?.id, reviewOf(product, 'Best candle ever!'), reviewOf(product, null)]).toEqual(['p', 't', undefined, undefined, undefined]);
  expect(reviewIn(product, '"My whole flat smells like a cabin." That\'s Priya, in a review.')?.id).toBe('p');
  expect(reviewIn(product, 'It is £28.')).toBeUndefined();
});

it('shows stars only where the line below says whose they are', () => {
  const [, priya, other] = product.proof;
  expect(reviewCard(priya!, '4.9 out of 5, 212 reviews')).toEqual({ text: 'My whole flat smells like a cabin.', name: 'Priya', about: '4.9 out of 5, 212 reviews', stars: 4.9, source: 'Priya' });
  expect(reviewCard(priya!, 'Priya, in a review')).toMatchObject({ name: 'Priya', about: '', stars: 0 });
  expect(reviewCard(priya!, '"Smells like a cabin."')).toMatchObject({ name: 'Priya', about: '', stars: 0 });
  // Without a name the line takes its place, because nothing stands under a name that is not there.
  expect(reviewCard(other!, '4.9 out of 5')).toMatchObject({ name: '4.9 out of 5', about: '', stars: 4.9 });
});

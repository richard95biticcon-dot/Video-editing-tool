import { expect, it } from 'vitest';
import { asLink, claims, readPage, rivalsIn } from './page';

const page = {
  url: 'https://www.halden.example/pan', title: 'Halden 26 cm carbon steel pan | Halden', brand: 'Halden', price: '$79.00', images: [], rating: '4.8 (2,140 reviews)',
  description: 'A lighter pan that gets hotter than cast iron and turns naturally non-stick.',
  reviews: ['My eggs slide right off after a week.', 'Half the weight of my cast iron. No more scrubbing!'],
  text: 'Halden carbon steel pan. 1.4 kg. Pre-seasoned. Oven safe to 260 °C. Free returns for 100 days. 20% off until Sunday. Add to cart. We use cookies.',
};

it('sorts what a shop page says', () => {
  expect(readPage(page)).toEqual({
    name: 'Halden 26 cm carbon steel pan', callIt: 'the Halden pan', brand: 'Halden', price: '$79', offer: '20% off until Sunday',
    description: page.description,
    benefits: ['Gets hotter than cast iron', 'Turns naturally non-stick'],
    features: ['1.4 kg', 'Pre-seasoned', 'Oven safe to 260 °C'],
    competitors: ['cast iron'],
    proof: [
      { kind: 'stat', text: '4.8 out of 5 from 2,140 reviews', source: 'halden.example' },
      { kind: 'guarantee', text: 'Free returns for 100 days', source: 'halden.example' },
      { kind: 'testimonial', text: 'My eggs slide right off after a week.', source: 'Review on halden.example' },
      { kind: 'testimonial', text: 'Half the weight of my cast iron. No more scrubbing!', source: 'Review on halden.example' },
    ],
    pains: ['scrubbing'], desires: ['eggs that slide right off after a week'],
  });
});

it('copes with a page that says nothing', () => {
  const empty = readPage({ ...page, title: 'Shop', brand: '', price: '', rating: '', description: '', reviews: [], text: '' });
  expect(empty).toMatchObject({ price: '', proof: [], benefits: [], features: [], competitors: [] });
});

it('does not take a rating for something the product does', () => {
  const lamp = readPage({ ...page, description: '', reviews: [], rating: '4.7 out of 5, 812 reviews', text: 'Dims by itself\n4.7 out of 5, 812 reviews\n★ 4.7/5' });
  expect(lamp).toMatchObject({ benefits: ['Dims by itself'], proof: [{ kind: 'stat', text: '4.7 out of 5 from 812 reviews' }] });
});

it('finds what the page compares itself with', () => {
  expect(rivalsIn('Lighter than cast iron. Better than ever. Instead of plastic bags, use this. Faster than you think.')).toEqual(['cast iron', 'plastic bags']);
});

it('leaves menus and long paragraphs out of the claims', () => {
  expect(claims('• Heats evenly • Add to cart\nHeats evenly.\nFree shipping | A pan with a very long story that goes on and on until nobody remembers how it even began')).toEqual(['Heats evenly', 'Free shipping']);
});

it('reads an address the way people type it', () => {
  expect(asLink('halden.example/pan')).toBe('https://halden.example/pan');
  expect(asLink(' https://halden.example ')).toBe('https://halden.example/');
  expect(asLink('halden pan')).toBeNull();
  expect(asLink('pan')).toBeNull();
});

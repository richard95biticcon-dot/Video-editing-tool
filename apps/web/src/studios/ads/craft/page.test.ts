import { expect, it } from 'vitest';
import { asLink, claims, priceIn, quotesIn, readPage, rivalsIn } from './page';

const page = {
  url: 'https://www.halden.example/pan', title: 'Halden 26 cm carbon steel pan | Halden', brand: 'Halden', price: '$79.00', images: [], rating: '4.8 (2,140 reviews)',
  description: 'A lighter pan that gets hotter than cast iron and turns naturally non-stick.',
  reviews: ['My eggs slide right off after a week.', 'Half the weight of my cast iron. No more scrubbing!'],
  text: 'Halden carbon steel pan. 1.4 kg. Pre-seasoned. Oven safe to 260 °C. Free returns for 100 days. 20% off until Sunday. Add to cart. We use cookies.',
};

it('sorts what a shop page says', () => {
  expect(readPage(page)).toEqual({
    name: 'Halden 26 cm carbon steel pan', callIt: 'the Halden pan', brand: 'Halden', price: '$79', offer: '20% off until Sunday', occasion: '',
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

it('reads the page of a small shop: the scent under its heading, the price for several, and who said what', () => {
  const candle = readPage({
    url: 'https://amberandoak.example/fig', title: 'Fig & Cedar candle', brand: 'Amber & Oak', price: '£28.00', images: [], rating: '', description: '',
    reviews: ['My whole flat smells like a cabin.', 'I bought it for the jar and stayed for the smell.'], reviewers: { 'My whole flat smells like a cabin.': 'Priya' },
    headings: ['What it smells like', 'What is in it', 'What people say', 'Good to know'],
    text: ['Fig & Cedar', '£28 or three for £72. Free UK shipping over £40.', 'What it smells like', 'Fig leaf first, then cedar, and a little smoke at the end, like the morning after a bonfire.', 'What is in it', 'Soy wax, no paraffin', 'Burns for 50 hours', 'What people say',
      'My whole flat smells like a cabin.Priya', 'I bought it for the jar and stayed for the smell. Ellen', 'Good to know', 'Sent within two working days. If it arrives broken, we send another one. Returns within 30 days.'].join('\n'),
  });
  expect(candle).toMatchObject({
    price: '£28', offer: 'Three for £72',
    benefits: ['Smells of fig leaf first, then cedar, and a little smoke at the end, like the morning after a bonfire'],
    features: ['Soy wax, no paraffin', 'Burns for 50 hours', 'Sent within two working days', 'Free UK shipping over £40'],
  });
  expect(candle.proof).toEqual([
    { kind: 'guarantee', text: 'If it arrives broken, we send another one', source: 'amberandoak.example' }, { kind: 'guarantee', text: 'Returns within 30 days', source: 'amberandoak.example' },
    { kind: 'testimonial', text: 'My whole flat smells like a cabin.', source: 'Review by Priya on amberandoak.example' }, { kind: 'testimonial', text: 'I bought it for the jar and stayed for the smell.', source: 'Review on amberandoak.example' },
  ]);
});

it('reads a note that somebody typed for themselves', () => {
  const text = 'Fig & Cedar, 220 g, 28 pounds. Three for 72. Free UK shipping over 40. Soy wax, cotton wick, burns 50 hours.\nReviews: "My whole flat smells like a cabin" (Priya), "Third order. That says it" (Tom)';
  const quotes = quotesIn(text);
  expect(quotes).toEqual({ reviews: ['My whole flat smells like a cabin', 'Third order. That says it'], reviewers: { 'My whole flat smells like a cabin': 'Priya', 'Third order. That says it': 'Tom' } });
  expect(readPage({ url: '', title: 'Fig & Cedar', brand: '', price: '£28', images: [], rating: '', description: '', ...quotes, text })).toMatchObject({ offer: 'Three for £72', benefits: [], features: ['Soy wax, cotton wick, burns 50 hours', 'Free UK shipping over 40'], proof: [{ text: 'My whole flat smells like a cabin' }, { text: 'Third order. That says it' }] });
  const offer = (price: string, said: string) => readPage({ url: '', title: 'Fig & Cedar', brand: '', price, images: [], rating: '', description: '', ...quotes, text: said }).offer;
  expect([offer('28 €', 'Three for 72.'), offer('£28', 'Three for only £72.'), offer('', 'Three for 72.')]).toEqual(['Three for 72 €', 'Three for only £72', 'Three for 72']);
  expect(quotesIn('“Best pan ever” — Ana B., Leeds\n"No name here at all"\nHe said "hello there" once. The button says "Shop now" (Blue).')).toEqual({ reviews: ['Best pan ever', '"No name here at all"'], reviewers: { 'Best pan ever': 'Ana B.' } });
});

it('finds the price in a note beside other amounts, in every way of writing', () => {
  expect(['Fig & Cedar, 220 g, 28 pounds. Three for 72.', 'Save £10 today. Fig & Cedar, £28, free delivery over £40', 'Was £38, now £28', '£28 instead of £38', 'Feige & Zeder, 1.299,00 €', 'Burns 50 hours'].map(priceIn))
    .toEqual(['£28', '£28', '£28', '£28', '1.299,00 €', '']);
});

it('finds the last day to order, and does not take it for something the product does', () => {
  const read = (text: string) => { const { occasion, offer, benefits, features } = readPage({ ...page, description: '', reviews: [], text }); return { occasion, offer, said: [...benefits, ...features] }; };
  expect(read('Burns for 50 hours\nOrder by 18 Dec for Christmas delivery.')).toEqual({ occasion: 'Christmas, last orders 18 December', offer: '', said: ['Burns for 50 hours'] });
  expect(read('Last orders for Christmas\nThursday 18 December\nBurns for 50 hours')).toEqual({ occasion: 'Christmas, last orders 18 December', offer: '', said: ['Burns for 50 hours'] });
  expect(read("Mother's Day: last posting date is Thursday.").occasion).toBe("Mother's Day, last orders Thursday");
  expect(read('Orders placed before December 19th arrive in time.').occasion).toBe('Last orders December 19th');
  for (const other of ['Order by Thursday for Saturday.', 'Order before 2pm for same-day dispatch.', 'Free delivery until 18 December.', 'Order by 18 December and get 10% off.', 'Made to order by hand in Leeds.']) expect(read(other).occasion).toBe('');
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

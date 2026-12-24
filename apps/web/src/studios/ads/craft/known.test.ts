import { emptyProduct, type Product } from '@cutroom/core';
import { examplesFor, openingsFor, SHOP_KINDS, shopKindOf } from '@cutroom/core/marketing';
import { describe, expect, it } from 'vitest';
import { inBritish } from './english';
import { examplesOf } from './examples';
import { factsOf } from './facts';
import { asLines, asTerms, bundleIn, dealOf, isBritish, isInside, makingIn, money, occasionOf, perUse, senseIn } from './known';
import { MUCH } from './testing';

const product = (over: Partial<Product>): Product => ({ ...emptyProduct(), ...over });

describe('what it is like', () => {
  it.each([
    ['Smells of fig leaf first, then cedar, then a little smoke', 'Fig leaf first. Then cedar. Then a little smoke.'],
    ['Tastes of hazelnut and dark chocolate', 'Hazelnut. Dark chocolate.'],
    ['Notes of bergamot, cedar', 'Bergamot. Cedar.'],
    ['Feels like a second skin', 'It feels like a second skin.'],
    ['Smells of fig leaf first, then cedar, and a little smoke at the end, like the morning after a bonfire', 'Fig leaf first. Then cedar. Then a little smoke at the end. Like the morning after a bonfire.'],
    ['Smells of pine, like Christmas', 'It smells of pine, like Christmas.'],
  ])('%s', (typed, said) => expect(senseIn(typed)!.lines).toBe(said));
  it('runs through the notes alone in the middle of a sentence', () => {
    expect(senseIn('Smells of fig leaf first, then cedar, and a little smoke, like the morning after a bonfire')!.run).toBe('fig leaf first, then cedar, then a little smoke');
  });
  it.each(['Soy wax, no paraffin', 'Smells good', 'Burns for 50 hours'])('is not in "%s"', (typed) => expect(senseIn(typed)).toBeNull());
  it('gives nothing to close the eyes for when it smells of nothing', () => {
    expect(factsOf(product({ name: 'Oat hand cream', benefits: ['Smells of almost nothing'] })).known.senses).toEqual([]);
  });
});

describe('what one use costs', () => {
  it.each([
    ['£28', 'Burns for 50 hours', '56p an hour', '£28 ÷ 50 hours'],
    ['£65', '12 lessons, 4 hours of video', '£5.42 a lesson', '£65 ÷ 12 lessons'],
    ['£24', 'One bag lasts a 10 kg dog about 16 days', 'about £1.50 a day', '£24 ÷ 16 days'],
    ['1.299,50 €', 'Lasts 10 years', '€129.95 a year', '1.299,50 € ÷ 10 years'],
    ['€4 a month', 'Works with 40 banks', 'about 13 cents a day', '€4 ÷ 30 days'],
  ])('%s, %s', (price, typed, text, sum) => expect(perUse(price, [typed])).toMatchObject({ text, sum }));
  it.each([['£69', 'Battery lasts 10 hours'], ['£69', 'Returns within 30 days'], ['£9', 'Lasts 2 days'], ['on request', 'Burns for 50 hours'], ['£28', 'Cotton wick']])('is not known from %s and "%s"', (price, typed) => expect(perUse(price, [typed])).toBeNull());
  it('says small money the way it is said', () => {
    expect([money('£', 0.56), money('$', 0.56), money('€', 1.5), money('£', 24)]).toEqual(['56p', '56 cents', '€1.50', '£24']);
  });
});

describe('who made it', () => {
  it('and where, and how many at a time', () => {
    expect(makingIn('Hand poured in Leeds, in batches of 60')).toEqual({ lines: 'Hand poured in Leeds. In batches of 60.', run: 'hand poured in Leeds, in batches of 60', by: 'Somebody in Leeds poured this by hand.', more: 'in batches of 60', place: 'Leeds' });
    expect(makingIn('Sewn by hand in Porto')!.by).toBe('Somebody in Porto sewed this by hand.');
  });
  it('is nobody in particular unless it was typed', () => {
    expect(makingIn('Woven in Portugal')).toMatchObject({ by: null, place: 'Portugal' });
    expect([makingIn('Made of carbon steel'), makingIn('Delivered in December'), makingIn('Hand wash only')]).toEqual([null, null, null]);
  });
  it('is not what it is made of', () => {
    expect(['Soy wax, no paraffin', '60% chicken', 'Made of carbon steel', '100% merino wool'].filter((t) => !isInside(t))).toEqual([]);
    expect(['Hand poured in Leeds', 'Half the weight of cast iron', 'Eggs slide right off', 'No wheat', 'Burns for 50 hours'].filter(isInside)).toEqual([]);
  });
});

describe('presents and dates', () => {
  const people = (name: string): Partial<Product> => ({ audiences: [{ id: 'a', name, pains: [], desires: [], language: [], awareness: 'problem' }] });
  it('come from the field for it, or from what is said about the people', () => {
    expect(occasionOf(product({ occasion: 'Christmas, last orders 18 December' }))).toEqual({ name: 'Christmas', present: true, until: '18 December' });
    expect(occasionOf(product({ ...people('People who need a present'), offer: 'Three for £72 until Christmas' }))).toEqual({ name: 'Christmas', present: true, until: null });
  });
  it('are not made up from a date in the offer, or from a wedding somebody might wear it to', () => {
    expect(occasionOf(product({ offer: 'Three for £72 until Christmas' }))).toBeNull();
    expect(occasionOf(product({ benefits: ['Good enough for a wedding'] }))).toBeNull();
  });
  it('know that Black Friday is not the last day to order', () => {
    expect(occasionOf(product({ occasion: 'Black Friday' }))).toEqual({ name: 'Black Friday', present: false, until: null });
    expect(occasionOf(product({ occasion: "Mother's Day, last orders on Thursday" }))!.until).toBe('Thursday');
    expect(occasionOf(product({ occasion: 'Christmas, last orders Thursday 18 Dec' }))!.until).toBe('18 December');
  });
  it('are a gift in America', () => {
    expect(factsOf(product({ name: 'Fig candle', price: '$28', occasion: 'Christmas' })).known.agift).toEqual(['a Christmas gift']);
    expect(factsOf(MUCH.candle).known).toMatchObject({ agift: ['a Christmas present'], orderby: ['18 December'], occasion: ['Christmas'] });
  });
});

it('works out what one of several costs, when that is less', () => {
  expect(bundleIn('Three for £72 until Christmas', '£28')).toEqual({ count: 3, text: 'Three for £72', each: '£24 each' });
  expect(bundleIn('2 for £50', '£20')).toMatchObject({ each: null });
  expect([bundleIn('Two for one', '£20'), bundleIn('Free delivery', '£20')]).toEqual([null, null]);
});

it.each([
  ['Free shipping on the first pack until 31 January', 'Free shipping on the first pack', 'Until 31 January'],
  ['20% off, ends Friday.', '20% off', 'Ends Friday'],
  ['15% off everything through Sunday', '15% off everything', 'Through Sunday'],
  ['Two for one, while stocks last', 'Two for one', 'While stocks last'],
  ['Free shipping through our app', 'Free shipping through our app', null],
  ['Save $20 if you order by Friday', 'Save $20 if you order by Friday', null],
  ['Buy two, get one free', 'Buy two, get one free', null],
  ['', '', null],
])('takes the end of an offer from the offer, and from nowhere else: %s', (offer, deal, until) => expect(dealOf(offer)).toEqual({ deal, until }));

it('says the terms to somebody', () => {
  expect(asTerms('Returns within 30 days')).toBe("You've got 30 days to send it back.");
  expect(asTerms('Free returns for 100 days')).toBe("You've got 100 days to send it back, and that's free.");
  expect(asTerms('Cancel any time in the app')).toBe('Cancel any time in the app.');
  expect(factsOf(product({ name: 'Linen bed sheets', proof: [{ id: 'g', kind: 'guarantee', text: 'Returns within 30 days', source: '' }] })).known.terms).toEqual(["You've got 30 days to send them back."]);
});

it('keeps short words of the owner short, and a sentence whole', () => {
  expect(asLines('Soy wax, no paraffin')).toBe('Soy wax. No paraffin.');
  expect(asLines('You bake your first loaf on Sunday')).toBe('You bake your first loaf on Sunday.');
});

it('answers a doubt only with a fact that speaks to it', () => {
  const { doubt, reply } = factsOf(product({ name: 'Halden pan', price: '$79', features: ['Made of carbon steel', '1.4 kg'], objections: ['Does it rust?', 'Is it heavy?', 'Is it safe?'], proof: [{ id: 'g', kind: 'guarantee', text: 'Free returns for 100 days', source: '' }] })).known;
  expect(doubt).toEqual(['Is it heavy?']);
  expect(reply![0]).toContain('1.4 kg');
});

describe('the English of the shop', () => {
  it('goes by its money and its words', () => {
    expect([MUCH.candle, MUCH.app, MUCH.pan].map(isBritish)).toEqual([true, true, false]);
    expect(isBritish(product({ name: 'Candle', description: 'Poured in Yorkshire.' }))).toBe(true);
    expect(isBritish(product({ name: 'Candle' }))).toBe(false);
  });
  it('changes words of the library, with their capital letter', () => {
    expect(inBritish('Mom found it at the store. Go have a look.')).toBe('Mum found it at the shop. Go and have a look.');
    expect(inBritish('restored')).toBe('restored');
  });
});

describe('the kind of shop', () => {
  it('goes by the kind that was typed, then the name, then the rest', () => {
    const of = (over: Partial<Product>) => shopKindOf(product(over)).id;
    expect(of({ name: 'Fig & Cedar candle', category: 'Candle' })).toBe('scent');
    expect(of({ name: 'Barley & Bone dog food' })).toBe('pet-food');
    expect(of({ name: 'Tidyfox', description: 'An app that sorts your spending.' })).toBe('app');
    expect(of({ name: 'Bread in a Weekend', category: 'Online course' })).toBe('course');
    expect(of({ name: 'Zorp' })).toBe('any');
  });
  it('gives examples in its own money, and none about a frying pan', () => {
    expect(examplesOf(MUCH.candle, 'en-US')).toMatchObject({ category: 'Candle', price: '£28' });
    expect(examplesOf(product({ name: 'Zorp' }), 'de-DE').price).toBe('€49');
    for (const { id, examples } of SHOP_KINDS.filter((k) => k.id !== 'kitchen')) expect(JSON.stringify(examples), id).not.toMatch(/\bpans?\b|cast iron/i);
    for (const { id, examples } of SHOP_KINDS) expect(JSON.stringify(examplesFor(product({ category: examples.category }), '£')), id).not.toContain('¤');
  });
  it('opens with questions about the life of the viewer, and the right animal', () => {
    expect(openingsFor(product({ name: 'Dry food for cats', category: 'Cat food' })).join(' ')).toMatch(/your cat/);
    expect(openingsFor(MUCH.dogFood).join(' ')).not.toMatch(/\{|cat/);
    for (const { id, opens } of SHOP_KINDS) expect(opens.every((q) => q.endsWith('?')), id).toBe(true);
  });
});

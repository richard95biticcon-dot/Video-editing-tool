import { describe, expect, it } from 'vitest';
import { asDoubt, asOutcome, asPain, asPeople, asPrice, asRival, asSentence, ing, keywords, overlap, secondsToSay, spokenName, spokenWords, toMe } from './wording';

describe('asPain', () => {
  it.each([
    ['stuck eggs', 'stuck eggs'],
    ['Eggs stick to the pan', 'eggs sticking to the pan'],
    ['The handle gets hot', 'the handle getting hot'],
    ['the straps are too short', 'the straps being too short'],
    ["I'm tired of scrubbing pans", 'scrubbing pans'],
    ["They can't sleep", 'not being able to sleep'],
    ['I waste money on new pans', 'wasting money on new pans'],
    ['my back hurts', 'back hurting'],
    ['I hate stuck eggs.', 'stuck eggs'],
    ['Coffee stains', 'coffee stains'],
    ['the charger cable breaks after a month', 'the charger cable breaking after a month'],
    ['scrubbing every night', 'scrubbing every night'],
    ['Serums that sit on the skin and feel sticky', 'serums that sit on the skin and feel sticky'],
    ['Sprays give me a headache', 'sprays giving you a headache'],
    ['Pillows that hurt my neck', 'pillows that hurt your neck'],
  ])('%s', (typed, thing) => expect(asPain(typed)).toBe(thing));
  it.each(['too heavy', 'it sticks', 'expensive', 'Why does it rust?', ''])('leaves out what cannot be a thing: %s', (typed) => expect(asPain(typed)).toBeNull());
});

describe('asOutcome', () => {
  it.each([
    ['eggs slide right off', 'eggs that slide right off'],
    ['My whole flat smells like a cabin', 'a whole flat that smells like a cabin'],
    ['Sleep through the night', 'a way to sleep through the night'],
    ['a pan for life', 'a pan for life'],
    ['calm mornings', 'calm mornings'],
    ['I want to cook without oil', 'a way to cook without oil'],
    ['Skin that looks awake without makeup', 'skin that looks awake without makeup'],
    ['a scent that does not give me a headache', 'a scent that does not give you a headache'],
  ])('%s', (typed, thing) => expect(asOutcome(typed)).toBe(thing));
  it.each(['Naturally non-stick', 'Oven safe', 'lightweight', 'Half the weight of cast iron'])('leaves out %s', (typed) => expect(asOutcome(typed)).toBeNull());
});

it.each([
  ['sprays giving you a headache', 'sprays giving me a headache'],
  ['never knowing what you want for your birthday', 'never knowing what I want for my birthday'],
  ["the feeling that you're late", "the feeling that I'm late"],
  ['pans you have to scrub yourself', 'pans I have to scrub myself'],
  ['stuck eggs', 'stuck eggs'],
])('says "%s" about oneself', (theirs, mine) => expect(toMe(theirs)).toBe(mine));

it('names what they use today, one of it, and refuses brands', () => {
  expect(asRival('Nonstick pans')).toBe('the nonstick pan');
  expect(asRival('toothbrushes')).toBe('the toothbrush');
  expect(asRival('cheap headphones')).toBe('the cheap headphones');
  expect(asRival('Cast iron')).toBe('cast iron');
  expect(asRival('instant coffee')).toBe('instant coffee');
  expect(asRival('a cast iron skillet')).toBe('the cast iron skillet');
  expect(asRival('Tefal')).toBeNull();
  expect(asRival('old Le Creuset')).toBeNull();
});

it('names people and prices', () => {
  expect(asPeople('Home cooks (30-45)')).toBe('home cooks');
  expect(asPeople('Everyone who cooks on gas')).toBe('people who cook on gas');
  expect(asPeople('People who sit at a desk all day')).toBe('people who sit at a desk all day');
  expect(asPeople('Premium segment')).toBeNull();
  expect(asPeople('Busy parents of small children who never get to sit down')).toBeNull();
  expect(asPrice('$79.00')).toBe('$79');
  expect(asPrice('From €29/mo')).toBe('€29 a month');
  expect(asPrice('$1,299.50')).toBe('$1,299.50');
  expect(asPrice('only 49 euros')).toBe('49 euros');
  expect(asPrice('49 EUR per month')).toBe('49 EUR a month');
  expect(asPrice('on request')).toBeNull();
});

it('writes a doubt as a sentence', () => {
  expect(asDoubt("It's just an expensive pan.")).toBe("it's just an expensive pan");
  expect(asDoubt('Too heavy')).toBe("it's too heavy");
  expect(asDoubt('expensive')).toBe("it's expensive");
  expect(asDoubt('Does it rust?')).toBe('Does it rust?');
  expect(asDoubt('Price')).toBe('what about the price?');
});

it('says a benefit out loud', () => {
  expect(asSentence('Heats evenly')).toBe('It heats evenly.');
  expect(asSentence('Save 20 minutes a day')).toBe('You save 20 minutes a day.');
  expect(asSentence('Naturally non-stick after a week')).toBe("It's naturally non-stick after a week.");
  expect(asSentence('Half the weight of cast iron')).toBe("It's half the weight of cast iron.");
  expect(asSentence('Eggs slide right off')).toBe('Eggs slide right off.');
  expect(asSentence('Oven safe to 260 °C')).toBe("It's oven safe to 260 °C.");
  expect(asSentence('A lid that locks')).toBe('You get a lid that locks.');
  expect(asSentence('Stainless handle')).toBe('Stainless handle.');
});

it.each([
  ['Halden 26 cm carbon steel pan', 'the Halden pan'],
  ['Halden Carbon Steel Pan - 10"', 'the Halden pan'],
  ['Nightcap', 'Nightcap'],
  ['Nightcap Magnesium Drink', 'the Nightcap drink'],
  ['Organic cotton sheets', 'the cotton sheets'],
  ['The Halden Pan', 'the Halden pan'],
  ['Dyson Airwrap', 'Dyson Airwrap'],
  ['Wireless charger', 'the wireless charger'],
  ['', ''],
])('calls "%s" something people would say', (title, said) => expect(spokenName(title)).toBe(said));

it('counts what is said, not what is written', () => {
  expect(spokenWords('It costs $79')).toBe(5);
  expect(spokenWords('2,140 reviews')).toBe(6);
  expect(secondsToSay('One two three. Four five six.')).toBe(2.2);
  // Where no spaces stand between words, the signs are counted, and a number among them is said as well.
  expect([spokenWords('这款煎锅用了三年依然不粘'), spokenWords('只要10秒钟就能擦干净')]).toEqual([6, 7]);
  expect(secondsToSay('这款煎锅不粘。用了三年。')).toBe(1.9);
});

it('builds -ing forms', () => {
  expect(['get', 'take', 'dry', 'die', 'stick', 'see'].map(ing)).toEqual(['getting', 'taking', 'drying', 'dying', 'sticking', 'seeing']);
});

it('compares texts by the words that matter', () => {
  expect(keywords("The eggs won't stick to the pans")).toEqual(['egg', "won't", 'stick', 'pan']);
  expect(overlap('stop scrubbing pans', 'Why did I stop with scrubbing the oven')).toBeCloseTo(2 / 3);
});

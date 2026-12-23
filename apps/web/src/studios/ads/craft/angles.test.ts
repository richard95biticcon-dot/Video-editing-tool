import { emptyProduct, type Product } from '@cutroom/core';
import { ANGLES } from '@cutroom/core/marketing';
import { expect, it } from 'vitest';
import { fitAngles, premiseFor, proofFor, STANDS_ON } from './angles';
import { factsOf } from './facts';
import { BROKEN, LITTLE, MUCH, SHOPS } from './testing';

const pan: Product = {
  ...emptyProduct(), name: 'Halden 26 cm carbon steel pan', price: '$79', competitors: ['Nonstick pans'], features: ['Made of carbon steel'],
  audiences: [{ id: 'a', name: 'Home cooks', pains: ['Eggs stick to the pan'], desires: [], language: [], awareness: 'solution' }],
};
const nothing: Product = { ...emptyProduct(), name: 'Halden pan' };
const ready = (product: Product) => fitAngles(factsOf(product)).filter((f) => f.ready).map((f) => f.pattern.id);

it('knows what every angle of the library stands on', () => {
  expect(ANGLES.filter((a) => !STANDS_ON[a.id]).map((a) => a.id)).toEqual([]);
  expect(Object.keys(STANDS_ON).filter((id) => !ANGLES.some((a) => a.id === id))).toEqual([]);
});

it('puts angles the product can back up first, for the people it is for', () => {
  const [first, ...rest] = fitAngles(factsOf(pan));
  expect(first).toMatchObject({ ready: true, stageFits: true, pattern: { id: 'us-vs-them' } });
  expect(first!.reason).toBe('They use nonstick pans today. You can say what is different: carbon steel.');
  expect(rest.findIndex((f) => !f.ready)).toBeGreaterThan(rest.findLastIndex((f) => f.ready));
  expect(proofFor(first!)).toBe('nonstick pans · carbon steel');
});

it('takes a duration for time saved only when somebody gets that time back', () => {
  const has = (benefit: string) => fitAngles(factsOf({ ...nothing, benefits: [benefit] })).find((f) => f.pattern.id === 'time-back')!.ready;
  expect(['Keeps drinks cold for 24 hours', 'The battery lasts 12 hours', 'Holds 750 ml', 'A guarantee of 30 days'].filter(has)).toEqual([]);
  expect(['Saves two hours a week', 'Dinner is done in 10 minutes', 'Dries twice as fast, or faster', 'Boils in half the time', 'Charged in under an hour'].filter((b) => !has(b))).toEqual([]);
  expect(premiseFor('time-back', factsOf({ ...nothing, benefits: ['Saves two hours a week'] }))).toBe('What they get is time: it saves two hours a week.');
});

it('does not start with time or money that nobody loses', () => {
  const bottle: Product = {
    ...emptyProduct(), name: 'Halden bottle', price: '$34', competitors: ['plastic bottles'], features: ['Double-wall insulated steel'], benefits: ['Water is still cold the next morning'],
    proof: [{ id: 'p', kind: 'stat', source: '', text: 'Keeps drinks cold for 24 hours' }], audiences: [{ id: 'a', name: 'Desk workers', pains: ['Water is warm by lunch'], desires: [], language: [], awareness: 'problem' }],
  };
  expect(ready(bottle).slice(0, 2)).toEqual(['unnamed-problem', 'new-mechanism']);
  expect(ready(bottle)).not.toContain('hidden-cost');
  expect(ready({ ...bottle, audiences: [{ ...bottle.audiences[0]!, pains: ['A new bottle every month'] }] })[0]).toBe('hidden-cost');
});

it('argues with what the owner typed: the present, the scent, the hours and the hands', () => {
  const facts = factsOf(MUCH.candle);
  expect(ready(MUCH.candle).slice(0, 2)).toEqual(['gift-worthy', 'season-moment']);
  expect(premiseFor('gift-worthy', facts)).toBe('They still need a Christmas present. This is one, for £28, and there is time until 18 December.');
  expect(premiseFor('season-moment', facts)).toBe('Talk about Christmas first and about the Fig & Cedar candle second. Say the last day to order: 18 December.');
  expect(premiseFor('up-close', facts)).toContain('fig leaf first, then cedar, then a little smoke');
  expect(premiseFor('cost-math', facts)).toBe('£28 sounds like a lot. But it burns for 50 hours, and that makes it 56p an hour.');
  expect(premiseFor('craft-and-care', facts)).toContain('hand poured in Leeds, in batches of 60');
  // What is wrong with the candles they have, not that they never know what to give.
  expect(premiseFor('failed-alternatives', facts)).toContain('"Most candles smell of nothing or give a headache."');
});

it('keeps an argument for those who can make it', () => {
  // A name and a price are enough for one good photo. Nothing else could be backed up.
  expect(ready(LITTLE.candle)).toEqual(['up-close']);
  expect(ready(LITTLE.app)).toEqual([]);
  expect(fitAngles(factsOf(MUCH.app)).map((f) => f.pattern.id)).not.toContain('up-close');
  expect(ready(MUCH.app)).not.toContain('gift-worthy');
});

it('says what is missing instead of pretending', () => {
  const fits = fitAngles(factsOf(nothing)).filter((f) => f.pattern.id !== 'up-close');
  expect(fits.every((f) => !f.ready && /^Needs .+ first\.$/.test(f.reason))).toBe(true);
  expect(fits.every((f) => f.score >= 0 && f.score <= 100)).toBe(true);
});

it('writes a whole sentence for every angle of every shop, with whatever is known', () => {
  for (const [shop, product] of [...SHOPS, ['nameless', emptyProduct()] as const]) {
    const facts = factsOf(product);
    for (const angle of ANGLES) {
      const premise = premiseFor(angle.id, facts);
      expect(premise.length, `${shop}: ${angle.id}`).toBeGreaterThan(20);
      expect(premise, `${shop}: ${angle.id}`).not.toMatch(BROKEN);
      expect(premise, `${shop}: ${angle.id}`).toMatch(/[.?!]"?$/);
    }
    for (const fit of fitAngles(facts)) expect(fit.reason, `${shop}: ${fit.pattern.id}`).not.toMatch(BROKEN);
  }
});

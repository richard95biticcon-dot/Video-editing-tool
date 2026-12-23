import { emptyProduct, type Product } from '@cutroom/core';
import { ANGLES } from '@cutroom/core/marketing';
import { expect, it } from 'vitest';
import { fitAngles, premiseFor, proofFor, STANDS_ON } from './angles';
import { factsOf } from './facts';

const pan: Product = {
  ...emptyProduct(), name: 'Halden 26 cm carbon steel pan', price: '$79', competitors: ['Nonstick pans'], features: ['Made of carbon steel'],
  audiences: [{ id: 'a', name: 'Home cooks', pains: ['Eggs stick to the pan'], desires: [], language: [], awareness: 'solution' }],
};
const nothing: Product = { ...emptyProduct(), name: 'Halden pan' };

it('knows what every angle of the library stands on', () => {
  expect(ANGLES.filter((a) => !STANDS_ON[a.id]).map((a) => a.id)).toEqual([]);
  expect(Object.keys(STANDS_ON).filter((id) => !ANGLES.some((a) => a.id === id))).toEqual([]);
});

it('puts angles the product can back up first, for the people it is for', () => {
  const [first, ...rest] = fitAngles(factsOf(pan), pan);
  expect(first).toMatchObject({ ready: true, stageFits: true, pattern: { id: 'us-vs-them' } });
  expect(first!.reason).toBe('They use the nonstick pan today and you can show why: made of carbon steel.');
  expect(rest.findIndex((f) => !f.ready)).toBeGreaterThan(rest.findLastIndex((f) => f.ready));
  expect(proofFor(first!)).toContain('nonstick pan');
});

it('takes a duration for time saved only when somebody gets that time back', () => {
  const has = (benefit: string) => fitAngles(factsOf({ ...nothing, benefits: [benefit] }), { ...nothing, benefits: [benefit] }).find((f) => f.pattern.id === 'time-back')!.must[0]!.has !== null;
  expect(['Keeps drinks cold for 24 hours', 'The battery lasts 12 hours', 'Holds 750 ml', 'A guarantee of 30 days'].filter(has)).toEqual([]);
  expect(['Saves two hours a week', 'Dinner is done in 10 minutes', 'Dries twice as fast, or faster', 'Boils in half the time', 'Charged in under an hour'].filter((b) => !has(b))).toEqual([]);
  const saves = (pain: string) => premiseFor('time-back', factsOf({ ...pan, audiences: [{ ...pan.audiences[0]!, pains: [pain] }] }));
  expect(saves('Scrubbing for ten minutes')).toContain('the time that scrubbing for ten minutes takes from them');
  expect(saves('Water is warm by lunch')).toContain('the evening they get back');
});

it('does not start with time or money that nobody loses', () => {
  const bottle: Product = {
    ...emptyProduct(), name: 'Halden bottle', price: '$34', competitors: ['plastic bottles'], features: ['Double-wall insulated steel'], benefits: ['Water is still cold the next morning'],
    proof: [{ id: 'p', kind: 'stat', source: '', text: 'Keeps drinks cold for 24 hours' }], audiences: [{ id: 'a', name: 'Desk workers', pains: ['Water is warm by lunch'], desires: [], language: [], awareness: 'problem' }],
  };
  const first = (product: Product) => fitAngles(factsOf(product), product).slice(0, 2).map((f) => f.pattern.id);
  expect(first(bottle)).toEqual(['unnamed-problem', 'new-mechanism']);
  const costly = { ...bottle, audiences: [{ ...bottle.audiences[0]!, pains: ['A new bottle every month'] }] };
  expect(first(costly)[0]).toBe('hidden-cost');
});

it('says what is missing instead of pretending', () => {
  const fits = fitAngles(factsOf(nothing), nothing);
  expect(fits.every((f) => !f.ready && /^Needs .+ first\.$/.test(f.reason))).toBe(true);
  expect(fits.every((f) => f.score >= 0 && f.score <= 100)).toBe(true);
});

it('writes a premise for every angle with whatever is known', () => {
  for (const product of [pan, nothing]) {
    for (const angle of ANGLES) {
      const premise = premiseFor(angle.id, factsOf(product));
      expect(premise.length, angle.id).toBeGreaterThan(20);
      expect(premise, angle.id).not.toMatch(/\{\w+\}|undefined|null/);
    }
  }
});

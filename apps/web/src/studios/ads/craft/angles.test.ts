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

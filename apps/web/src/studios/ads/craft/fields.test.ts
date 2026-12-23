import { emptyProduct, type Product } from '@cutroom/core';
import { expect, it } from 'vitest';
import { factsOf, missingSlots } from './facts';
import { FACTS, gapsIn, textsIn } from './fields';
import { PATTERNS } from './patterns';
import { LITTLE, MUCH } from './testing';

const bottle: Product = {
  ...emptyProduct(), name: 'Halden bottle', competitors: ['Tefal'], proof: [{ id: 'p', kind: 'guarantee', text: 'Free returns for 60 days', source: '' }],
  audiences: [{ id: 'a', name: 'People who sit at a desk all day', pains: ['Water is warm by lunch'], desires: [], language: [], awareness: 'problem' }],
};
const gaps = (product: Product) => new Map(gapsIn(product, factsOf(product)).map((gap) => [gap.field, gap]));

it('knows a field for everything a hook can ask for', () => {
  const slots = new Set(PATTERNS.flatMap((p) => [...p.verbal, ...p.onScreen]).flatMap((template) => missingSlots(template, {})));
  expect([...slots].filter((slot) => !FACTS[slot])).toEqual([]);
});

it('asks for what is missing, each in its own field, and stops when it is there', () => {
  const open = gaps(bottle);
  expect([open.has('people'), open.has('pains'), open.has('guarantee')]).toEqual([false, false, false]);
  expect([open.has('testimonial'), open.has('language'), open.has('price')]).toEqual([true, true, true]);
  expect(gaps({ ...bottle, price: '$34' }).has('price')).toBe(false);
});

it('says how to put what is there in words that no hook can take', () => {
  expect(gaps(bottle).get('competitors')!.say).toContain('kind of thing');
  expect(gaps({ ...bottle, competitors: [] }).get('competitors')!.say).toBeNull();
  expect(gaps({ ...bottle, audiences: [{ ...bottle.audiences[0]!, name: 'Premium segment' }] }).get('people')!.say).toContain('Name them as people');
});

it('asks a shop for candles what a candle needs, with examples of candles', () => {
  const open = gapsIn(LITTLE.candle, factsOf(LITTLE.candle));
  const say = (title: string) => open.find((gap) => gap.title === title)?.say;
  expect(say('What it smells or tastes like')).toContain('fig leaf');
  expect(say('How long one lasts')).toContain('50 hours');
  expect(open.map((gap) => gap.field)).toContain('occasion');
  expect(gapsIn(MUCH.candle, factsOf(MUCH.candle)).map((gap) => gap.title)).not.toContain('What it smells or tastes like');
  expect(JSON.stringify(open)).not.toMatch(/\bpans?\b/);
});

it('finds what is typed in a field', () => {
  expect(textsIn(bottle, 'people')).toEqual(['People who sit at a desk all day']);
  expect(textsIn(bottle, 'guarantee')).toEqual(['Free returns for 60 days']);
  expect([textsIn(bottle, 'language'), textsIn(bottle, 'price'), textsIn(bottle, 'stat')]).toEqual([[], [], []]);
});

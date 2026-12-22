import { emptyProduct, type Product } from '@cutroom/core';
import { STRUCTURES, getStructure } from '@cutroom/core/marketing';
import { expect, it } from 'vitest';
import { factsOf } from './facts';
import { BY_STRUCTURE, OWN_ENDINGS } from './lines';
import { endings, fitStructures, hasBlank, lengthFor, otherLines, timeBeats, wordBudget, writeScript, type BeatDraft } from './script';
import { countWords } from './wording';

const pan: Product = {
  ...emptyProduct(), name: 'Halden 26 cm carbon steel pan', price: '$79', benefits: ['Half the weight of cast iron', 'Heats evenly'], features: ['1.4 kg', 'Made of carbon steel'], objections: ["It's just an expensive pan", 'Does it rust?'], competitors: ['Nonstick pans'],
  proof: [{ id: 'q', kind: 'testimonial', text: 'My eggs slide right off after a week.', source: 'Review' }, { id: 'g', kind: 'guarantee', text: 'Free returns for 100 days', source: 'page' }],
  audiences: [{ id: 'a', name: 'Home cooks', pains: ['Eggs stick to the pan'], desires: [], language: [], awareness: 'solution' }],
};
const hook = { verbal: 'Hook.', onScreen: 'text', visual: 'frame', shotId: null };
const write = (id: string, product: Product, seconds = 30) => writeScript(getStructure(id)!, factsOf(product), { awareness: 'solution', seconds, pace: 2.7, hook });
const spoken = (beats: BeatDraft[]) => beats.map((b) => b.vo).join(' ');
const total = (beats: { seconds: number }[]) => beats.reduce((n, b) => n + b.seconds, 0);

it('has lines for every beat of every structure', () => {
  for (const s of STRUCTURES) {
    expect(BY_STRUCTURE[s.id], s.id).toHaveLength(s.beats.length);
    s.beats.forEach((beat, i) => expect(BY_STRUCTURE[s.id]![i]!.length > 0, `${s.id} ${beat.name}`).toBe(beat.role !== 'hook' && beat.role !== 'cta'));
  }
});

it('writes every structure without leaving a slot open, whatever is known', () => {
  for (const product of [pan, { ...emptyProduct(), name: 'Halden pan' }]) {
    for (const s of STRUCTURES) {
      const beats = write(s.id, product, lengthFor(s, 'solution'));
      expect(beats.map((b) => b.role)).toEqual(s.beats.map((b) => b.role));
      for (const b of beats) {
        expect(`${b.vo} ${b.overlay} ${b.visual}`, `${s.id}: ${b.name}`).not.toMatch(/\{\w+\}|undefined|null|\.\.$/);
        expect(b.vo || b.overlay, `${s.id}: ${b.name}`).toBeTruthy();
      }
    }
  }
});

it('uses the facts it has, and claims nothing when it has none', () => {
  expect(spoken(write('problem-demo-proof-cta', pan))).toBe('Hook. Most people have the nonstick pan and just put up with eggs sticking to the pan. This is the Halden pan. It\'s half the weight of cast iron. It heats evenly. "My eggs slide right off after a week." That\'s a real review, word for word. Try it at home. Free returns for 100 days.');
  expect(spoken(write('problem-demo-proof-cta', { ...emptyProduct(), name: 'Halden pan' }))).not.toMatch(/review|return|\$|%/);
});

it('does not answer a doubt with something that is no answer', () => {
  const rust = write('objection-crusher', { ...pan, objections: ['Does it rust?'] })[1]!;
  expect(rust.vo).toBe('"Does it rust?" Fair. [your honest answer, in one sentence]');
  expect(hasBlank(rust.vo)).toBe(true);
});

it('says the price once', () => {
  expect(spoken(write('objection-crusher', pan)).match(/\$79/g)).toHaveLength(1);
});

it('fits the words into the time, and shows when they do not fit', () => {
  const beats = [{ vo: 'one two three four five six seven eight nine ten', seconds: 1 }, { vo: '', seconds: 9 }];
  const timed = timeBeats(beats, 10, 2.5);
  expect(timed[0]!.seconds).toBeGreaterThan(4);
  expect(total(timed)).toBeCloseTo(10, 0);
  expect(total(timeBeats(beats, 3, 2.5))).toBeGreaterThan(5);
  for (const seconds of [30, 45]) expect(total(write('pas', { ...pan, benefits: [] }, seconds))).toBeCloseTo(seconds, -1);
});

it('leaves room for the picture in the word count', () => {
  expect(wordBudget(30, 2.7)).toBeGreaterThanOrEqual(60);
  expect(wordBudget(30, 2.7)).toBeLessThanOrEqual(70);
});

it('asks for something that is true and suits the viewer first', () => {
  const [first] = endings(factsOf(pan), 'product');
  expect(first).toMatchObject({ id: 'terms', fits: true, sure: true });
  const cold = endings(factsOf(pan), 'unaware')[0]!;
  expect(cold.vo).not.toMatch(/\$|return/);
  expect(endings(factsOf({ ...emptyProduct(), name: 'Halden pan' }), 'problem')[0]).toMatchObject({ id: 'soft-look' });
  expect(OWN_ENDINGS.every((e) => e.why && e.name)).toBe(true);
});

it('puts the structure an angle was made for first, unless it needs people who are not there', () => {
  const fits = fitStructures(factsOf(pan), { patternId: 'us-vs-them', awareness: 'solution' });
  expect(fits[0]!.structure.id).toBe('us-vs-them');
  expect(fits.find((f) => f.structure.id === 'testimonial')!.real).toBeTruthy();
});

it('offers other words for a beat without repeating the ones it has', () => {
  const beat = write('problem-demo-proof-cta', pan)[1]!;
  const others = otherLines(beat, 1, 'problem-demo-proof-cta', factsOf(pan));
  expect(others.length).toBeGreaterThan(2);
  expect(others.map((o) => o.vo)).not.toContain(beat.vo);
  expect(others.every((o) => countWords(o.vo) > 3)).toBe(true);
});

import { emptyProduct, readingSeconds, type Product } from '@cutroom/core';
import { ROLE_CRAFT, STRUCTURES, getStructure, type AdStructure, type BeatRole } from '@cutroom/core/marketing';
import { describe, expect, it } from 'vitest';
import { factsOf } from './facts';
import { writeHooks } from './hooks';
import { BY_STRUCTURE, OWN_ENDINGS, SAYS_WHAT_IT_CAN } from './lines';
import { emptyScript, endings, fitStructures, hasBlank, lengthFor, lengthsOf, otherLines, structureOf, timeBeats, wordBudget, writeScript, type BeatDraft, type ScriptOptions } from './script';
import { BROKEN, LITTLE, MUCH, SHOPS } from './testing';
import { countWords, sameLine } from './wording';

const pan: Product = {
  ...emptyProduct(), name: 'Halden 26 cm carbon steel pan', price: '$79', benefits: ['Half the weight of cast iron', 'Heats evenly'], features: ['1.4 kg', 'Made of carbon steel'], objections: ["It's just an expensive pan", 'Does it rust?'], competitors: ['Nonstick pans'],
  proof: [{ id: 'q', kind: 'testimonial', text: 'My eggs slide right off after a week.', source: 'Review' }, { id: 'g', kind: 'guarantee', text: 'Free returns for 100 days', source: 'page' }],
  audiences: [{ id: 'a', name: 'Home cooks', pains: ['Eggs stick to the pan'], desires: [], language: [], awareness: 'solution' }],
};
const unknown: Product = { ...emptyProduct(), name: 'Halden pan' };
const hook = { verbal: 'Hook.', onScreen: 'text', visual: 'frame', shotId: null };
const write = (id: string, product: Product, over: Partial<ScriptOptions> = {}) => writeScript(getStructure(id)!, factsOf(product), { awareness: 'solution', seconds: 30, pace: 2.7, hook, ...over });
const spoken = (beats: BeatDraft[]) => beats.map((b) => b.vo).join(' ');
const total = (beats: { seconds: number }[]) => beats.reduce((n, b) => n + b.seconds, 0);

it('has lines for every beat of every structure', () => {
  for (const s of STRUCTURES) {
    expect(BY_STRUCTURE[s.id], s.id).toHaveLength(s.beats.length);
    s.beats.forEach((beat, i) => expect(BY_STRUCTURE[s.id]![i]!.length > 0, `${s.id} ${beat.name}`).toBe(beat.role !== 'hook' && beat.role !== 'cta'));
  }
});

it('writes every structure without leaving a slot open, whatever is known', () => {
  for (const product of [pan, unknown, MUCH.candle, LITTLE.course]) {
    for (const s of STRUCTURES) {
      const beats = write(s.id, product, { seconds: lengthFor(s, 'solution') });
      // The one made of what is known leaves out the beats that would have nothing to say.
      if (s.id === SAYS_WHAT_IT_CAN) expect(beats.map((b) => b.role)).toEqual(s.beats.map((b) => b.role).filter((role) => beats.some((b) => b.role === role)));
      else expect(beats.map((b) => b.role), s.id).toEqual(s.beats.map((b) => b.role));
      for (const b of beats) {
        expect(`${b.vo} ${b.overlay} ${b.visual}`, `${s.id}: ${b.name}`).not.toMatch(/\{\w+\}|undefined|null|\.\.$/);
        expect(b.vo || b.overlay, `${s.id}: ${b.name}`).toBeTruthy();
      }
    }
  }
});

describe('the ad made of photos and a voice', () => {
  it.each(SHOPS)('is ready to be read out, in time, and says nothing twice: %s', (_, product) => {
    const facts = factsOf(product);
    const [opening, ...openings] = writeHooks({ facts, awareness: 'problem', platforms: [] }, null, { count: 4, free: true });
    const [best] = fitStructures(facts, null, { stills: true, opening: opening!.verbal });
    expect(best!.structure.id).toBe(SAYS_WHAT_IT_CAN);
    const beats = writeScript(best!.structure, facts, { awareness: 'problem', seconds: 20, pace: 2.7, hook: opening!, openings: openings.map((h) => h.verbal) });
    for (const { vo, name } of beats) expect(vo, name).not.toMatch(BROKEN);
    const said = spoken(beats);
    expect(said).toContain(facts.product.replace(/^the /, ''));
    const sentences = said.split(/(?<=[.?!])\s+/).map(sameLine);
    expect(new Set(sentences).size, said).toBe(sentences.length);
    const [price] = facts.slots.price;
    if (price) expect(said.split(price).length - 1, said).toBeLessThanOrEqual(1);
    expect(total(beats)).toBeLessThanOrEqual(20.5);
    expect(total(beats)).toBeGreaterThanOrEqual(11);
  });
  it('is shorter when little is known', () => {
    const lengthOf = (product: Product) => total(write(SAYS_WHAT_IT_CAN, product, { seconds: 20 }));
    expect(lengthOf(LITTLE.app)).toBeLessThan(13);
    expect(lengthOf(MUCH.app)).toBeCloseTo(20, 0);
  });
  it('argues what its angle argues', () => {
    const about = (patternId: string, openings: string[] = []) => spoken(write(SAYS_WHAT_IT_CAN, MUCH.candle, { patternId, openings, seconds: 30 }));
    const byHand = 'Somebody in Leeds poured this by hand.';
    expect(about('craft-and-care')).toContain(byHand);
    expect(about('cost-math')).toContain("It burns for 50 hours. That's 56p an hour.");
    // The ad with that opening would say it twice.
    expect(about('craft-and-care', [byHand])).not.toContain(byHand);
  });
  it('names the product even when the opening leaves little time', () => {
    expect(spoken(write(SAYS_WHAT_IT_CAN, MUCH.pan, { seconds: 15 }))).toContain('This is the Halden pan.');
  });
});

it('shows a customer where one is quoted, and the product behind the terms of the shop', () => {
  const proof = (product: Product) => write('problem-demo-proof-cta', product).find((b) => b.role === 'proof')!;
  expect(proof(pan)).toMatchObject({ shotId: 'customer-testimonial', source: 'footage' });
  expect(proof({ ...pan, proof: pan.proof.slice(1) })).toMatchObject({ vo: "You've got 100 days to send it back, and that's free.", shotId: 'product-hero', source: 'product', visual: expect.stringContaining('label facing the lens') as string });
  // This one is a customer's story from the first word to the last.
  expect(write('testimonial', { ...pan, proof: [] }).some((b) => b.shotId === 'customer-testimonial')).toBe(true);
});

it('uses the facts it has, and leaves a bracket where only the owner knows', () => {
  expect(spoken(write('problem-demo-proof-cta', pan))).toBe('Hook. Eggs stick to the pan. This is the Halden pan. It\'s half the weight of cast iron. It heats evenly. "My eggs slide right off after a week." That\'s from a review, word for word. Try it at home. You\'ve got 100 days to send it back, and that\'s free.');
  const open = write('problem-demo-proof-cta', unknown);
  expect(open.map((b) => hasBlank(b.vo))).toEqual([false, true, true, true, false]);
  expect(spoken(open)).not.toMatch(/return|\$|%/);
});

it('does not answer a doubt with something that is no answer', () => {
  const rust = write('objection-crusher', { ...pan, objections: ['Does it rust?'] })[1]!;
  expect(rust.vo).toBe('"Does it rust?" [Your honest answer, in one sentence]');
  expect(hasBlank(rust.vo)).toBe(true);
});

it('says the price once', () => {
  expect(spoken(write('objection-crusher', pan)).match(/\$79/g)).toHaveLength(1);
});

it('quotes somebody else when one of the openings is that customer already', () => {
  const quoted = (over: Partial<ScriptOptions>) => write(SAYS_WHAT_IT_CAN, MUCH.candle, over).find((b) => b.role === 'proof')!.vo;
  const cabin = '"My whole flat smells like a cabin."';
  expect(quoted({})).toContain(cabin);
  expect(quoted({ openings: [cabin] })).toContain('"Third order. That says it."');
  expect(quoted({ hook: { ...hook, verbal: cabin } })).not.toContain('cabin');
  // The hook says "60% chicken." and the script would go on with "It's 60% chicken."
  expect(spoken(write(SAYS_WHAT_IT_CAN, MUCH.dogFood, { hook: { ...hook, verbal: "What's in it? 60% chicken." } })).match(/60% chicken/g)).toHaveLength(1);
});

it('fits the words into the time, and shows when they do not fit', () => {
  const beats = [{ vo: 'one two three four five six seven eight nine ten', seconds: 1 }, { vo: '', seconds: 9 }];
  const timed = timeBeats(beats, 10, 2.5);
  expect(timed[0]!.seconds).toBeGreaterThan(4);
  expect(total(timed)).toBeCloseTo(10, 0);
  expect(total(timeBeats(beats, 3, 2.5))).toBeGreaterThan(5);
  for (const seconds of [30, 45]) expect(total(write('pas', { ...pan, benefits: [] }, { seconds }))).toBeCloseTo(seconds, -1);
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
  expect(endings(factsOf(unknown), 'problem')[0]).toMatchObject({ id: 'have-a-look' });
  expect(endings(factsOf(MUCH.candle), 'problem')[0]).toMatchObject({ id: 'in-time', vo: "Order by 18 December and it's there for Christmas." });
  expect(OWN_ENDINGS.every((e) => e.why && e.name)).toBe(true);
});

describe('which structure comes first', () => {
  const ids = (product: Product, patternId: string, stills = false) => fitStructures(factsOf(product), { patternId, awareness: 'solution' }, { stills }).map((f) => f.structure.id);
  it('the one an angle was made for, unless it needs people who are not there', () => {
    expect(ids(pan, 'us-vs-them')[0]).toBe('us-vs-them');
    expect(fitStructures(factsOf(pan), null).find((f) => f.structure.id === 'testimonial')!.real).toBeTruthy();
  });
  it('the one made of photos when there is nothing that moves', () => {
    expect(ids(MUCH.candle, 'us-vs-them', true)[0]).toBe(SAYS_WHAT_IT_CAN);
    const demo = fitStructures(factsOf(pan), null, { stills: true }).find((f) => f.structure.id === 'one-shot-demo')!;
    expect(demo.real).toBeTruthy();
  });
  it('one that can be written with what is known before one with blanks', () => {
    const fits = fitStructures(factsOf(MUCH.candle), null);
    const blanks = (id: string) => write(id, MUCH.candle, { seconds: lengthFor(getStructure(id)!, 'problem') }).filter((b) => hasBlank(b.vo)).length;
    expect(blanks(fits[0]!.structure.id)).toBe(0);
    expect(blanks(fits.at(-1)!.structure.id)).toBeGreaterThan(0);
  });
});

describe('other words for a beat', () => {
  it('repeat none of those it has, and are more than a blank', () => {
    const beat = write('problem-demo-proof-cta', MUCH.pan)[1]!;
    const others = otherLines(beat, 1, 'problem-demo-proof-cta', factsOf(MUCH.pan));
    expect(others.length).toBeGreaterThan(2);
    expect(others.map((o) => o.vo)).not.toContain(beat.vo);
    expect(others.every((o) => countWords(o.vo) > 3 && !/^\[/.test(o.vo))).toBe(true);
  });
  it('are those of the beat, wherever it was moved to', () => {
    const offer = write(SAYS_WHAT_IT_CAN, MUCH.candle).find((b) => b.role === 'offer')!;
    const [here, elsewhere] = [4, 1].map((at) => otherLines(offer, at, SAYS_WHAT_IT_CAN, factsOf(MUCH.candle)));
    expect(here!.every((o) => /£/.test(o.vo))).toBe(true);
    expect(elsewhere).toEqual(here);
  });
  it('argue the angle of the script first', () => {
    const beat = write('mechanism-explainer', MUCH.candle).find((b) => b.role === 'demo')!;
    const lines = (patternId: string) => otherLines({ ...beat, role: 'benefit' }, 9, 'mechanism-explainer', factsOf(MUCH.candle), patternId).map((o) => o.vo);
    expect(lines('craft-and-care')[0]).toBe('Somebody in Leeds poured this by hand.');
    expect(lines('cost-math')[0]).toContain('56p an hour');
  });
});

describe('the structure of another ad', () => {
  const readFrom = (...beats: [role: BeatRole, seconds: number, shots: number, words: number][]): AdStructure => {
    const seconds = beats.reduce((n, [, length]) => n + length, 0);
    return { id: 'str_1', name: 'Theirs', summary: 'Trouble first.', seconds: [18, 32], awareness: [], from: { assetId: null, seconds }, beats: beats.map(([role, length, shots, words]) => ({ role, ...ROLE_CRAFT[role], share: length / seconds, counted: { shots, words } })) };
  };
  const theirs = readFrom(['hook', 3.4, 2, 9], ['demo', 6, 4, 0], ['demo', 5, 1, 14], ['demo', 5, 2, 14], ['cta', 4, 1, 8]);
  const options = { awareness: 'solution' as const, seconds: 23, pace: 2.7, hook };

  it('stands before the library, and says what it is like', () => {
    const [first, second] = fitStructures(factsOf(pan), null, { others: [theirs] });
    expect(first).toMatchObject({ structure: { id: 'str_1' }, real: null, reason: 'Built like an ad of 23 s: 5 beats, 10 shots, 45 words. Trouble first.' });
    expect(second!.structure.id).toBe('problem-demo-proof-cta');
    expect(structureOf('str_1', [theirs])).toBe(theirs);
    expect(structureOf('str_1')).toBeUndefined();
  });

  it('is as long as that ad, whoever watches', () => {
    expect(lengthFor(theirs, 'most')).toBe(23);
    expect(lengthsOf(theirs)).toEqual([15, 20, 23, 30, 45, 60]);
    expect(lengthsOf(getStructure('pas'))).toEqual([15, 20, 30, 45, 60]);
  });

  it('is quiet where that ad is, and says nothing twice', () => {
    const [opening, quiet, second, third, ask] = writeScript(theirs, factsOf({ ...emptyProduct(), benefits: ['Heats evenly'] }), options);
    expect(opening!.vo).toBe('Hook.');
    // The library has one demo for a product of which it knows one thing. The rest is left open.
    expect([quiet!.vo, second!.vo, third!.vo].filter(Boolean).length).toBeLessThanOrEqual(1);
    expect(ask!.vo).toBeTruthy();
    const silent = writeScript(readFrom(['hook', 3, 1, 0], ['demo', 9, 3, 0], ['cta', 4, 1, 0]), factsOf(pan), options);
    expect(silent.map((b) => b.vo)).toEqual(['', '', '']);
    expect(silent[0]!.overlay).toBe('Hook.');
    expect(silent[1]!.overlay).toBeTruthy();
  });

  it('can be had as beats to fill in, with the hook in its place', () => {
    const beats = emptyScript(theirs, options);
    // 23 s out of the 23.4 it takes there.
    expect(beats.map((b) => b.seconds)).toEqual([3.3, 5.9, 4.9, 4.9, 3.9]);
    expect(beats[0]).toMatchObject({ vo: 'Hook.', overlay: 'text', visual: 'frame', shotId: ROLE_CRAFT.hook.shots[0] });
    expect(beats.slice(1).every((b) => !b.vo && !b.overlay && !b.visual && b.shotId)).toBe(true);
    expect(emptyScript(theirs, { ...options, hook: null })[0]).toMatchObject({ vo: '', visual: '' });
  });
});

describe('a script in which nobody speaks', () => {
  const PRICED = getStructure('product-and-price')!;
  const QUIET = [PRICED, getStructure('text-over-broll')!];
  const wish = { awareness: 'solution' as const, pace: 2.7 };

  it.each(SHOPS)('can be read without hearing anything, in time, and says what it is and what it costs: %s', (_, product) => {
    const facts = factsOf(product);
    const [opening] = writeHooks({ facts, awareness: 'solution', platforms: [] }, null, { count: 4, free: true });
    for (const structure of QUIET) {
      const beats = writeScript(structure, facts, { ...wish, seconds: lengthFor(structure, 'solution'), hook: opening! });
      expect(beats.map((b) => b.vo).join('')).toBe('');
      expect(beats[0]!.overlay).toBe(opening!.verbal);
      for (const { overlay, name, seconds } of beats) {
        expect(overlay, name).not.toMatch(BROKEN);
        expect(countWords(overlay), overlay).toBeLessThanOrEqual(14);
        expect(seconds, overlay).toBeGreaterThanOrEqual(readingSeconds(overlay) - 0.05);
      }
      expect(total(beats)).toBeCloseTo(lengthFor(structure, 'solution'), 0);
    }
    const [, name] = writeScript(PRICED, facts, { ...wish, seconds: 10, hook });
    const [price] = facts.slots.price;
    expect(name!.overlay).toBe([facts.product.replace(/^the /, ''), ...(price ? [price] : [])].join(', '));
  });

  it('shows the sentence that makes the point, and a blank where only the owner knows', () => {
    const lines = (role: BeatRole, product: Product) => otherLines({ role, name: '', vo: '', overlay: '' }, 9, '', factsOf(product), null, true).map((l) => l.overlay);
    expect(lines('demo', MUCH.candle)[0]).toBe('Fig leaf first. Then cedar. Then a little smoke.');
    expect(lines('mechanism', MUCH.app)).toEqual(['It sorts every purchase by itself']);
    expect(lines('proof', MUCH.app)[0]).toBe('"I stopped being scared of the 20th."');
    expect(lines('objection', MUCH.app)[0]).toBe('Tidyfox sorts every purchase by itself');
    expect(otherLines({ role: 'problem', name: '', vo: '', overlay: lines('problem', MUCH.pan)[0]! }, 9, '', factsOf(MUCH.pan), null, true).map((l) => l.overlay)).toEqual(lines('problem', MUCH.pan).slice(1));
    const open = write('problem-demo-proof-cta', unknown);
    expect(hasBlank(open[1]!.vo)).toBe(true);
    // One word for another structure: the same beat, read.
    expect(hasBlank(writeScript({ ...getStructure('problem-demo-proof-cta')!, silent: true }, factsOf(unknown), { ...wish, seconds: 30, hook })[1]!.overlay)).toBe(true);
  });

  it('has endings that stand on the closing card, each of them once', () => {
    const all = endings(factsOf(MUCH.candle), 'solution', true);
    expect(all.slice(0, 5).map((e) => e.overlay)).toEqual(['Order by 18 December', 'Three for £72 until Christmas', 'Returns within 30 days', 'Fig & Cedar candle, £28', 'Read the reviews first']);
    expect(all.every((e) => !e.vo && e.overlay)).toBe(true);
    expect(OWN_ENDINGS.every((e) => e.read)).toBe(true);
    expect(endings(factsOf(LITTLE.app), 'solution', true)[0]!.overlay).toBe('Take a look');
  });

  it('may be as short as such an ad is', () => {
    expect(lengthsOf(PRICED)).toEqual([6, 10, 15, 20, 30, 45, 60]);
    expect(lengthFor(PRICED, 'solution')).toBe(10);
    expect(lengthsOf(QUIET[1])).toEqual([10, 15, 20, 30, 45, 60]);
  });

  it('is what somebody with photos can make right after the one with a voice', () => {
    for (const [, product] of SHOPS) expect(fitStructures(factsOf(product), null, { stills: true }).slice(0, 2).map((f) => f.structure.id)).toEqual([SAYS_WHAT_IT_CAN, PRICED.id]);
  });

  it('has the line of the hook in its first beat, to be read, also without any other word', () => {
    expect(emptyScript(PRICED, { seconds: 10, pace: 2.7, hook })[0]).toMatchObject({ vo: '', overlay: 'Hook.', visual: 'frame' });
    expect(emptyScript(PRICED, { seconds: 10, pace: 2.7, hook: { ...hook, verbal: '' } })[0]!.overlay).toBe('text');
  });
});

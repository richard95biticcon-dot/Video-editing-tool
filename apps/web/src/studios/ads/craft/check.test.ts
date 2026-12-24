import { emptyProduct, type Product, type ScriptBeat } from '@cutroom/core';
import { STRUCTURES } from '@cutroom/core/marketing';
import { describe, expect, it } from 'vitest';
import { concernsIn, unknownQuotes, unsourced } from './check';
import { factsOf } from './facts';
import { writeHooks } from './hooks';
import { writeScript } from './script';
import { SHOPS } from './testing';

const product: Product = {
  ...emptyProduct(), name: 'Halden pan', price: '$79', features: ['Weighs 1.4 kg'],
  proof: [{ id: 'a', kind: 'stat', text: '4.8 out of 5 from 2,140 reviews', source: 'Shop' }, { id: 'b', kind: 'testimonial', text: 'My eggs slide right off after a week.', source: 'Shop' }],
};
const beat = (fields: Partial<ScriptBeat>): ScriptBeat => ({ id: 'b1', role: 'demo', name: 'Demo', vo: '', overlay: '', visual: '', shotId: null, seconds: 5, source: 'footage', assetId: null, sourceIn: 0, voAssetId: null, jobId: null, ...fields });

describe('figures', () => {
  it('asks for the source of a figure that is not among the facts', () => {
    expect(unsourced('93% of cooks switch, and it lasts 3x longer.', product)).toEqual(['93%', '3x']);
  });
  it('knows the ones that are, however they are written', () => {
    expect(unsourced('Rated 4.8 out of 5 in 2140 reviews.', product)).toEqual([]);
  });
  it('leaves ordinary numbers alone', () => {
    expect(unsourced('I have 3 pans and 10 minutes every morning. It is $79.', product)).toEqual([]);
  });
});

describe('quotes', () => {
  it('finds a review that nobody wrote', () => {
    expect(unknownQuotes('"This pan completely changed how I cook."', product)).toHaveLength(1);
    expect(unknownQuotes('"My eggs slide right off after a week." That is a real review.', product)).toEqual([]);
  });
});

describe('concernsIn', () => {
  it('puts what gets an ad rejected first and says where it is', () => {
    const script = { beats: [beat({ id: 'b1', vo: '[the one thing it does]' }), beat({ id: 'b2', role: 'proof', vo: '"Best thing I ever bought in my life."' }), beat({ id: 'b3', vo: 'This cures arthritis.' })] };
    const found = concernsIn(script, product, ['meta'], 2.7);
    expect(found[0]).toMatchObject({ beatId: 'b3', field: 'vo', tone: 'block' });
    expect(found.map((c) => c.beatId)).toContain('b2');
    expect(found.at(-1)).toMatchObject({ beatId: 'b1', tone: 'open' });
  });
  it.each(SHOPS)('has nothing against what the app adds to the words of the owner: %s', (_, shop) => {
    const facts = factsOf(shop);
    const typed = JSON.stringify(shop).toLowerCase();
    const hooks = writeHooks({ facts, awareness: 'problem', platforms: [] }, null, { count: 8 });
    for (const structure of STRUCTURES) {
      hooks.forEach((hook, i) => {
        const beats = writeScript(structure, facts, { awareness: 'problem', seconds: 30, pace: 2.7, hook, ending: i }).map((b, n) => beat({ ...b, id: `b${n}` }));
        expect(concernsIn({ beats }, shop, ['meta', 'tiktok', 'youtube'], 2.7).filter((c) => c.tone !== 'open' && !typed.includes(c.title.replace(/"/g, '').toLowerCase())), `${structure.id}: ${hook.verbal}`).toEqual([]);
      });
    }
  });

  it('misses a first line where no hook stands in front', () => {
    const beats = (fields: Partial<ScriptBeat>) => ({ beats: [beat({ role: 'hook', ...fields }), beat({ id: 'b2', overlay: 'Halden pan, $79' })] });
    expect(concernsIn(beats({}), product, [], 2.7)).toMatchObject([{ beatId: 'b1', field: 'overlay', tone: 'open', title: 'The ad begins without a word' }]);
    expect(concernsIn({ beats: [beat({}), beat({ id: 'b2', vo: 'Not all of it.' })] }, product, [], 2.7)).toMatchObject([{ field: 'vo' }]);
    for (const fields of [{ overlay: 'Eggs slide off' }, { vo: 'Look at this.' }, { voAssetId: 'ast' }]) expect(concernsIn(beats(fields), product, [], 2.7)).toEqual([]);
    expect(concernsIn(beats({}), product, [], 2.7, true)).toEqual([]);
  });

  it('notices words that do not fit, but not once they are recorded', () => {
    const vo = 'This is a very long line that nobody on earth could ever say in only two short seconds of time.';
    expect(concernsIn({ beats: [beat({ vo, seconds: 2 })] }, product, [], 2.7)).toHaveLength(1);
    expect(concernsIn({ beats: [beat({ vo, seconds: 2, voAssetId: 'ast' })] }, product, [], 2.7)).toHaveLength(0);
    // Without a voice the text has to be read.
    expect(concernsIn({ beats: [beat({ overlay: vo, seconds: 2 })] }, product, [], 2.7)).toMatchObject([{ field: 'overlay', title: 'Demo: 7.8 s of words in 2.0 s' }]);
    expect(concernsIn({ beats: [beat({ overlay: 'Two drops', seconds: 2 })] }, product, [], 2.7)).toEqual([]);
  });
});

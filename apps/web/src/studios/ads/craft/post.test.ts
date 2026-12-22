import { emptyProduct, makeProject, makeSequence, type AdVariant, type Product, type Project, type Sequence } from '@cutroom/core';
import { checkCompliance, PLATFORMS } from '@cutroom/core/marketing';
import { expect, it } from 'vitest';
import { factsOf } from './facts';
import { batchesOf, draftsFor, factsForTable, filledIn, keepOpen, nextDraft, placesFor, sharedWith } from './post';

const proof = (kind: Product['proof'][number]['kind'], text: string) => ({ id: text, kind, text, source: '' });
const people = (...pains: string[]) => [{ id: 'aud_1', name: 'Home cooks', pains, desires: [], language: [], awareness: 'solution' as const }];
const PAN: Partial<Product> = {
  name: 'Halden 26 cm carbon steel pan', price: '$79', benefits: ['Eggs slide off', 'Half the weight of cast iron', 'Heats evenly'], features: ['1.4 kg', 'Oven safe to 260 °C', 'Made of carbon steel'], audiences: people('Eggs stick to the pan'),
  proof: [proof('stat', '4.8 out of 5 from 2,140 reviews'), proof('testimonial', 'My eggs slide right off after a week.'), proof('guarantee', '100 days to return it')],
};
const APP: Partial<Product> = { name: 'Tidyfox', category: 'Budgeting app', price: '€4 a month', benefits: ['Sorts every purchase', 'Shows what is left until payday'], features: ['Works with 40 banks'], offer: 'First month free' };
const facts = (product: Partial<Product>) => factsOf({ ...emptyProduct(), ...product });
const EVERYWHERE = placesFor(PLATFORMS.map((p) => p.id));
const place = (id: string) => EVERYWHERE.find((p) => p.id === id)!;

it('knows what to write on every platform an ad can run on', () => {
  expect(EVERYWHERE).toHaveLength(PLATFORMS.length);
  expect(placesFor(['tiktok', 'gone']).map((p) => p.name)).toEqual(['TikTok']);
});

it.each([['a pan', PAN], ['an app', APP]])('writes texts for %s that fit, with nothing in them that was not given', (_, product) => {
  const given = JSON.stringify(product);
  for (const p of EVERYWHERE) {
    const drafts = draftsFor(p, facts(product), { platforms: PLATFORMS.map((x) => x.id) });
    expect(drafts.length, p.name).toBeGreaterThan(1);
    for (const { title, text } of drafts) {
      expect(text.length, text).toBeLessThanOrEqual(p.most);
      expect(title.length, title).toBeLessThanOrEqual(p.title ?? 0);
      for (const number of `${title} ${text}`.match(/\d[\d.,]*\d|\d/g) ?? []) expect(given).toContain(number);
      expect(checkCompliance([{ text, where: '' }], PLATFORMS.map((x) => x.id)).filter((f) => f.severity === 'block')).toEqual([]);
    }
  }
});

it('puts a line first that works alone, then the reasons, then the terms', () => {
  expect(draftsFor(place('facebook'), facts(PAN))[0]).toEqual({
    title: '100 days to return it',
    text: '"My eggs slide right off after a week."\n\nIt\'s half the weight of cast iron. It heats evenly. It\'s made of carbon steel.\n\n4.8 out of 5 from 2,140 reviews. The Halden pan is $79. 100 days to return it.',
  });
  expect(draftsFor(place('youtube'), facts(APP))[0]!.title).toBe('Tidyfox: sorts every purchase, shows what is left until payday');
});

it('never says again what the video has just said', () => {
  const texts = (hooks: string[]) => draftsFor(place('tiktok'), facts(PAN), { hooks }).map((d) => d.text);
  expect(texts([])[0]).toMatch(/^"My eggs slide right off/);
  expect(texts(['My eggs slide right off'])[0]).toMatch(/^Tired of eggs sticking to the pan\? This is the Halden pan\./);
});

it('leaves out a claim that platforms reject', () => {
  const all = draftsFor(place('facebook'), facts({ ...APP, benefits: ['Cures anxiety', 'Sorts every purchase'] })).map((d) => `${d.title} ${d.text}`).join(' ');
  expect(all).not.toMatch(/anxiety/i);
  expect(all).toMatch(/sorts every purchase/i);
});

it('writes nothing about a product it only knows the name of', () => {
  for (const p of EVERYWHERE) expect(draftsFor(p, facts({ name: 'Halden pan' }))).toEqual([]);
  expect(nextDraft([])).toBeUndefined();
});

it('goes through the drafts one by one, and starts with the best after a text of somebody\'s own', () => {
  const drafts = draftsFor(place('tiktok'), facts(PAN));
  const seen = drafts.reduce<(typeof drafts)[number][]>((list) => [...list, nextDraft(drafts, list.at(-1))!], []);
  expect(seen).toEqual(drafts);
  expect(nextDraft(drafts, seen.at(-1))).toBe(drafts[0]);
  expect(nextDraft(drafts, { title: '', text: 'My own words' })).toBe(drafts[0]);
});

/** Ads by id: which script and hook they are from, and what else is special about them. */
function ads(list: Record<string, { script?: string; hook?: string } & Partial<Sequence>>): Project {
  const project = makeProject('Ads', 'ad');
  const hook = (id: string, verbal: string) => ({ id, verbal }) as Project['ad']['hooks'][number];
  project.ad.hooks = [hook('hok_1', 'Your pan is lying to you.'), hook('hok_2', 'Eggs do not stick.')];
  project.sequences = Object.fromEntries(Object.entries(list).map(([id, { script: _, hook: __, ...rest }]) => [id, makeSequence({ id, name: id, ...rest })]));
  project.ad.variants = Object.entries(list).map(([sequenceId, { script = 'scr_1', hook = 'hok_1' }]) => ({ id: `var_${sequenceId}`, name: sequenceId, sequenceId, scriptId: script, hookId: hook, aspect: '9:16' }) as AdVariant);
  return project;
}

it('writes one text for all hooks and shapes of a script', () => {
  const batches = batchesOf(ads({ a: {}, b: { hook: 'hok_2' }, c: { script: 'scr_2' }, d: {} }), ['a', 'b', 'c', 'gone']);
  expect(batches.map((b) => [b.scriptId, b.ads.map((s) => s.id), b.hooks])).toEqual([['scr_1', ['a', 'b'], ['Your pan is lying to you.', 'Eggs do not stick.']], ['scr_2', ['c'], ['Your pan is lying to you.']]]);
});

it('keeps the ads out of a table apart from the one they are not about', () => {
  const batches = batchesOf(ads({ plain: {}, small: { row: { Name: 'Halden 24', Price: '$59' } }, big: { row: { Name: 'Halden 32', Price: '$99' } } }), ['plain', 'small', 'big']);
  expect(batches.map((b) => [b.columns, b.ads.map((s) => s.id)])).toEqual([[[], ['plain']], [['Name', 'Price'], ['small', 'big']]]);
});

it('puts the name and price of each row into its text, and nothing that is true for one product only', () => {
  const [draft] = draftsFor(place('facebook'), factsForTable(facts(PAN), ['Name', 'Price', 'Photo']));
  const small = filledIn(draft!, { row: { Name: 'The Halden 24', Price: '$59', Photo: '24.jpg' } });
  expect(small.text).toBe('Tired of eggs sticking to the pan? This is The Halden 24.\n\nEggs slide off. It\'s half the weight of cast iron. It heats evenly. It\'s made of carbon steel.\n\nThe Halden 24 is $59. 100 days to return it.');
  expect(filledIn(draft!, { row: { Name: 'The Halden 24', Price: '' } }).text).not.toMatch(/\{|is \.|\$/);
  const priced = draftsFor(place('facebook'), factsForTable(facts(PAN), ['price'])).map((d) => d.text).join();
  expect(priced).toMatch(/The Halden pan is \{price\}\./);
  expect(priced).toMatch(/4\.8 out of 5/);
});

it('opens a field again where a text for all rows names this one product or its price', () => {
  const post = { title: 'Halden 26 cm carbon steel pan', text: 'The Halden pan is $79. Not $790, not $79.50. Pans are the Halden pantry.' };
  expect(keepOpen(post, facts(PAN), ['Name', 'Price'])).toEqual({ title: '{Name}', text: '{Name} is {Price}. Not $790, not $79.50. Pans are the Halden pantry.' });
  expect(keepOpen(post, facts(PAN), ['City'])).toEqual(post);
});

it('gives a text to the other ads of its script, and to no other', () => {
  const posts = { tiktok: { title: '', text: 'It heats evenly.' }, facebook: { title: '', text: ' ' } };
  const project = ads({ from: { posts }, same: { posts }, empty: { hook: 'hok_2' }, other: { script: 'scr_2' }, row: { row: { Name: 'Halden 24' } } });
  expect(sharedWith(project, project.sequences.from!)).toEqual([{ sequenceId: 'empty', posts: { tiktok: posts.tiktok } }]);
});

it('fills a text with fields in for every row, and keeps it from ads that have no row', () => {
  const project = ads({ from: { name: 'Pan {name}', posts: { tiktok: { title: '', text: '{name} is here.\nOnly {price}.' } } }, small: { row: { name: 'Halden 24', price: '$59' } }, big: { row: { name: 'Halden 32', price: '' } }, plain: {} });
  expect(sharedWith(project, project.sequences.from!)).toEqual([
    { sequenceId: 'small', posts: { tiktok: { title: '', text: 'Halden 24 is here.\nOnly $59.' } } }, { sequenceId: 'big', posts: { tiktok: { title: '', text: 'Halden 32 is here.' } } },
  ]);
  const row = project.sequences.small!;
  row.posts = { tiktok: { title: '', text: 'Halden 24 is here.' } };
  expect(sharedWith(project, row)).toEqual([]);
});

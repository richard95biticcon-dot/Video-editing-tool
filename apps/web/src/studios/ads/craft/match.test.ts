import type { Asset, Project, Transcripts } from '@cutroom/core';
import { SHOTS } from '@cutroom/core/marketing';
import { expect, it } from 'vitest';
import { backdropsAtTheEnd, choicesFor, fillPictures, matchFootage, sourceOf, type Library, type Wanted } from './match';

const asset = (id: string, over: Partial<Asset>): Asset => ({ id, kind: 'video', name: id, status: 'ready', duration: 20, tags: [], description: '', role: null, hasTranscript: false, ...over }) as Asset;
const library = (...assets: Asset[]): Library => ({ assets: Object.fromEntries(assets.map((a) => [a.id, a])), ad: { product: { name: 'Halden bottle', imageAssetIds: [] } } });
/** Two photos and two cut-outs, one of which was thrown out. */
const bottle = (): Library => ({
  ...library(
    asset('tilted', { name: 'bottle tilted.jpg', kind: 'image', role: 'product', duration: 0 }), asset('front', { name: 'bottle front.jpg', kind: 'image', role: 'product', duration: 0 }),
    asset('bad', { name: 'bottle front cutout.png', kind: 'image', role: 'cutout', hasAlpha: true, duration: 0 }), asset('good', { name: 'bottle front cutout 2.png', kind: 'image', role: 'cutout', hasAlpha: true, duration: 0 }),
  ),
  ad: { product: { name: 'Halden bottle', imageAssetIds: ['front', 'tilted', 'good'] } },
});
const wanted = (over: Partial<Wanted>): Wanted => ({ role: 'demo', visual: '', vo: '', shotId: null, seconds: 4, ...over });
const said = (text: string): Transcripts[string] => ({ words: text.split(' ').map((word, i) => ({ text: word, start: i * 0.5, end: i * 0.5 + 0.4 })) }) as Transcripts[string];

it('finds footage by what its name and tags say', () => {
  const project = library(asset('a', { name: 'IMG_2201.mov' }), asset('b', { name: 'egg_slides_off.mov' }), asset('c', { name: 'office.mov', tags: ['egg'] }));
  const found = matchFootage(wanted({ visual: 'An egg slides across the pan' }), project, {});
  expect(found.map((m) => m.asset.id)).toEqual(['b', 'c']);
  expect(found[0]!.reason).toBe('Shows: egg, slide');
});

it('starts where the words are said, at the beginning of the sentence', () => {
  const project = library(asset('talk', { hasTranscript: true, duration: 30 }));
  const words = said('Hello and welcome everyone. I cook for a living. My old pan ruined every egg I made. Then I gave up.');
  const [match] = matchFootage(wanted({ role: 'problem', vo: 'The old pan ruins every egg.' }), project, { talk: words });
  expect(match).toMatchObject({ reason: 'Says: old, pan, egg', sourceIn: 4.4 });
});

it('never offers files that cannot be used', () => {
  const project = library(asset('egg one', { status: 'error' }), asset('egg two', { role: 'export' }), asset('egg three', { kind: 'audio' }));
  expect(matchFootage(wanted({ visual: 'egg' }), project, {})).toEqual([]);
});

it('gives each picture to the beat that needs it most', () => {
  const project = library(asset('p', { name: 'packshot.png', kind: 'image', role: 'product', duration: 0 }), asset('d', { name: 'egg demo hands.mov', role: 'broll' }));
  const filled = fillPictures([{ id: 'offer', ...wanted({ role: 'offer', shotId: 'product-hero' }) }, { id: 'demo', ...wanted({ visual: 'hands flip an egg', shotId: 'hands-on-demo' }) }], project, {});
  expect(Object.fromEntries(filled.map((f) => [f.id, [f.match.asset.id, f.source]]))).toEqual({ demo: ['d', 'footage'], offer: ['p', 'product'] });
});

it('starts somewhere else when the same recording is used again', () => {
  const project = library(asset('d', { name: 'egg demo.mov', role: 'broll', duration: 40 }));
  const filled = fillPictures([{ id: 'one', ...wanted({ visual: 'egg demo' }) }, { id: 'two', ...wanted({ visual: 'egg demo' }) }], project, {});
  expect(filled).toHaveLength(2);
  expect(filled[0]!.match.sourceIn).not.toBe(filled[1]!.match.sourceIn);
});

it('leaves a beat empty rather than guessing', () => {
  expect(fillPictures([{ id: 'x', ...wanted({ visual: 'a crowded street at night' }) }], library(asset('IMG_1', {})), {})).toEqual([]);
});

it('closes on the cut-out, then on the main picture, and never offers what was thrown out', () => {
  const closing = wanted({ role: 'cta', visual: 'The Halden bottle in the middle with clean space above it for the price and the ask.', shotId: 'offer-end-card' });
  expect(matchFootage(closing, bottle(), {}).map((m) => m.asset.id)).toEqual(['good', 'front', 'tilted']);
  expect(fillPictures([{ id: 'offer', ...closing, role: 'offer' }, { id: 'ask', ...closing }], bottle(), {}).map((f) => f.match.asset.id)).not.toContain('bad');
  // What somebody asks for by name comes before it.
  expect(matchFootage({ ...closing, visual: 'The Halden bottle, tilted' }, bottle(), {})[0]!.asset.id).toBe('tilted');
});

it('opens on a picture of the product only where one is asked for', () => {
  expect(matchFootage(wanted({ role: 'hook', shotId: 'product-hero' }), bottle(), {}).map((m) => m.asset.id)).toEqual(['tilted', 'front', 'good']);
  expect(matchFootage(wanted({ role: 'hook', shotId: 'object-drop', visual: 'The Halden bottle in a fish tank' }), bottle(), {})).toEqual([]);
});

it('takes a picture instead of a card with words when the card asks for one', () => {
  const card = (visual: string) => ({ id: 'score', ...wanted({ role: 'comparison', visual, vo: 'The Halden bottle holds 750 millilitres.', shotId: 'results-graph', card: true }) });
  expect(fillPictures([card('The Halden bottle, tilted')], bottle(), {}).map((f) => [f.match.asset.id, f.source])).toEqual([['tilted', 'product']]);
  expect(fillPictures([card('One line or two bars showing one real figure, drawn by hand.')], bottle(), {})).toEqual([]);
});

/** A shop that has never filmed anything. */
const candle = (...names: string[]): Library => {
  const shop = library(...names.map((name) => asset(name, { kind: 'image', role: 'product', duration: 0 })));
  return { ...shop, ad: { product: { name: 'Fig & Cedar candle', imageAssetIds: names } } };
};

it('knows what is wrapped up for a gift', () => {
  const shop = candle('IMG_1.jpg', 'gift box.jpg');
  expect(matchFootage(wanted({ role: 'hook', visual: 'The candle wrapped, with a name tag on it' }), shop, {}).map((m) => m.asset.id)).toEqual(['gift box.jpg']);
  expect(matchFootage(wanted({ role: 'hook', vo: 'Still looking for a present?' }), shop, {}).map((m) => m.asset.id)).toEqual(['gift box.jpg']);
});

it('puts a photo on every card of a shop that has no film, and none twice in a row', () => {
  const row = (['benefit', 'story', 'proof', 'objection', 'benefit'] as const).map((role, i) => ({ id: `b${i}`, ...wanted({ role, visual: 'Something nobody has a photo of' }), beside: [`b${i - 1}`, `b${i + 1}`] }));
  const shown = (photos: string[], places: Parameters<typeof fillPictures>[0] = row) => fillPictures(places, candle(...photos), {}).map((f) => f.match.asset.id);
  expect(shown(['a.jpg', 'b.jpg', 'c.jpg'])).toEqual(['a.jpg', 'b.jpg', 'c.jpg', 'a.jpg', 'b.jpg']);
  expect(shown(['a.jpg', 'b.jpg'])).toEqual(['a.jpg', 'b.jpg', 'a.jpg', 'b.jpg', 'a.jpg']);
  expect(shown(['a.jpg'])).toHaveLength(5);
  // What somebody has chosen counts, and what they want to be a card with words stays one.
  expect(shown(['a.jpg', 'b.jpg'], [{ ...row[0]!, assetId: 'b.jpg' }, row[1]!, { ...row[2]!, settled: true }])).toEqual(['a.jpg']);
  // The product is not to be seen yet in what goes wrong without it.
  expect(shown(['a.jpg'], [{ ...row[0]!, role: 'problem' }])).toEqual([]);
});

it('takes the small photo from the page and the large one from the folder for the same one', () => {
  const photo = (name: string, width: number, cell: string) => asset(name, { kind: 'image', role: 'product', duration: 0, width, height: width, tones: { colors: cell.repeat(64), busy: '' } });
  const shop = { ...library(photo('fig.jpg', 960, 'b4682a'), photo('packshot.jpg', 2000, 'b4672a'), photo('table.jpg', 1200, '20180f')), ad: { product: { name: 'Fig & Cedar candle', imageAssetIds: ['fig.jpg', 'packshot.jpg', 'table.jpg'] } } };
  const row = ['b0', 'b1', 'b2'].map((id, i) => ({ id, ...wanted({ role: 'benefit' }), beside: [`b${i - 1}`, `b${i + 1}`] }));
  expect(fillPictures(row, shop, {}).map((f) => f.match.asset.id)).toEqual(['fig.jpg', 'table.jpg', 'fig.jpg']);
});

it('rather shows the product twice than another one out of the same shop, unless the line is about several', () => {
  const closing = (vo: string, ...photos: string[]) => fillPictures([{ id: 'b', ...wanted({ role: 'benefit' }), beside: ['e'] }, { id: 'p', ...wanted({ role: 'proof' }) }, { id: 'e', ...wanted({ role: 'cta', shotId: 'offer-end-card', vo }), beside: ['b'] }], candle(...photos), {}).map((f) => f.match.asset.id);
  expect(closing('Have a look. It\'s all on the page.', 'fig.jpg', 'all three scents.jpg', 'table.jpg')).not.toContain('all three scents.jpg');
  expect(closing('Three for £72. Two to give, one to keep.', 'fig.jpg', 'all three scents.jpg', 'table.jpg')).toContain('all three scents.jpg');
  // Where there is nothing else, it is still better than an empty card.
  expect(closing('Have a look.', 'all three scents.jpg')).toHaveLength(3);
});

it('offers every picture of the product, what fits first', () => {
  const shop = candle('a.jpg', 'gift box.jpg', 'b.jpg');
  expect(choicesFor(wanted({ visual: 'A present under the tree' }), shop, {}).map((m) => [m.asset.id, m.reason])).toEqual([['gift box.jpg', 'Shows: gift'], ['a.jpg', 'Your product'], ['b.jpg', 'Your product']]);
  expect(choicesFor(wanted({ visual: 'A present' }), library(asset('IMG_1', {})), {})).toEqual([]);
});

it('goes by what the AI was asked to show, not by the light and the lens', () => {
  const ai = { provider: 'google', model: 'm', capability: 'text-to-image' as const, prompt: 'A cup on a sunny desk. One frame filmed on a phone in a real kitchen, natural light.', params: {}, costUsd: 0 };
  const project = library(asset('made', { name: 'The usual way', kind: 'image', role: 'broll', ai } as Partial<Asset>));
  expect(matchFootage(wanted({ visual: 'A phone in a kitchen, natural light' }), project, {})).toEqual([]);
  expect(matchFootage(wanted({ visual: 'A cup on a desk' }), project, {})[0]!.reason).toBe('Shows: cup, desk');
  // The server keeps the whole wish as the description. What somebody saw in it counts.
  const about = (description: string) => matchFootage(wanted({ visual: 'A phone in a kitchen, natural light' }), library({ ...project.assets.made!, description }), {}).length;
  expect([about(ai.prompt), about('A cup on a sunny desk. One frame filmed on a…'), about('A cup next to a phone in the kitchen')]).toEqual([0, 0, 1]);
});

it('keeps the product out of the problem, unless the card asks for it', () => {
  const ai = { capability: 'edit-image', prompt: 'The Halden bottle in a warm kitchen', sourceAssetIds: ['front'] };
  const project: Library = { ...bottle(), assets: { ...bottle().assets, ...library(asset('scene', { name: 'Scene', kind: 'image', role: 'broll', ai } as Partial<Asset>), asset('film', { name: 'kitchen b-roll', role: 'broll' })).assets } };
  const found = (role: 'problem' | 'demo', visual: string) => matchFootage(wanted({ role, visual }), project, {}).map((m) => m.asset.id);
  expect(found('problem', 'A plastic bottle in a warm kitchen')).toEqual(['film']);
  expect(found('problem', 'The Halden bottle next to a plastic one in a warm kitchen')).toContain('scene');
  expect(found('demo', 'A plastic bottle in a warm kitchen')).toContain('scene');
});

it('offers somebody who speaks to the camera only for the line that is spoken', () => {
  const voice = asset('voice', { kind: 'audio', ai: { capability: 'voiceover', prompt: 'Is your water warm by lunch?' } } as Partial<Asset>);
  const film = asset('H1, said on camera', { role: 'talking-head', hasAudio: true, ai: { capability: 'avatar', sourceAssetIds: ['voice'] } } as Partial<Asset>);
  const hook = (vo: string) => matchFootage(wanted({ role: 'hook', vo }), library(voice, film), {}).length;
  expect([hook('Is your water warm by lunch?'), hook('Ice at 8 am. Still ice at 8 pm.')]).toEqual([1, 0]);
});

it('calls a film a film, also one of the product', () => {
  expect(sourceOf(asset('film', { role: 'product' }))).toBe('footage');
  expect(sourceOf(asset('photo', { role: 'product', kind: 'image' }))).toBe('product');
});

it('knows the shots it names', async () => {
  const { SHOT_WORDS } = await import('./match');
  const ids = new Set(SHOTS.map((s) => s.id));
  expect(Object.keys(SHOT_WORDS).filter((id) => !ids.has(id))).toEqual([]);
});

it('finds the closing cards that still show what stood behind the product', () => {
  const { assets, ad } = bottle();
  const beats = (...cards: [role: string, assetId: string | null][]) => cards.map(([role, assetId], i) => ({ id: `${role}${i}`, role, assetId }));
  const scripts = [{ id: 'a', beats: beats(['demo', 'front'], ['offer', 'good'], ['cta', 'front']) }, { id: 'b', beats: beats(['offer', 'tilted'], ['cta', null]) }];
  expect(backdropsAtTheEnd({ assets, ad: { ...ad, scripts } } as unknown as Project)).toEqual([{ scriptId: 'a', beatId: 'cta2' }, { scriptId: 'b', beatId: 'offer0' }]);
});

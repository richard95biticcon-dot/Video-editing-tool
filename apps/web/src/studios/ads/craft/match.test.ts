import type { Asset, Project, Transcripts } from '@cutroom/core';
import { SHOTS } from '@cutroom/core/marketing';
import { expect, it } from 'vitest';
import { backdropsAtTheEnd, fillPictures, matchFootage, sourceOf, type Library, type Wanted } from './match';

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

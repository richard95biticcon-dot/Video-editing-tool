import type { Asset, Project, Transcripts } from '@cutroom/core';
import { SHOTS } from '@cutroom/core/marketing';
import { expect, it } from 'vitest';
import { fillPictures, matchFootage, type Wanted } from './match';

const asset = (id: string, over: Partial<Asset>): Asset => ({ id, kind: 'video', name: id, status: 'ready', duration: 20, tags: [], description: '', role: null, hasTranscript: false, ...over }) as Asset;
const library = (...assets: Asset[]): Pick<Project, 'assets'> => ({ assets: Object.fromEntries(assets.map((a) => [a.id, a])) });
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

it('knows the shots it names', async () => {
  const { SHOT_WORDS } = await import('./match');
  const ids = new Set(SHOTS.map((s) => s.id));
  expect(Object.keys(SHOT_WORDS).filter((id) => !ids.has(id))).toEqual([]);
});

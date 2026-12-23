import { emptyProduct, type AdHook, type Asset } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { factsOf } from './facts';
import { suggestTest, writeHooks } from './hooks';
import { EFFORT, framesFrom, needOf, undersOf } from './makeable';
import type { Library } from './match';
import { scoreHook } from './score';

const product = { ...emptyProduct(), name: 'Halden bottle', callIt: 'the Halden bottle', price: '$34', competitors: ['Plastic bottles', 'Thin steel bottles'], benefits: ['Keeps water cold for 24 hours'], audiences: [{ id: 'a', name: 'Desk workers', pains: ['Water is warm by lunch'], desires: [], language: [], awareness: 'problem' as const }] };
const facts = factsOf(product);
const file = (id: string, over: Partial<Asset>): Asset => ({ id, kind: 'video', name: id, status: 'ready', duration: 12, tags: [], description: '', hasTranscript: false, hasAlpha: false, ...over }) as Asset;
const photo = (id: string, over: Partial<Asset> = {}) => file(id, { kind: 'image', role: 'product', duration: 0, ...over });
const library = (...files: Asset[]): Library => ({ assets: Object.fromEntries(files.map((f) => [f.id, f])), ad: { product: { name: product.name, imageAssetIds: files.filter((f) => f.kind === 'image').map((f) => f.id) } } });
/** What somebody has who starts today: two films of a desk and a phone, two photos. */
const mine = library(file('desk b-roll.mp4', { role: 'broll', duration: 3.3 }), file('phone b-roll.mp4', { role: 'broll' }), photo('bottle front.jpg'), photo('bottle tilted.jpg'), photo('cutout.png', { hasAlpha: true }));
const hook = (over: Partial<AdHook>): AdHook => ({ id: 'h', angleId: null, patternId: null, verbal: 'Is your water warm by lunch?', onScreen: '', visual: 'A crowded street at night', shotId: null, picked: false, score: null, scoreNote: '', assetId: null, sourceIn: 0, voAssetId: null, jobId: null, origin: 'ai', ...over });
const need = (over: Partial<AdHook>, files = mine) => needOf(hook(over), facts, files, {});

describe('what an opening still needs', () => {
  it('nothing with a picture of its own, a file that fits, a picture of the product or a card', () => {
    expect(need({ assetId: 'desk b-roll.mp4', patternId: 'sent-it-back', verbal: 'I sent the thin steel bottle back. Twice.' })).toBe('nothing');
    expect(need({ visual: 'A cup on a desk' })).toBe('nothing');
    expect(need({ shotId: 'product-hero' })).toBe('nothing');
    expect(need({ patternId: 'plain-note', verbal: 'Whatever is written here', shotId: 'text-card' })).toBe('nothing');
  });
  it('only a first frame when anybody can say the line', () => {
    expect(need({})).toBe('frame');
    expect(need({ patternId: 'two-characters', verbal: '"You paid $34 for that?" "Hold it for a second."', shotId: 'two-character-skit' })).toBe('frame');
  });
  it('a camera when it has to be seen, unless there is a film of exactly that', () => {
    const race = { patternId: 'side-by-side-race', verbal: 'Same start. Same second. Go.', visual: 'Split screen, identical starting point, both hands in at once.', shotId: 'split-screen' };
    expect(need(race)).toBe('filming');
    expect(need(race, library(photo('both side by side.jpg')))).toBe('filming');
    expect(need(race, library(file('both bottles side by side.mov', {})))).toBe('nothing');
  });
  it('somebody when a person has to have lived it', () => {
    expect(need({ patternId: 'sent-it-back', verbal: 'I sent the thin steel bottle back. Twice.', visual: 'A desk with a phone' })).toBe('somebody');
  });
});

it('suggests what nobody has to film before better lines that need a crew', () => {
  const context = { facts, awareness: 'problem' as const, platforms: [] };
  const lines = writeHooks(context, null, { count: 16 }).map(({ patternId, verbal, onScreen, visual, shotId }, i) => hook({ id: `h${i}`, patternId, verbal, onScreen, visual, shotId }));
  const effort = (h: AdHook) => EFFORT[needOf(h, facts, mine, {})];
  const picked = suggestTest(lines, (h) => scoreHook(h, context).total, effort).map((id) => lines.find((l) => l.id === id)!);
  expect(picked).toHaveLength(5);
  expect(picked.map((h) => needOf(h, facts, mine, {})).filter((n) => n === 'filming' || n === 'somebody')).toEqual([]);
});

it('writes only lines that anybody can say when nothing can be filmed', () => {
  const lines = writeHooks({ facts, awareness: 'problem', platforms: [] }, null, { count: 12, free: true });
  expect(lines).toHaveLength(12);
  expect(lines.filter((l) => l.condition)).toEqual([]);
});

describe('first frames out of the files', () => {
  it('takes films before pictures, photos before cut-outs, and nothing in which somebody speaks', () => {
    const files = library(photo('cutout.png', { hasAlpha: true }), photo('front.jpg'), file('talk.mov', { role: 'talking-head' }), file('vlog.mov', {}), file('desk.mov', {}), file('broken.mov', { status: 'error' }));
    const words = { 'vlog.mov': { words: 'So today I want to show you what I found'.split(' ').map((text) => ({ text })) } } as never;
    expect(undersOf(files, words).map((a) => a.id)).toEqual(['desk.mov', 'front.jpg', 'cutout.png']);
  });
  it('gives a file to the hook that asks for what it shows, whichever comes first', () => {
    const files = library(photo('gift box.jpg'), photo('IMG_1.jpg'));
    const hooks = [hook({ id: 'any', verbal: 'Anything at all' }), hook({ id: 'gift', verbal: 'That is a present sorted' })];
    expect(framesFrom(hooks, hooks, files, {}).map((f) => [f.hookId, f.assetId])).toEqual([['any', 'IMG_1.jpg'], ['gift', 'gift box.jpg']]);
  });
  it('spreads them over the hooks, and starts a film elsewhere the second time', () => {
    const hooks = Array.from({ length: 7 }, (_, i) => hook({ id: `h${i}`, verbal: i ? 'Anything at all' : 'Put the phone down' }));
    const frames = framesFrom(hooks, hooks, mine, {});
    expect(frames[0]).toEqual({ hookId: 'h0', assetId: 'phone b-roll.mp4', sourceIn: 0, visual: 'The start of "phone b-roll.mp4".', shotId: null });
    expect(new Set(frames.slice(0, 5).map((f) => f.assetId)).size).toBe(5);
    expect(frames.find((f) => f.assetId === 'bottle tilted.jpg')).toMatchObject({ visual: '"bottle tilted.jpg", filling the frame.', shotId: 'product-hero' });
    const again = frames.slice(5).find((f) => f.assetId === 'phone b-roll.mp4')!;
    expect(again).toMatchObject({ sourceIn: 4, visual: '"phone b-roll.mp4" from 0:04 on.' });
    // Every opening that got a file can be made now.
    expect(frames.map((f, i) => needOf({ ...hooks[i]!, ...f }, facts, mine, {}))).toEqual(frames.map(() => 'nothing'));
  });
});

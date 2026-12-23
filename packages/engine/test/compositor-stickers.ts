/** Stickers: how they look, small and large, on paper and on a picture. */
import { STICKERS, cardFields, cardSize, cardTemplate, givenBy, makeProject, refScale, runCommand, startValues, stickerColors, type CardValue, type Clip, type Project, type Sticker } from '@cutroom/core';
import type { PictureSource } from '../src/contract';
import { loadFonts } from '../src/gl';
import { clip, contactSheet, draw, Library, photo, scene, type Pixels } from './compositor-kit';
import { layoutSticker } from '../src/raster/stickers';
import { paintPlan } from '../src/raster/cards';
import { assert, shot, test } from './harness';

const library = new Library();
await document.fonts.load('700 20px "Inter Variable"');
library.add('day', photo(1080, 1080));
const source: PictureSource = { picture: library.picture, lut: library.lut };

const BRANDS: Record<string, Partial<Project['brand']>> = { none: {}, warm: { colors: ['#2b1d16', '#fff4e6', '#d9480f'], headingFont: 'Poppins', bodyFont: 'Poppins', name: 'Morning Mug' } };

function sticker(s: Sticker, fields: Record<string, CardValue> = {}, { brand = 'none', grow = 1, dressed = false, ...more }: Partial<Clip> & { brand?: string; grow?: number; dressed?: boolean } = {}): Clip {
  const { brand: empty, ad } = makeProject('x', 'edit');
  const given = givenBy({ brand: { ...empty, ...BRANDS[brand] }, ad });
  const template = cardTemplate(`sticker-${s.id}`)!;
  return clip('card', {
    duration: 300, card: { template: template.id, fields: { ...startValues(template.fields, given), ...(dressed ? stickerColors(s, given, 'brand') : {}), ...fields }, width: (s.width / 1080) * grow },
    shadow: { enabled: true, color: '#00000050', blur: 26, x: 0, y: 10 }, transform: { ...clip('card', {}).transform, rotation: s.tilt ?? 0 }, ...more,
  });
}

async function picture(clips: Clip[], frame: number, size = 1080, background = '#d9d5cb'): Promise<Pixels> {
  const s = scene(clips, library.assets, { width: 1080, height: 1080, background });
  await loadFonts(s.project, s.seq.id);
  return draw(s, source, size, size, frame);
}

/** Each as large as its cell allows, so that every line can be judged. */
const zoom = (s: Sticker) => 860 / Math.max(s.width, s.height);

async function sheetOf(name: string, all: readonly Sticker[], make: (s: Sticker) => Clip, columns: number, width: number, background?: string, frame = 40) {
  const cells = [];
  for (const s of all) cells.push({ name: s.id, image: (await picture([make(s)], frame, 540, background)).canvas() });
  await shot(`${name}.png`, contactSheet(cells, columns, width));
}

const large = (s: Sticker, fields: Record<string, CardValue> = {}, more: Parameters<typeof sticker>[2] = {}) => sticker(s, fields, { transform: { ...clip('card', {}).transform, rotation: s.tilt ?? 0, scale: zoom(s) }, ...more });
const [words, rest] = [STICKERS.filter((s) => s.group === 'words'), STICKERS.filter((s) => s.group !== 'words')];
test('contact sheet: with words', () => sheetOf('s-words', words, (s) => large(s), 6, 270));
test('contact sheet: signs', () => sheetOf('s-signs', rest, (s) => large(s, { alive: false }), 7, 230));
test('contact sheet: signs, inked, in the colours of a brand', () => sheetOf('s-signs-inked', rest, (s) => large(s, { alive: false, style: 'inked' }, { brand: 'warm', dressed: true }), 7, 230));

const lively = STICKERS.filter((s) => s.alive);
const moments = async (name: string, all: Sticker[], from: number, step: number) => {
  const cells = [];
  for (const s of all) for (let i = 0; i < 8; i++) cells.push({ name: i ? '' : s.id, image: (await picture([large(s, {}, { shadow: { enabled: false, color: '#000000', blur: 0, x: 0, y: 0 } })], from + i * step, 360)).canvas() });
  await shot(`${name}.png`, contactSheet(cells, 8, 200));
};
test('what moves by itself: buttons and hands', () => moments('s-moves-1', lively.filter((s) => s.group !== 'signs').filter((s) => !/like|comment|share|shop|link/.test(s.id)), 2, 8));
test('what moves by itself: signs', () => moments('s-moves-2', lively.filter((s) => s.group === 'signs'), 0, 6));

/** Alpha along the four sides of a painted sheet. */
function rim(canvas: OffscreenCanvas): number {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d')!;
  const sides = [ctx.getImageData(0, 0, width, 1), ctx.getImageData(0, height - 1, width, 1), ctx.getImageData(0, 0, 1, height), ctx.getImageData(width - 1, 0, 1, height)];
  return Math.max(...sides.flatMap(({ data }) => [...data].filter((_, i) => i % 4 === 3)));
}

test('nothing of a sticker is cut off, at any moment, in either style, with a wide edge', () => {
  const cut = STICKERS.filter((s) => ['clean', 'inked'].some((style) => {
    const { card } = sticker(s, { style, edge: 24 });
    const plan = layoutSticker(s, cardFields(card!), s.width)!;
    return Array.from({ length: 24 }, (_, i) => rim(paintPlan(plan, plan.at(i * 0.113, () => []), 0.5, new Map()).canvas)).some((alpha) => alpha > 0);
  }));
  assert(!cut.length, `reach the side of their sheet: ${cut.map((s) => s.id).join(', ')}`);
});

test('a sticker is about as large as the table says before anything is drawn', () => {
  const frame = { width: 1080, height: 1920 };
  for (const s of STICKERS) for (const words of s.says === undefined ? [''] : ['Hi', 'Only today', 'Twenty letters here']) {
    const { card } = sticker(s, words ? { words } : {});
    const [plan, guess] = [layoutSticker(s, cardFields(card!), s.width)!, cardSize(card!, frame)];
    const off = { width: plan.width / (guess.width / refScale(frame)), height: plan.height / (guess.height / refScale(frame)) };
    assert(off.width > 0.7 && off.width < 1.25 && off.height > 0.7 && off.height < 1.45, `${s.id} "${words}" is ${off.width.toFixed(2)} times as wide and ${off.height.toFixed(2)} times as tall as expected`);
  }
});

test('on a picture, put there by the edit', async () => {
  const cells = [];
  const bottle = { x: 0.05, y: 0.08, width: 0.3, height: 0.42 };
  const sets: [string, [string, object][]][] = [
    ['on the corner', [['seal', { on: bottle }]]], ['beside it', [['hand', { on: bottle }], ['sparkles', { on: bottle }]]], ['above it', [['hand-down', { on: bottle }]]], ['around it', [['confetti', { on: bottle }]]],
    ['without a thing', [['follow-button', {}], ['heart', { x: -0.25, y: -0.2 }]]], ['small', [['price-tag', { on: { x: 0.2, y: 0.2, width: 0.18, height: 0.1 }, words: '€24' }], ['check', { x: -0.3, y: -0.1, width: 0.1 }]]],
  ];
  for (const [name, stickers] of sets) {
    let { project } = scene([clip('image', { assetId: 'day', fit: 'cover', duration: 300 }), clip('shape', { duration: 300, shape: { shape: 'rect', width: bottle.width, height: bottle.height, fill: '#2d6a57', stroke: { color: '#ffffff', width: 0 }, radius: 60 }, transform: { ...clip('card', {}).transform, x: bottle.x, y: bottle.y } })], library.assets, { width: 1080, height: 1920 });
    project = { ...project, activeSequenceId: 'seq' };
    for (const [id, more] of stickers) ({ project } = runCommand(project, 'add_sticker', { sticker: id, at: 0, duration: 5, ...more }));
    await loadFonts(project, project.activeSequenceId);
    cells.push({ name, image: (await draw({ project, seq: project.sequences[project.activeSequenceId]! }, source, 1080, 1920, 23)).canvas() });
  }
  await shot('s-placed.png', contactSheet(cells, 3, 540));
});

/** Contact sheets of everything that is a matter of taste. Run with --shots and look at them. */
import {
  AIRY, CAPTION_ANIMATIONS, CAPTION_PRESETS, EFFECTS, LOOKS, TITLE_PRESETS, TRANSITIONS, captionPreset, defaultParams, defaultTransform, makeTrack, makeTransition, neutralGrade,
  type BlendMode, type CaptionStyle, type Clip, type ColorGrade, type Effect, type ShapeContent,
} from '@cutroom/core';
import { loadFonts } from '../src/gl';
import { clip, contactSheet, draw, drawing, Library, photo, scene, title, type Ctx, type Scene } from './compositor-kit';
import { shot, test } from './harness';

const library = new Library();
await document.fonts.load('700 20px "Inter Variable"');
library.add('day', photo(1080, 1920));
library.add('dusk', photo(1080, 1920, 1));
library.add('wide', photo(1280, 720));

const bottle = (ctx: Ctx) => {
  ctx.fillStyle = '#e07a5f';
  ctx.beginPath();
  ctx.roundRect(150, 40, 100, 90, 16);
  ctx.fill();
  const g = ctx.createLinearGradient(90, 0, 310, 0);
  ['#0d5c63', '#3fc1c9', '#0b4a50'].forEach((c, i) => g.addColorStop(i / 2, c));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(90, 120, 220, 440, 40);
  ctx.fill();
  ctx.fillStyle = '#f4f1de';
  ctx.fillRect(90, 260, 220, 170);
};
library.add('bottle', drawing(400, 600, bottle), { hasAlpha: true });
library.add('green', drawing(1080, 1920, (ctx) => {
  const light = ctx.createRadialGradient(540, 700, 100, 540, 900, 1200);
  light.addColorStop(0, '#37d25c');
  light.addColorStop(1, '#17803a');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.translate(140, 500);
  ctx.scale(2, 2);
  bottle(ctx);
}));

const day = (fields: Partial<Clip> = {}): Clip => clip('image', { assetId: 'day', fit: 'cover', ...fields });
const dusk = (fields: Partial<Clip> = {}): Clip => clip('image', { assetId: 'dusk', fit: 'cover', ...fields });
const effect = (type: string, params: Effect['params'] = {}): Effect => ({ id: type, type, enabled: true, params: { ...defaultParams(type), ...params } });
const at = (fields: Partial<Clip['transform']>): Clip['transform'] => ({ ...defaultTransform(), ...fields });

async function picture(s: Scene, width: number, height: number, frame = 0): Promise<OffscreenCanvas> {
  await loadFonts(s.project, s.seq.id);
  return (await draw(s, library, width, height, frame)).canvas();
}

const cut = (image: OffscreenCanvas, x: number, y: number, width: number, height: number): OffscreenCanvas => drawing(width, height, (ctx) => ctx.drawImage(image, -x, -y));

test('contact sheet: effects', async () => {
  const cells = [{ name: 'original', image: await picture(scene([day()], library.assets), 540, 960) }];
  for (const { id } of EFFECTS) cells.push({ name: id, image: await picture(scene([day({ effects: [effect(id)] })], library.assets), 540, 960, 7) });
  await shot('effects.png', contactSheet(cells, 10, 270));
});

test('contact sheet: effects close up', async () => {
  const cells = [];
  for (const id of ['grain', 'halftone', 'vhs', 'old-film', 'glow', 'light-leak', 'posterize', 'glitch']) {
    cells.push({ name: id, image: cut(await picture(scene([day({ effects: [effect(id)] })], library.assets), 1080, 1920, 12), 150, 650, 640, 640) });
  }
  await shot('closeups.png', contactSheet(cells, 4, 640));
});

test('contact sheet: atmosphere', async () => {
  const cells = [];
  for (const id of AIRY) {
    for (const [name, on] of [['by day', day], ['at dusk', dusk]] as const) cells.push({ name: `${id} ${name}`, image: await picture(scene([on({ effects: [effect(id)] })], library.assets), 1080, 1920, 12) });
  }
  await shot('atmosphere.png', contactSheet(cells, 8, 420));
});

test('contact sheet: transitions', async () => {
  const cells = [];
  for (const { id, seconds } of TRANSITIONS) {
    const frames = Math.round(seconds * 30);
    const s = scene([[day({ duration: 30 }), dusk({ start: 30, duration: 30, transitionIn: makeTransition(id, frames) })]], library.assets);
    for (const progress of [0.2, 0.5, 0.8]) cells.push({ name: `${id} ${progress * 100}%`, image: await picture(s, 360, 640, Math.round(30 - frames / 2 + frames * progress)) });
  }
  await shot('transitions.png', contactSheet(cells, 12, 200));
});

test('contact sheet: titles', async () => {
  const cells = [];
  for (const { id, sample, width, style } of TITLE_PRESETS) {
    const text = title(sample, {}, style);
    text.text!.width = width;
    cells.push({ name: id, image: cut(await picture(scene([day(), text], library.assets), 1080, 1920), 0, 660, 1080, 600) });
  }
  await shot('titles.png', contactSheet(cells, 4, 540));
});

const WORDS = ['this', 'changed', 'my', 'morning', 'routine,', 'completely'].map((text, i) => ({ text, start: i * 0.3, end: i * 0.3 + 0.28, emphasis: i === 1 }));
const captioned = (style: CaptionStyle, words = WORDS): Scene =>
  scene([day(), makeTrack('video', { role: 'captions', captionStyle: style, clips: [clip('caption', { caption: { words, style: {} } })] })], library.assets);

test('contact sheet: captions', async () => {
  const cells = [];
  for (const { id, style } of CAPTION_PRESETS) cells.push({ name: id, image: cut(await picture(captioned(style, WORDS.slice(0, Math.max(2, style.maxWords))), 1080, 1920, 13), 0, 960, 1080, 620) });
  await shot('captions.png', contactSheet(cells, 3, 640));
});

test('contact sheet: caption animations, frame by frame', async () => {
  const cells = [];
  const presets = { none: 'clean', highlight: 'slab', box: 'slider', pop: 'punch', reveal: 'build', single: 'one-word' };
  for (const { id } of CAPTION_ANIMATIONS) {
    const s = captioned({ ...captionPreset(presets[id]), animation: id }, WORDS.slice(0, 4).map((w) => ({ ...w, emphasis: false })));
    const top = Math.round(960 + s.seq.tracks[1]!.captionStyle!.y * 1920 - 170);
    for (const frame of [0, 1, 2, 4, 9, 10, 11, 12]) cells.push({ name: `${id}, frame ${frame}`, image: cut(await picture(s, 1080, 1920, frame), 0, top, 1080, 340) });
  }
  await shot('animations.png', contactSheet(cells, 8, 320));
});

test('contact sheet: colour', async () => {
  const cells = [{ name: 'original', image: await picture(scene([day()], library.assets), 540, 960) }];
  const graded = async (name: string, color: Partial<ColorGrade>) => cells.push({ name, image: await picture(scene([day({ color: { ...neutralGrade(), ...color } })], library.assets), 540, 960) });
  for (const { id } of LOOKS) await graded(id, { lut: id });
  await graded('exposure +1', { exposure: 1 });
  await graded('exposure -1', { exposure: -1 });
  await graded('contrast +0.6', { contrast: 0.6 });
  await graded('highlights -1', { highlights: -1 });
  await graded('shadows +1', { shadows: 1 });
  await graded('temperature +0.6', { temperature: 0.6 });
  await graded('temperature -0.6', { temperature: -0.6 });
  await graded('tint +0.6', { tint: 0.6 });
  await graded('vibrance +1', { vibrance: 1 });
  await graded('saturation +0.6', { saturation: 0.6 });
  await graded('hue 40', { hue: 40 });
  await graded('whites, blacks', { whites: 0.8, blacks: -0.8 });
  await shot('colour.png', contactSheet(cells, 12, 220));
});

const BLENDS: BlendMode[] = [
  'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'add', 'subtract', 'hue', 'saturation',
  'color', 'luminosity',
];

test('contact sheet: blend modes', async () => {
  const cells = [];
  for (const blend of BLENDS) cells.push({ name: blend, image: await picture(scene([day(), dusk({ blend, fit: 'contain', transform: at({ scale: 0.8 }), radius: 40 })], library.assets), 540, 960) });
  await shot('blends.png', contactSheet(cells, 9, 270));
});

test('contact sheet: layers', async () => {
  const cells: { name: string; image: OffscreenCanvas }[] = [];
  const add = async (name: string, ...clips: Clip[]) => {
    const s = scene(clips, library.assets);
    s.project.sequences.inner = { ...scene([dusk({ duration: 60 }), title('Nested', { duration: 60 })], library.assets).seq, id: 'inner' };
    cells.push({ name, image: await picture(s, 540, 960, 24) });
  };
  const mask: Clip['mask'] = { shape: 'rect', x: 0.5, y: 0.5, width: 0.7, height: 0.6, rotation: 0, feather: 0, radius: 0.2, invert: false };
  const shadow = { enabled: true, color: '#000000aa', blur: 60, x: 0, y: 26 };
  const line = { color: '#ffffff', width: 14 };
  await add('mask: rectangle', dusk(), day({ mask: { ...mask, rotation: 8 } }));
  await add('mask: soft ellipse', dusk(), day({ mask: { ...mask, shape: 'ellipse', feather: 0.5 } }));
  await add('mask: line, turned', dusk(), day({ mask: { ...mask, shape: 'linear', rotation: 30, feather: 0.1 } }));
  await add('mask: ellipse, inverted', dusk(), day({ mask: { ...mask, shape: 'ellipse', invert: true } }));
  await add('mask with stroke, shadow', dusk(), day({ mask: { ...mask, shape: 'ellipse', height: 0.4 }, stroke: line, shadow }));
  await add('green screen', dusk(), clip('image', { assetId: 'green', fit: 'cover', key: { enabled: true, color: '#2cb850', similarity: 0.35, smoothness: 0.1, spill: 0.5 } }));
  await add('cut-out: outline, shadow', day(), clip('image', { assetId: 'bottle', fit: 'contain', transform: at({ scale: 0.6, rotation: -12 }), stroke: line, shadow }));
  await add('cut-out: glow', dusk(), clip('image', { assetId: 'bottle', fit: 'contain', transform: at({ scale: 0.6 }), effects: [effect('glow', { threshold: 0.2 })] }));
  await add('cut-out: blur', day(), clip('image', { assetId: 'bottle', fit: 'contain', transform: at({ scale: 0.6 }), effects: [effect('blur', { amount: 60 })] }));
  await add('inset on blurred copy', day({ fit: 'contain', transform: at({ scale: 0.72 }), radius: 48, shadow, backdrop: { type: 'blur', color: '#000000', blur: 70, dim: 0.3 } }));
  await add('wide clip on blurred copy', clip('image', { assetId: 'wide', fit: 'contain', backdrop: { type: 'blur', color: '#000000', blur: 60, dim: 0.35 } }));
  await add('wide clip on colour', clip('image', { assetId: 'wide', fit: 'contain', backdrop: { type: 'color', color: '#f4d35e', blur: 0, dim: 0 } }));
  await add('inset: stroke, glitch', dusk(), day({ transform: at({ scale: 0.6, rotation: 6 }), radius: 40, stroke: { color: '#d7f64a', width: 12 }, effects: [effect('glitch')] }));
  await add('inset: shake', dusk(), day({ transform: at({ scale: 0.6, rotation: -8 }), effects: [effect('shake', { amount: 90 })] }));
  await add('inset: soft', dusk(), day({ transform: at({ scale: 0.6 }), effects: [effect('blur', { amount: 90 })] }));
  await add('adjustment: mono in a circle', day(), clip('adjustment', { effects: [effect('mono')], mask: { ...mask, shape: 'ellipse', height: 0.394, feather: 0 } }));
  await add('adjustment: look and grain', day(), dusk({ transform: at({ scale: 0.4, x: 0.2, y: -0.25 }) }), clip('adjustment', { color: { ...neutralGrade(), lut: 'faded' }, effects: [effect('grain'), effect('vignette')] }));
  await add('nested sequence', day(), clip('sequence', { sequenceId: 'inner', transform: at({ scale: 0.55, rotation: 10 }), radius: 40, shadow }));
  const shape = (fields: Partial<ShapeContent>, x: number, y: number, more: Partial<Clip> = {}): Clip =>
    clip('shape', { shape: { shape: 'rect', width: 0.36, height: 0.16, fill: '#d7f64a', fillTo: '#ff5fa2', stroke: { color: '#ffffff', width: 0 }, radius: 24, ...fields }, transform: at({ x, y }), ...more });
  await add(
    'shapes', clip('solid', { fill: '#24324a' }),
    shape({}, -0.24, -0.36), shape({ shape: 'ellipse', stroke: { color: '#ffffff', width: 10 } }, 0.24, -0.36), shape({ shape: 'triangle' }, -0.24, -0.12), shape({ shape: 'star' }, 0.24, -0.12, { shadow }),
    shape({ shape: 'arrow', height: 0.09 }, -0.24, 0.1), shape({ shape: 'line', height: 0.006 }, 0.24, 0.1), shape({ shape: 'progress', width: 0.84, height: 0.03, radius: 99 }, 0, 0.26, { duration: 60 }),
    shape({ width: 0.84, height: 0.08, fill: '#ffffff22', stroke: { color: '#d7f64a', width: 6 }, fillTo: undefined }, 0, 0.38),
  );
  const arriving = (text: string, y: number, id: string) => title(text, { transform: at({ y }), motionIn: { id, duration: 48, strength: 1 } });
  await add(
    'letters and words', clip('solid', { fill: '#24324a' }),
    arriving('Typed out letter by letter', -0.25, 'write'), arriving('One word after another here', 0.05, 'words'), arriving('Wiped on from the left', 0.32, 'wipe'),
  );
  await shot('layers.png', contactSheet(cells, 10, 270));
});

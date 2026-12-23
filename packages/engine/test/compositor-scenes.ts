/** Ready scenes: how each of them builds up, in every shape, with short words and with long ones. */
import { READY_SCENES, runCommand, type BrandKit, type Project } from '@cutroom/core';
import type { PictureSource } from '../src/contract';
import { loadFonts } from '../src/gl';
import { clip, compositor, contactSheet, draw, drawing, Library, photo, scene, type Pixels } from './compositor-kit';
import { assert, shot, test } from './harness';

const library = new Library();
await document.fonts.load('700 20px "Inter Variable"');
library.add('film', photo(1080, 1920));
library.add('wide film', photo(1920, 1080, 1));
/** A bottle and a shoe box, cut out: a narrow product and a wide one. */
library.add('bottle', drawing(500, 1300, (ctx) => {
  ctx.fillStyle = '#2f6f62'; ctx.beginPath(); ctx.roundRect(40, 330, 420, 940, 90); ctx.fill();
  ctx.fillStyle = '#24564c'; ctx.beginPath(); ctx.roundRect(170, 90, 160, 290, 40); ctx.fill();
  ctx.fillStyle = '#d8c7a0'; ctx.beginPath(); ctx.roundRect(150, 20, 200, 120, 30); ctx.fill();
  ctx.fillStyle = '#f3ecd9'; ctx.beginPath(); ctx.roundRect(40, 600, 420, 380, 8); ctx.fill();
  ctx.fillStyle = '#24564c'; ctx.font = '700 96px "Inter Variable"'; ctx.textAlign = 'center'; ctx.fillText('halden', 250, 820);
}), { hasAlpha: true });
library.add('box', drawing(1200, 620, (ctx) => {
  ctx.fillStyle = '#b5442e'; ctx.beginPath(); ctx.roundRect(60, 180, 1080, 420, 20); ctx.fill();
  ctx.fillStyle = '#93331f'; ctx.beginPath(); ctx.roundRect(30, 60, 1140, 170, 20); ctx.fill();
}), { hasAlpha: true });
const source: PictureSource = { picture: library.picture, lut: library.lut };

const HALDEN: Partial<BrandKit> = { name: 'Halden' };
const LUMO: Partial<BrandKit> = { name: 'Lumo', colors: ['#ffffff', '#14213d', '#fca311'], headingFont: 'Poppins', bodyFont: 'Poppins' };
const MUG: Partial<BrandKit> = { name: 'Morning Mug', colors: ['#2b1d16', '#fff4e6', '#d9480f'], headingFont: 'Playfair Display', bodyFont: 'Inter' };

const SHAPES = { tall: [1080, 1920], wide: [1920, 1080], square: [1080, 1080] } as const;
type Shape = keyof typeof SHAPES;

const FILLED: Record<string, Record<string, string>> = {
  name: { Name: 'Mira Halden', Role: 'Founder, Halden Knives' },
  quote: { Quote: 'I sharpen it *twice a year*. That is all it asks for.', 'Who said it': 'Tomas R., chef in Porto' },
  features: { 'Feature 1': 'One piece of steel', 'Feature 2': 'Balanced in the hand', 'Feature 3': 'Oak from old barrels' },
  columns: { Left: 'Halden', 'Left 1': 'Sharp for months', 'Left 2': 'Repaired for free', 'Left 3': 'Made to be kept', Right: 'The usual way', 'Right 1': 'Dull in weeks', 'Right 2': 'Thrown away', 'Right 3': 'Made to be sold again' },
  ladder: { First: 'In the shop', 'First price': '€249', Second: 'Normally here', 'Second price': '€189', Last: 'This week', 'Last price': '€129' },
  myth: { Myth: 'A good knife has to be heavy', Fact: 'It has to be balanced' },
  chapter: { Number: '2', Title: 'How to hold it' },
  band: { Words: 'Free shipping this week' },
};
const LONG: Record<string, Record<string, string>> = {
  name: { Name: 'Professor Annemarie von Hohenlohe-Schillingsfürst', Role: 'Head of the department for materials research and surface technology' },
  quote: { Quote: 'I have cooked for twenty-two years, in four countries and in kitchens of every size, and I have never kept a knife for longer than two of them. This one I have had for *six years now*, and I would buy it again tomorrow without thinking.', 'Who said it': 'Tomas Ribeiro da Silva, chef and owner of Casa do Mar in Porto' },
  features: { 'Feature 1': 'Forged from a single piece of high-carbon steel', 'Feature 2': 'Balanced exactly where your finger rests on it', 'Feature 3': 'Handle of oak from barrels that held wine for thirty years' },
  columns: { Left: 'Halden Knives', 'Left 1': 'Stays sharp for six months of daily use', 'Left 2': 'We repair and sharpen it for free, for life', 'Left 3': 'Made by four people in one workshop', Right: 'Knives from the shop', 'Right 1': 'Has to be sharpened every other week', 'Right 2': 'Nobody repairs it when the handle breaks', 'Right 3': 'Nobody can tell you who made it, or where' },
  ladder: { First: 'In a specialist shop', 'First price': '€1,249.00', Second: 'On our own page until now', 'Second price': '€1,189.00', Last: 'Only until Sunday', 'Last price': '€1,029.00' },
  myth: { Myth: 'The heavier a knife is in your hand, the better it cuts, and the longer it will last', 'Myth label': 'What people say', Fact: 'What counts is the angle of the edge and where the weight sits, not how much of it there is', 'Fact label': 'What is true' },
  chapter: { Number: '12b', Title: 'How to hold it so that your wrist does not hurt after an hour' },
  band: { Words: 'Sale' },
};

async function made(id: string, shape: Shape, brand: Partial<BrandKit>, words = FILLED[id]!, product = 'bottle'): Promise<{ project: Project; needs: number }> {
  const [width, height] = SHAPES[shape];
  const s = scene([clip('image', { assetId: shape === 'wide' ? 'wide film' : 'film', duration: 900, fit: 'cover' })], library.assets, { width, height });
  const start = { ...s.project, activeSequenceId: s.seq.id, brand: { ...s.project.brand, ...brand } };
  const { project, output } = runCommand(start, 'add_ready_scene', { scene: id, at: 0, words, pictures: id === 'features' ? { Product: product } : {} });
  await loadFonts(project, s.seq.id);
  return { project, needs: (output as { needs: number }).needs };
}

async function frame(project: Project, seconds: number, small = 3): Promise<Pixels> {
  const seq = project.sequences.seq!;
  return draw({ project, seq }, source, seq.width / small, seq.height / small, Math.round(seconds * 30));
}

async function sheet(name: string, shape: Shape, brand: Partial<BrandKit>, width: number, words: Record<string, Record<string, string>>, product = 'bottle'): Promise<void> {
  const cells = [];
  for (const { id } of READY_SCENES) {
    const { project, needs } = await made(id, shape, brand, words[id], product);
    for (const part of [0.05, 0.14, 0.26, 0.4, 0.6, 0.94]) cells.push({ name: part === 0.05 ? id : `${(needs * part).toFixed(1)}`, image: (await frame(project, needs * part)).canvas() });
  }
  await shot(`${name}.png`, contactSheet(cells, 6, width));
}

test('contact sheet: tall', () => sheet('g-tall', 'tall', HALDEN, 250, FILLED));
test('contact sheet: wide', () => sheet('g-wide', 'wide', LUMO, 300, FILLED));
test('contact sheet: square, a wide product', () => sheet('g-square', 'square', MUG, 230, FILLED, 'box'));

/** Only the end, larger, with more words than anybody should put there. */
test('contact sheet: long words', async () => {
  for (const [shape, brand, width] of [['tall', LUMO, 300], ['wide', MUG, 460], ['square', HALDEN, 360]] as const) {
    const cells = [];
    for (const { id } of READY_SCENES) {
      const { project, needs } = await made(id, shape, brand, LONG[id], shape === 'tall' ? 'box' : 'bottle');
      cells.push({ name: id, image: (await frame(project, needs * 0.94, 2)).canvas() });
    }
    await shot(`g-long-${shape}.png`, contactSheet(cells, 4, width));
  }
});

test('no words outside the frame or on other words, as they are really drawn', async () => {
  for (const [words, brand, product] of [FILLED, LONG].flatMap((words) => [[words, HALDEN, 'bottle'], [words, LUMO, 'box'], [words, MUG, 'box']] as const)) {
    for (const shape of ['tall', 'wide', 'square'] as const) {
      for (const { id, blanks } of READY_SCENES.filter((s) => s.id !== 'band')) {
        const { project, needs } = await made(id, shape, brand, words[id], product);
        const nested = Object.values(project.sequences).find((s) => s.scene)!;
        const { layers } = compositor(nested.width / 2, nested.height / 2).render(project, nested.id, Math.round(needs * 0.94 * 30), source);
        const names = new Map(nested.tracks.flatMap((t) => t.clips.map((c) => [c.id, c.name])));
        const texts = layers.filter((l) => blanks.some((b) => b.name === names.get(l.clipId))).map((l) => ({ name: names.get(l.clipId)!, box: l.box }));
        for (const { name, box } of texts) {
          const [left, right, top, bottom] = [box.cx - box.width / 2, box.cx + box.width / 2, box.cy - box.height / 2, box.cy + box.height / 2];
          assert(left >= 0 && top >= 0 && right <= nested.width / 2 && bottom <= nested.height / 2, `${brand.name}, ${id} in ${shape}: "${name}" leaves the frame (${[left, top, right, bottom].map(Math.round).join(', ')})`);
          for (const other of texts) {
            if (other.name >= name) continue;
            const [w, h] = [(box.width + other.box.width) / 2 - Math.abs(box.cx - other.box.cx), (box.height + other.box.height) / 2 - Math.abs(box.cy - other.box.cy)];
            assert(w < 2 || h < 2 || w * h < 0.02 * Math.min(box.width * box.height, other.box.width * other.box.height), `${brand.name}, ${id} in ${shape}: "${name}" lies on "${other.name}" (${Math.round(w)} x ${Math.round(h)})`);
          }
        }
      }
    }
  }
});

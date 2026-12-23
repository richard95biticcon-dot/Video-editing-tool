/** Marks drawn by hand: how they look, that they are the same at every size, and that they draw themselves. */
import { DRAWN, defaultTransform, drawnMark, runCommand, type Clip, type DrawnShape, type ShapeContent } from '@cutroom/core';
import { clip, contactSheet, draw, Library, photo, scene, title, type Pixels, type Scene } from './compositor-kit';
import { assert, near, shot, test } from './harness';

const library = new Library();
await document.fonts.load('700 20px "Inter Variable"');
library.add('day', photo(1080, 1080));
library.add('night', photo(1080, 1080, 1));

function mark(id: DrawnShape, shape: Partial<ShapeContent> = {}, more: Partial<Clip> = {}): Clip {
  const { width, height, thickness } = drawnMark(id)!;
  return clip('shape', { duration: 90, shape: { shape: id, width: width / 1080, height: height / 1080, thickness, drawn: 1, fill: '#ffd60a', stroke: { color: '#ffffff', width: 0 }, radius: 0, ...shape }, transform: defaultTransform(), ...more });
}
const on = (made: Clip, back = 'day'): Scene => scene([clip('image', { assetId: back, duration: 90 }), made], library.assets);
const flat = (made: Clip, color: string): Scene => scene([clip('solid', { fill: color, duration: 90 }), made], library.assets);

test('contact sheet: every mark, large on paper', async () => {
  const cells = [];
  for (const { id, name } of DRAWN) cells.push({ name, image: (await draw(flat(mark(id, { fill: id === 'highlighter' ? '#ffe600' : '#16171c' }), '#f4f1ea'), library, 1080, 1080)).canvas() });
  await shot('m-paper.png', contactSheet(cells, 4, 480));
});

test('contact sheet: every mark on a picture', async () => {
  const cells = [];
  for (const { id, name } of DRAWN) cells.push({ name, image: (await draw(on(mark(id)), library, 1080, 1080)).canvas() });
  await shot('m-picture.png', contactSheet(cells, 4, 480));
});

test('contact sheet: marks where the edit puts them, around the bottle and the words', async () => {
  library.add('tall', photo(1080, 1920));
  const bottle = { x: 0.283, y: 0.3, width: 0.19, height: 0.44 };
  const words = title('The one that lasts\nall day long', { id: 'words', duration: 90 }, { size: 92 });
  words.transform.y = -0.33;
  const cells = [];
  for (const { id, name, use } of DRAWN) {
    const start = scene([clip('image', { assetId: 'tall', duration: 90 }), words], library.assets);
    const about = use === 'under' || id === 'highlighter' ? { around: { x: 0, y: -0.33, width: 0.82, height: 0.11 }, behind: 'words' } : { around: bottle };
    const { project } = runCommand({ ...start.project, activeSequenceId: start.seq.id }, 'add_mark', { mark: id, at: 0, duration: 3, ...about });
    cells.push({ name, image: (await draw({ project, seq: project.sequences[start.seq.id]! }, library, 540, 960, 60)).canvas() });
  }
  await shot('m-placed.png', contactSheet(cells, 8, 240));
});

/** How much of a black mark is on white paper, 0 to 1. */
function ink({ data }: Pixels): number {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 255 - data[i]!;
  return sum / 255 / (data.length / 4);
}
const SIDE = 540;
const paper = (made: Clip, frame = 0) => draw(flat(made, '#ffffff'), library, SIDE, SIDE, frame);
const black = { fill: '#000000' };

test('a mark is the same picture at every size', async () => {
  for (const { id } of DRAWN) {
    const [small, large] = [await draw(flat(mark(id, black), '#ffffff'), library, 270, 270), await draw(flat(mark(id, black), '#ffffff'), library, 1080, 1080)];
    near(small.difference(large.shrink(4)), 0, 1, `${id} in a small preview`);
  }
});

test('it draws itself, bit by bit, and takes itself back at the end', async () => {
  const cells = [];
  for (const { id, name } of DRAWN) {
    const whole = await paper(mark(id, black));
    const made = mark(id, black, { motionIn: { id: 'draw', duration: 20, strength: 1 }, motionOut: { id: 'draw', duration: 10, strength: 1 } });
    const steps = [];
    for (const frame of [0, 4, 8, 12, 16, 20, 60, 84, 88]) steps.push(await paper(made, frame));
    const amounts = steps.map(ink);
    assert(amounts.slice(1, 6).every((a, i) => a >= amounts[i]!), `${id} loses something while it is drawn: ${amounts.map((a) => a.toFixed(4))}`);
    assert(amounts[0]! < amounts[5]! * 0.2 && amounts[2]! < amounts[5]! * 0.75, `${id} is there too early: ${amounts.map((a) => a.toFixed(4))}`);
    assert(steps[6]!.largest(whole) === 0, `${id} is not the finished mark once it is drawn`);
    assert(amounts[8]! < amounts[7]! && amounts[7]! < amounts[6]!, `${id} does not go at the end`);
    if (cells.length < 40) cells.push(...steps.slice(0, 5).map((s, i) => ({ name: `${name} ${i * 20}%`, image: s.canvas() })));
  }
  await shot('m-draws.png', contactSheet(cells, 10, 190));
});

test('keyframes draw as much of the line as they say', async () => {
  const keyed = mark('underline', black, { keyframes: { 'shape.drawn': [{ t: 0, v: 0.5, ease: 'linear' }, { t: 40, v: 1, ease: 'linear' }] } });
  const [half, all] = [await paper(keyed, 0), await paper(keyed, 40)];
  near(ink(half) / ink(await paper(mark('underline', { ...black, drawn: 0.5 }))), 1, 0.01);
  assert(ink(half) < ink(all) * 0.7, 'half of the line is as much as all of it');
});

test('a see-through colour is not painted twice where the line crosses itself', async () => {
  for (const id of ['cross', 'looped-arrow', 'scribble', 'highlighter', 'boxed'] as const) {
    const pixels = await draw(flat(mark(id, { fill: '#00000080', ...(id === 'highlighter' ? { height: 0.2 } : {}) }), '#ffffff'), library, SIDE, SIDE);
    let darkest = 255;
    for (let i = 0; i < pixels.data.length; i += 4) darkest = Math.min(darkest, pixels.data[i]!);
    near(darkest, 127, 3);
  }
});

test('mirrored, it is the same line the other way round', async () => {
  const plain = await paper(mark('curved-arrow', black));
  const flipped = await paper(mark('curved-arrow', black, { transform: { ...defaultTransform(), flipX: true } }));
  const turned = drawingOf(plain, (x) => SIDE - 1 - x);
  assert(turned.every((v, i) => Math.abs(v - flipped.data[i * 4]!) < 14), 'the mirrored arrow is another one');
});
const drawingOf = (pixels: Pixels, from: (x: number) => number): number[] => Array.from({ length: SIDE * SIDE }, (_, i) => pixels.at(from(i % SIDE), Math.floor(i / SIDE))[0]);

test('a living line trembles, and an ordinary one holds still', async () => {
  const still = mark('circled', black);
  assert((await paper(still, 5)).largest(await paper(still, 25)) === 0, 'a still mark moves');
  const alive = mark('circled', { ...black, alive: true });
  const [a, b] = [await paper(alive, 0), await paper(alive, 4)];
  assert(a.largest(b) > 60, 'a living line does not move');
  assert(a.difference(b) < ink(a) * 255 * 0.2, 'a living line jumps about');
  // Four drawings, eight a second, then the first again.
  near(a.difference(await paper(alive, 15)), 0, 0.001);
});

test('an outline goes around the line and not over it', async () => {
  const pixels = await draw(flat(mark('cross', { fill: '#000000', stroke: { color: '#ff0000', width: 12 } }), '#ffffff'), library, SIDE, SIDE);
  // In the middle, where both strokes cross, there is only the colour of the pen.
  for (const [x, y] of [[0, 0], [2, 2], [-2, -2], [-2, 2]] as const) assert(pixels.at(SIDE / 2 + x, SIDE / 2 + y)[0] < 20, 'the outline runs through the mark');
});

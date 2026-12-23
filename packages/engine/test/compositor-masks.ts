/** Clips seen through other layers, outlines drawn by hand, and pictures on surfaces seen at an angle. */
import { defaultTransform, fromSquare, neutralGrade, project as projected, quadOf, type Clip, type FramePoint, type MaskPoint } from '@cutroom/core';
import { loadFonts } from '../src/gl';
import { clip, contactSheet, draw, drawing, Library, photo, scene, title, type Pixels, type Scene } from './compositor-kit';
import { assert, near, shot, test } from './harness';

const library = new Library();
library.add('day', photo(1080, 1920));
library.add('dusk', photo(1080, 1920, 1));
library.add('wide', photo(1280, 720));
library.add('red', drawing(300, 300, (ctx) => { ctx.fillStyle = '#ff0000'; ctx.fillRect(0, 0, 300, 300); }));
library.add('half', drawing(300, 300, (ctx) => { ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, 300, 300); ctx.fillStyle = '#ffffff'; ctx.fillRect(150, 0, 150, 300); }));
library.add('dot', drawing(300, 300, (ctx) => { ctx.fillStyle = '#00ff00'; ctx.beginPath(); ctx.arc(150, 150, 100, 0, 7); ctx.fill(); }), { hasAlpha: true });
/** Nine fields, so that every part of it can be told from the others. */
const FIELDS = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff', '#ffffff', '#808080', '#ff8000'];
library.add('fields', drawing(900, 900, (ctx) => FIELDS.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect((i % 3) * 300, Math.floor(i / 3) * 300, 300, 300); })));

const picture = (assetId: string, fields: Partial<Clip> = {}): Clip => clip('image', { assetId, fit: 'cover', ...fields });
const square = (tracks: Clip[], background = '#000000'): Scene => scene(tracks, library.assets, { width: 1080, height: 1080, background });
const look = async (s: Scene, size = 300, frame = 0): Promise<Pixels> => {
  await loadFonts(s.project, s.seq.id);
  return draw(s, library, size, size, frame);
};
const is = (p: Pixels, x: number, y: number, [r, g, b]: [number, number, number], what: string, by = 3) => p.at(x, y).slice(0, 3).forEach((v, i) => near(v, [r, g, b][i]!, by, `${what}, colour ${i}`));

test('a picture shows only where the layer above it is, and that layer not at all', async () => {
  const p = await look(square([picture('red', { inside: 'shape' }), picture('dot')], '#0000ff'));
  is(p, 150, 150, [255, 0, 0], 'middle of the dot');
  is(p, 20, 20, [0, 0, 255], 'beside the dot');
  const around = await look(square([picture('red', { inside: 'around' }), picture('dot')], '#0000ff'));
  is(around, 150, 150, [0, 0, 255], 'the hole');
  is(around, 20, 20, [255, 0, 0], 'around the hole');
});

test('light and dark of the layer above open and close', async () => {
  const bright = await look(square([picture('red', { inside: 'bright' }), picture('half')], '#0000ff'));
  is(bright, 75, 150, [0, 0, 255], 'black half');
  is(bright, 225, 150, [255, 0, 0], 'white half');
  const dark = await look(square([picture('red', { inside: 'dark' }), picture('half')], '#0000ff'));
  is(dark, 75, 150, [255, 0, 0], 'black half');
  is(dark, 225, 150, [0, 0, 255], 'white half');
});

test('the window keeps its own opacity and movement, and the picture its blend mode', async () => {
  const faint = await look(square([picture('red', { inside: 'shape' }), picture('dot', { opacity: 0.5 })], '#000000'));
  near(faint.at(150, 150)[0], 128, 3, 'half open');
  const moved = await look(square([picture('red', { inside: 'shape' }), picture('dot', { transform: { ...defaultTransform(), x: 0.4 } })], '#0000ff'));
  is(moved, 60, 150, [0, 0, 255], 'where the dot was');
  is(moved, 270, 150, [255, 0, 0], 'where the dot is');
  const multiplied = await look(square([picture('fields'), picture('red', { inside: 'shape', blend: 'multiply' }), picture('dot')]));
  is(multiplied, 150, 150, [255, 0, 0], 'magenta times red');
  is(multiplied, 20, 20, [255, 0, 0], 'untouched red');
  is(multiplied, 150, 20, [0, 255, 0], 'untouched green');
  is(multiplied, 150, 80, [0, 0, 0], 'green times red');
});

test('a colour layer works only inside the shape above it', async () => {
  const grey = clip('adjustment', { inside: 'shape', color: { ...neutralGrade(), saturation: -1 } });
  const p = await look(square([picture('red'), grey, picture('dot')]));
  const [r, g, b] = p.at(150, 150);
  assert(Math.abs(r - g) < 4 && Math.abs(g - b) < 4, `inside is grey, not ${r} ${g} ${b}`);
  is(p, 20, 20, [255, 0, 0], 'outside');
});

test('a film in letters: sheet', async () => {
  const words = (fields: Partial<Clip> = {}) => title('SALE', fields, { font: 'Archivo Black', weight: 400, size: 330, tracking: -30 });
  const cells = [
    { name: 'letters alone', image: (await look(square([picture('dusk'), words()]), 540)).canvas() },
    { name: 'inside', image: (await look(square([picture('dusk', { inside: 'shape' }), words()], '#f4f1de'), 540)).canvas() },
    { name: 'around', image: (await look(square([picture('wide'), clip('solid', { fill: '#101014', inside: 'around' }), words()]), 540)).canvas() },
    { name: 'inside, with a shadow of its own', image: (await look(square([picture('day', { inside: 'shape', shadow: { enabled: true, color: '#000000', blur: 30, x: 0, y: 12 } }), words({ transform: { ...defaultTransform(), rotation: -8 } })], '#ffffff'), 540)).canvas() },
  ];
  await shot('letters.png', contactSheet(cells, 4, 400));
});

const outlined = (path: MaskPoint[], fields: Partial<Clip['mask']> = {}): Clip['mask'] => ({ shape: 'path', path, x: 0.5, y: 0.5, width: 1, height: 1, rotation: 0, feather: 0, radius: 0, invert: false, ...fields });

test('an outline drawn by hand cuts where it was drawn, also around a corner that points inward', async () => {
  // An arrowhead: the notch at the bottom is outside although it lies between two inside parts.
  const arrow = [{ x: 0, y: -0.4 }, { x: 0.4, y: 0.4 }, { x: 0, y: 0.1 }, { x: -0.4, y: 0.4 }];
  const p = await look(square([picture('red', { mask: outlined(arrow) })], '#0000ff'));
  is(p, 150, 90, [255, 0, 0], 'inside');
  is(p, 150, 225, [0, 0, 255], 'the notch');
  is(p, 48, 250, [255, 0, 0], 'left foot');
  is(p, 40, 60, [0, 0, 255], 'beside it');
  const inverted = await look(square([picture('red', { mask: outlined(arrow, { invert: true }) })], '#0000ff'));
  is(inverted, 150, 90, [0, 0, 255], 'inverted inside');
  is(inverted, 150, 225, [255, 0, 0], 'inverted notch');
});

test('an outline of round points has the area of a circle, moves and turns with its box, and is soft when it should be', async () => {
  const circle = [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]].map(([x, y]) => ({ x: x!, y: y!, round: true }));
  const covered = (p: Pixels) => { let sum = 0; for (let i = 0; i < p.data.length; i += 4) sum += p.data[i]!; return sum / 255 / (p.width * p.height); };
  const p = await look(square([picture('red', { mask: outlined(circle, { width: 0.8, height: 0.8 }) })]));
  near(covered(p), Math.PI * 0.16, 0.012, 'area');
  const bar = [{ x: -0.5, y: -0.5 }, { x: 0.5, y: -0.5 }, { x: 0.5, y: 0.5 }, { x: -0.5, y: 0.5 }];
  const turned = await look(square([picture('red', { mask: outlined(bar, { width: 0.9, height: 0.1, rotation: 90 }) })], '#0000ff'));
  is(turned, 150, 40, [255, 0, 0], 'upright bar');
  is(turned, 40, 150, [0, 0, 255], 'where it lay');
  const soft = await look(square([picture('red', { mask: outlined(bar, { width: 0.5, height: 0.5, feather: 0.5 }) })]));
  near(soft.at(75, 150)[0], 128, 12, 'half at the edge');
  assert(soft.at(66, 150)[0] < 118 && soft.at(84, 150)[0] > 138, 'soft on both sides');
});

test('a picture on a surface has its corners where they were put, and the rest in perspective', async () => {
  const corners: FramePoint[] = [{ x: -0.3, y: -0.35 }, { x: 0.35, y: -0.2 }, { x: 0.3, y: 0.25 }, { x: -0.38, y: 0.4 }];
  const p = await look(square([picture('fields', { surface: { corners, aspect: 1 } })], '#101010'), 600);
  const there = fromSquare(quadOf(corners, { width: 600, height: 600 }));
  FIELDS.forEach((c, i) => {
    for (const [dx, dy] of [[0, 0], [-0.13, -0.13], [0.13, 0.13]] as const) {
      const [x, y] = projected(there, (i % 3) / 3 + 1 / 6 + dx, Math.floor(i / 3) / 3 + 1 / 6 + dy);
      is(p, x, y, [1, 3, 5].map((at) => parseInt(c.slice(at, at + 2), 16)) as [number, number, number], `field ${i} at ${dx}`);
    }
  });
  is(p, 60, 60, [16, 16, 16], 'beside it');
  assert(p.at(5, 300).join() === '16,16,16,255', 'nothing far away');
});

test('corners that cross each other show nothing instead of rubbish', async () => {
  const p = await look(square([picture('red', { surface: { corners: [{ x: -0.3, y: -0.3 }, { x: 0.3, y: 0.3 }, { x: 0.3, y: -0.3 }, { x: -0.3, y: 0.3 }], aspect: 1 } })], '#0000ff'));
  is(p, 150, 150, [0, 0, 255], 'middle');
});

test('surfaces: sheet', async () => {
  const phone = clip('shape', { shape: { shape: 'rect', width: 0.46, height: 0.86, fill: '#16161a', radius: 70, stroke: { color: '#3a3a42', width: 6 } } });
  const tilted: FramePoint[] = [{ x: -0.26, y: -0.33 }, { x: 0.12, y: -0.4 }, { x: 0.2, y: 0.3 }, { x: -0.14, y: 0.42 }];
  const cells = [
    { name: 'day', image: (await look(square([picture('wide'), picture('day', { surface: { corners: tilted, aspect: 0.5 }, radius: 60 })]), 540)).canvas() },
    { name: 'all of a wide one', image: (await look(square([picture('dusk'), picture('wide', { fit: 'contain', backdrop: { type: 'blur', color: '#000000', blur: 60, dim: 0.3 }, surface: { corners: tilted, aspect: 0.5 } })]), 540)).canvas() },
    { name: 'words on a wall', image: (await look(square([picture('wide'), { ...title('NEW IN', {}, { font: 'Anton', weight: 400, size: 420, fill: '#ffffff' }), surface: { corners: [{ x: -0.45, y: -0.42 }, { x: 0.2, y: -0.25 }, { x: 0.2, y: 0.02 }, { x: -0.45, y: 0.1 }], aspect: 2 } }]), 540)).canvas() },
    { name: 'phone', image: (await look(square([phone, picture('day', { surface: { corners: [{ x: -0.2, y: -0.4 }, { x: 0.2, y: -0.4 }, { x: 0.2, y: 0.4 }, { x: -0.2, y: 0.4 }], aspect: 0.5 }, radius: 90 })], '#d9d4c7'), 540)).canvas() },
  ];
  await shot('surfaces.png', contactSheet(cells, 4, 400));
});

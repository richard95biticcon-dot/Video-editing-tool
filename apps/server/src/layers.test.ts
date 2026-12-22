import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ServerError } from './contracts';
import { Painter, places, png, smallLayer, writeLayer, type Place } from './layerDraw';
import { openLayers, type Layer, type LayeredFile } from './layers';
import { tempDir, trusted } from './testing';
import { layered, named, type Design, type Drawn, type Named } from './testingPsd';

const dir = tempDir('layers');
let files = 0;
const path = (ending = 'psd') => join(dir, `${++files}.${ending}`);
/** Red, green, blue and cover of every point, read by ffmpeg. */
const pixels = (file: string): Buffer => execFileSync(trusted.ffmpeg, ['-v', 'error', '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'], { maxBuffer: 1 << 28 });
const at = (data: Buffer, width: number, x: number, y: number) => [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];

async function reading<T>(file: string, use: (psd: LayeredFile) => Promise<T> | T): Promise<T> {
  const psd = await openLayers(file);
  try {
    return await use(psd);
  } finally {
    await psd.close();
  }
}
const find = (psd: LayeredFile, name: string): Place => places(psd).find((p) => p.layer.name === name)!;

/** The file as its layers give it, drawn by us and written as a PNG. */
const together = (file: string) => reading(file, async (psd) => {
  const painter = new Painter(psd, { left: 0, top: 0, right: psd.width, bottom: psd.height });
  const strips = async function* () {
    for await (const { sheet, rows } of painter.strips(psd.layers)) {
      yield Buffer.from(Array.from({ length: rows * painter.cols }, (_, i) => [...sheet.planes.map((plane) => plane[i]!), sheet.cover[i]!]).flat().map((v) => Math.round(v * 255)));
    }
  };
  const out = path('png');
  const parts: Buffer[] = [];
  for await (const part of png(psd.width, psd.height, strips())) parts.push(part);
  writeFileSync(out, Buffer.concat(parts));
  return pixels(out);
});

/** One layer or group as a picture of its own, and where it belongs. */
const alone = (file: string, name: string) => reading(file, async (psd) => {
  const out = path('png');
  const area = await writeLayer(psd, find(psd, name), out);
  return { area, data: area ? pixels(out) : Buffer.alloc(0), width: area ? area.right - area.left : 0 };
});

/** The most that two pictures differ in any value. */
const apart = (a: Buffer, b: Buffer): number => {
  expect(a.length).toBe(b.length);
  return a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i]!)), 0);
};

type Point = [r: number, g: number, b: number, a: number];
/** Mixing for one point, written out plainly and apart from what is tested. */
const over = ([br, bg, bb, ba]: Point, [tr, tg, tb, ta]: Point, strength = 1, mix = (_b: number, t: number) => t): Point => {
  const a = ta * strength;
  const all = a + ba * (1 - a);
  const one = (b: number, t: number) => (all ? (b * ba * (1 - a) + t * a * (1 - ba) + mix(b, t) * a * ba) / all : 0);
  return [one(br, tr), one(bg, tg), one(bb, tb), all];
};
const multiply = (b: number, t: number) => b * t;
const screen = (b: number, t: number) => 1 - (1 - b) * (1 - t);

const [WIDTH, HEIGHT] = [48, 32];
const back = (x: number, y: number): Point => [x / 47, y / 31, 0.5, 1];
const disc = (x: number, y: number): Point => [0.9, 0.2, 0.1, Math.min(1, Math.max(0, 11 - Math.hypot(x - 10, y - 10)))];
const veil = (x: number, y: number) => (x + y) / 40;
const shine = (x: number, _y: number): Point => [1, 1, 1, x / 24];
const card = (_x: number, _y: number): Point => [1, 0.9, 0, 1];
const lines = (_x: number, y: number): Point => [0.3, 0.3, 0.6, y % 3 ? 1 : 0.4];
const shade = (x: number, _y: number): Point => [0.6, 0.5, 0.4, x / 30];

/** A design with everything that has a say in how layers come together. */
const DESIGN: Drawn[] = [
  { name: 'Hintergrund', paint: (x, y) => back(x, y).slice(0, 3) },
  { name: 'Flasche Größe 日本 🍋', at: [6, 4, 20, 20], opacity: 200, paint: disc, mask: { at: [6, 4, 10, 20], outside: 255, paint: (x, y) => [veil(x, y)] } },
  { name: 'Glanz', at: [2, 2, 24, 28], blend: 'scrn', clipped: true, opacity: 128, paint: shine },
  { name: 'Aus', hidden: true, paint: () => [0, 1, 0, 1] },
  { name: 'Preis', opacity: 128, blend: 'norm', layers: [
    { name: 'Karte', at: [28, 6, 16, 12], paint: card },
    { name: 'Text', at: [26, 8, 20, 6], blend: 'mul ', paint: lines },
  ] },
  { name: 'Licht', blend: 'pass', mask: { at: [0, 0, 24, 32], outside: 0, paint: () => [0.5] }, layers: [
    { name: 'Schatten', at: [0, 20, 30, 20], blend: 'mul ', paint: shade },
  ] },
];

const inside = ([left, top, width, height]: [number, number, number, number], x: number, y: number) => x >= left && x < left + width && y >= top && y < top + height;
function whole(x: number, y: number): Point {
  let all = back(x, y);
  if (inside([6, 4, 20, 20], x, y)) {
    let bottle = disc(x - 6, y - 4);
    if (x < 16) bottle[3] *= veil(x - 6, y - 4);
    if (inside([2, 2, 24, 28], x, y)) {
      const mixed = over([bottle[0], bottle[1], bottle[2], 1], shine(x - 2, y - 2), 128 / 255, screen);
      bottle = [mixed[0], mixed[1], mixed[2], bottle[3]];
    }
    all = over(all, bottle, 200 / 255);
  }
  let price: Point = [0, 0, 0, 0];
  if (inside([28, 6, 16, 12], x, y)) price = over(price, card(0, 0));
  if (inside([26, 8, 20, 6], x, y)) price = over(price, lines(0, y - 8), 1, multiply);
  all = over(all, price, 128 / 255);
  if (inside([0, 20, 24, 12], x, y)) {
    const dark = over(all, shade(x, y - 20), 1, multiply);
    all = all.map((v, i) => (v + dark[i]!) / 2) as Point;
  }
  return all;
}

describe('a layered file', () => {
  it('lists layers and groups with their names, eyes, strength and mode', async () => {
    const file = layered(path(), { width: WIDTH, height: HEIGHT, layers: DESIGN });
    await reading(file, (psd) => {
      expect(psd.layers.map((l) => [l.name, l.kind, l.shown, Math.round(l.opacity * 255), l.blend.name, l.clipped])).toEqual([
        ['Hintergrund', 'picture', true, 255, 'Normal', false], ['Flasche Größe 日本 🍋', 'picture', true, 200, 'Normal', false], ['Glanz', 'picture', true, 128, 'Screen', true],
        ['Aus', 'picture', false, 255, 'Normal', false], ['Preis', 'group', true, 128, 'Normal', false], ['Licht', 'group', true, 255, 'Pass Through', false],
      ]);
      expect(psd.layers[4]!.layers!.map((l) => l.name)).toEqual(['Karte', 'Text']);
      expect(find(psd, 'Text')).toMatchObject({ groups: [find(psd, 'Preis').layer.id], opacity: 128 / 255, blend: { mode: 'multiply' }, shown: true });
    });
  });

  const packedAs = (list: Drawn[], pack: 0 | 1 | 2 | 3): Drawn[] => list.map((l) => ({ ...l, pack, ...(l.layers ? { layers: packedAs(l.layers, pack) } : {}) }));

  it.each<[name: string, pack: 0 | 1 | 2 | 3, depth: 8 | 16]>([
    ['as it is', 0, 8], ['PackBits', 1, 8], ['ZIP', 2, 8], ['ZIP with distances', 3, 8], ['as it is', 0, 16], ['PackBits', 1, 16], ['ZIP', 2, 16], ['ZIP with distances', 3, 16],
  ])('puts the layers together to what other programs see: %s, %i, %i bits', async (_name, pack, depth) => {
    const file = layered(path(), { width: WIDTH, height: HEIGHT, depth, layers: packedAs(DESIGN, pack), whole: (x, y) => whole(x, y).slice(0, 3) });
    expect(apart(await together(file), pixels(file))).toBeLessThanOrEqual(1);
  });

  it.each([0, 1, 2, 3] as const)('reads the large kind of file the same way, packing %i', async (pack) => {
    const [small, large] = [false, true].map((big) => layered(path(big ? 'psb' : 'psd'), { width: WIDTH, height: HEIGHT, depth: pack > 1 ? 16 : 8, large: big, layers: packedAs(DESIGN, pack) }));
    expect(apart(await together(small!), await together(large!))).toBe(0);
  });

  it.each([['grey', 1, [0.8], [0.25, 0.5]], ['print colours', 4, [0.9, 0.7, 0.2, 1], [0.1, 0.8, 0.9, 0.6, 0.5]]] as const)('reads %s like ffmpeg reads the picture of the whole', async (_name, mode, below, top) => {
    // With ink, 1 is none of it. Half of the upper layer lets the lower one through, and white is where both have no ink.
    const rgb = (v: readonly number[]) => (mode === 1 ? [v[0]!, v[0]!, v[0]!] : [0, 1, 2].map((i) => v[i]! * v[3]!));
    const mixed = (x: number) => (x < 24 ? [...below] : null);
    const file = layered(path(), { width: 48, height: 8, mode, layers: [{ name: 'Unten', paint: () => [...below] }, { name: 'Oben', at: [24, 0, 24, 8], paint: () => [...top] }], whole: (x) => mixed(x) ?? top.slice(0, -1).map((v, i) => (v + below[i]!) / 2) });
    const ours = await together(file);
    expect(apart(ours.subarray(0, 24 * 4), pixels(file).subarray(0, 24 * 4))).toBeLessThanOrEqual(1);
    const half = rgb(top).map((v, i) => ((v + rgb(below)[i]!) / 2) * 255);
    at(ours, 48, 30, 4).slice(0, 3).forEach((v, i) => expect(Math.abs(v - half[i]!)).toBeLessThan(1.5));
  });
});

describe('one layer as a picture', () => {
  const file = layered(path(), { width: WIDTH, height: HEIGHT, layers: DESIGN });

  it('is cut to what can be seen, keeps its transparency and knows its place', async () => {
    const text = await alone(file, 'Text');
    expect(text.area).toEqual({ left: 26, top: 8, right: 46, bottom: 14 });
    expect(at(text.data, text.width, 0, 0)).toEqual([77, 77, 153, 102]);
    expect(at(text.data, text.width, 5, 1)).toEqual([77, 77, 153, 255]);
    // The disc reaches 11 points from its middle, and its mask closes at the corner of its box.
    const bottle = await alone(file, 'Flasche Größe 日本 🍋');
    expect(bottle.area).toEqual({ left: 6, top: 4, right: 26, bottom: 24 });
    expect(at(bottle.data, bottle.width, 5, 10)[3]).toBe(Math.round((15 / 40) * 255));
    expect(at(bottle.data, bottle.width, 14, 10)).toEqual([230, 51, 26, 255]);
  });

  it('leaves out what lies outside the design', async () => {
    const shadow = await alone(file, 'Schatten');
    // Its box ends below the design, the mask of its group ends in the middle, and its first column is fully see-through.
    expect(shadow.area).toEqual({ left: 1, top: 20, right: 24, bottom: 32 });
    expect(at(shadow.data, shadow.width, 14, 3)[3]).toBe(Math.round((15 / 30) * 0.5 * 255));
    const beside = layered(path(), { width: 20, height: 20, layers: [{ name: 'Daneben', at: [30, 0, 5, 5], paint: () => [1, 0, 0] }, { name: 'Leer', at: [2, 2, 5, 5], paint: () => [1, 0, 0, 0] }, { name: 'Halb', at: [-6, -4, 10, 10], paint: (x, y) => [x / 9, y / 9, 0] }] });
    expect((await alone(beside, 'Daneben')).area).toBeNull();
    expect((await alone(beside, 'Leer')).area).toBeNull();
    const half = await alone(beside, 'Halb');
    expect(half.area).toEqual({ left: 0, top: 0, right: 4, bottom: 6 });
    expect(at(half.data, half.width, 0, 0)).toEqual([170, 113, 0, 255]);
  });

  it('is only where the layer is that it is clipped to', async () => {
    const shine = await alone(file, 'Glanz');
    expect(shine.area).toEqual({ left: 6, top: 4, right: 26, bottom: 24 });
    expect(at(shine.data, shine.width, 14, 10)).toEqual([255, 255, 255, Math.round((18 / 24) * 255)]);
    // A group that is clipped takes everything in it along.
    const nested = layered(path(), { width: 20, height: 20, layers: [{ name: 'Form', at: [5, 5, 10, 10], paint: () => [0, 0, 0] }, { name: 'Gruppe', clipped: true, layers: [{ name: 'Foto', paint: (x) => [x / 19, 0, 0] }] }] });
    expect((await alone(nested, 'Foto')).area).toEqual({ left: 5, top: 5, right: 15, bottom: 15 });
    expect((await alone(nested, 'Gruppe')).area).toEqual({ left: 5, top: 5, right: 15, bottom: 15 });
  });

  it('puts a group together without what is below it', async () => {
    const price = await alone(file, 'Preis');
    expect(price.area).toEqual({ left: 26, top: 6, right: 46, bottom: 18 });
    // Multiplied with the card where there is one, and simply itself beside it.
    expect(at(price.data, price.width, 6, 3)).toEqual([77, 69, 0, 255]);
    expect(at(price.data, price.width, 0, 3)).toEqual([77, 77, 153, 255]);
    expect(at(price.data, price.width, 3, 0)).toEqual([255, 230, 0, 255]);
  });

  it('follows its mask in every way a mask can be set', async () => {
    const mask = (flags: number, more?: Buffer, box: [number, number, number, number] = [4, 4, 4, 4]) => ({ name: 'M', at: [2, 2, 10, 10] as [number, number, number, number], paint: () => [1, 1, 1], mask: { at: box, paint: () => [0.2], outside: 255 as const, flags, ...(more ? { more } : {}) } });
    const cover = async (layer: Drawn) => {
      const { data, width } = await alone(layered(path(), { width: 14, height: 14, layers: [layer] }), 'M');
      return [at(data, width, 0, 0)[3], at(data, width, 3, 3)[3]];
    };
    const half = Buffer.from([1, 128]);
    expect(await cover(mask(0))).toEqual([255, 51]);
    expect(await cover(mask(2))).toEqual([255, 255]); // switched off
    expect(await cover(mask(16, half))).toEqual([255, Math.round((1 - (128 / 255) * 0.8) * 255)]); // half as strong
    expect(await cover(mask(16 | 8, half))).toEqual([255, 51]); // drawn from a path, which has that in it
    // Where it was before a path was added stands in front of its settings.
    expect(await cover(mask(16, Buffer.concat([Buffer.alloc(18), half])))).toEqual([255, Math.round((1 - (128 / 255) * 0.8) * 255)]);
    // Counted from the layer, which only shows when it would miss the layer otherwise.
    const far = { ...mask(1, undefined, [2, 2, 4, 4]), at: [30, 30, 10, 10] as [number, number, number, number] };
    const { data, width } = await alone(layered(path(), { width: 50, height: 50, layers: [far] }), 'M');
    expect([at(data, width, 0, 0)[3], at(data, width, 3, 3)[3]]).toEqual([255, 51]);
  });

  it('is drawn small for a list', async () => {
    const wide = layered(path(), { width: 900, height: 300, layers: [{ name: 'Breit', paint: (x) => (x < 450 ? [1, 0, 0, 1] : [0, 0, 1, 0.5]) }] });
    const small = await reading(wide, (psd) => smallLayer(psd, find(psd, 'Breit'), 90));
    const out = path('png');
    writeFileSync(out, small!);
    const data = pixels(out);
    expect(data.length).toBe(90 * 30 * 4);
    expect(at(data, 90, 10, 10)).toEqual([255, 0, 0, 255]);
    expect(at(data, 90, 80, 10)).toEqual([0, 0, 255, 128]);
  });
});

describe('what only Photoshop can draw', () => {
  const effects = (values: Named) => Buffer.concat([Buffer.from([0, 0, 0, 0, 0, 0, 0, 16]), named(values)]);
  const smart = (values: Named) => Buffer.concat([Buffer.from('soLD'), Buffer.from([0, 0, 0, 4, 0, 0, 0, 16]), named(values)]);
  const fill = (kind: string, colour: Named) => Buffer.concat([Buffer.from([0, 0, 0, 16]), named({ 'Clr ': { '': kind, ...colour } })]);
  const paint = () => [0.5, 0.5, 0.5];
  const layer = async (one: Omit<Drawn, 'name'>): Promise<Layer> => reading(layered(path(), { width: 8, height: 8, layers: [{ name: 'X', ...one }] }), (psd) => psd.layers[0]!);

  it('names effects that are on, and no others', async () => {
    const on = { enab: true, 'Opct': ['#Prc', 40] as [string, number], 'Clr ': { 'Rd  ': 0, 'Grn ': 0, 'Bl  ': 0 } };
    expect((await layer({ paint, blocks: [['lfx2', effects({ 'Scl ': ['#Prc', 100], masterFXSwitch: true, DrSh: on, FrFX: { ...on, enab: false }, ebbl: on })]] })).lacks).toEqual(['drop shadow', 'bevel and emboss']);
    expect((await layer({ paint, blocks: [['lfx2', effects({ masterFXSwitch: false, DrSh: on })]] })).lacks).toEqual([]);
    expect((await layer({ paint, blocks: [['lmfx', effects({ masterFXSwitch: true, frameFXMulti: [on, on] })]] })).lacks).toEqual(['stroke']);
    const unknown = effects({ DrSh: on, 'New ': true, FrFX: on });
    unknown.write('????', unknown.indexOf('bool', unknown.indexOf('New ')));
    expect((await layer({ paint, blocks: [['lfx2', unknown]] })).lacks).toEqual(['drop shadow', 'effects that cannot be read here']);
  });

  it('names filters on smart objects, whose picture is the one that was saved', async () => {
    const one = await layer({ paint, blocks: [['SoLd', smart({ Idnt: 'a', filterFX: { enab: true, filterFXList: [{ 'Nm  ': 'Gaussian Blur...', enab: true }, { 'Nm  ': 'Noise', enab: false }] } })]] });
    expect(one).toMatchObject({ kind: 'smart', filters: ['Gaussian Blur'], lacks: [] });
  });

  it('tells texts, shapes, adjustments and empty layers apart', async () => {
    const nothing = Buffer.alloc(4);
    const kind = async (one: Omit<Drawn, 'name'>) => (await layer(one)).kind;
    expect(await kind({ paint, blocks: [['TySh', nothing]] })).toBe('text');
    expect(await kind({ paint, blocks: [['vmsk', nothing], ['SoCo', fill('RGBC', { 'Rd  ': 1, 'Grn ': 2, 'Bl  ': 3 })]] })).toBe('shape');
    expect(await kind({ blocks: [['curv', nothing]] })).toBe('adjustment');
    expect(await kind({})).toBe('empty');
    expect((await layer({ paint, blocks: [['vmsk', nothing]] })).lacks).toEqual(['the outline of its path']);
  });

  it('draws a layer of one colour that has no picture', async () => {
    const colour = async (kind: string, values: Record<string, number>) => {
      const { area, data } = await alone(layered(path(), { width: 8, height: 6, layers: [{ name: 'X', blocks: [['SoCo', fill(kind, values)]], mask: { at: [0, 0, 4, 6], paint: () => [1] } }] }), 'X');
      expect(area).toEqual({ left: 0, top: 0, right: 4, bottom: 6 });
      return at(data, 4, 1, 1);
    };
    expect(await colour('RGBC', { 'Rd  ': 255, 'Grn ': 128, 'Bl  ': 0 })).toEqual([255, 128, 0, 255]);
    expect(await colour('CMYC', { 'Cyn ': 0, Mgnt: 50, 'Ylw ': 100, Blck: 0 })).toEqual([255, 128, 0, 255]);
    expect(await colour('Grsc', { 'Gry ': 100 })).toEqual([0, 0, 0, 255]);
    expect(await colour('HSBC', { 'H   ': 120, Strt: 100, Brgh: 50 })).toEqual([0, 128, 0, 255]);
  });

  it('says which colours and depths it cannot take apart', async () => {
    const lab = layered(path(), { width: 8, height: 8, mode: 9, layers: [{ name: 'X', paint }] });
    await expect(openLayers(lab)).rejects.toMatchObject({ code: 'unsupported', message: expect.stringContaining('Lab') });
    const deep = layered(path(), { width: 8, height: 8, layers: [{ name: 'X', paint }] });
    writeFileSync(deep, Buffer.concat([readFileSync(deep).subarray(0, 22), Buffer.from([0, 32]), readFileSync(deep).subarray(24)]));
    await expect(openLayers(deep)).rejects.toMatchObject({ code: 'unsupported', message: expect.stringContaining('32 bits') });
  });
});

describe('a broken or hostile file', () => {
  /** Reads everything there is in a file. */
  const everything = async (file: string) => {
    try {
      await reading(file, async (psd) => { for (const place of places(psd)) await smallLayer(psd, place, 32); });
      return 'fine';
    } catch (error) {
      if (!(error instanceof ServerError)) throw error;
      return error.message;
    }
  };
  const design = (layers: Drawn[], more: Partial<Design> = {}) => readFileSync(layered(path(), { width: 16, height: 12, layers, ...more }));
  const small: Drawn[] = [
    { name: 'A', pack: 1, paint: (x, y) => [x / 15, y / 11, 0, 1], mask: { at: [2, 2, 4, 4], paint: () => [0.5] } },
    { name: 'B', layers: [{ name: 'C', pack: 3, at: [1, 1, 9, 5], paint: (x) => [x / 9, 0, 0, 1] }] },
  ];

  it('ends in a plain message wherever it is cut off', async () => {
    const bytes = design(small);
    const file = path();
    // The picture of the whole at the end is not read, and what stands before it is needed.
    const needed = bytes.length - 16 * 12 * 2;
    for (let length = 0; length < needed; length += 17) {
      writeFileSync(file, bytes.subarray(0, length));
      expect(await everything(file), `${length} bytes`).toBe('This Photoshop file is damaged.');
    }
  });

  it.each([8, 16] as const)('never asks for endless memory or time, whichever number is wrong, %i bits', async (depth) => {
    const bytes = design(small, { depth });
    const file = path();
    const before = process.memoryUsage().arrayBuffers;
    const said = new Set<string>();
    for (let i = 4; i < bytes.length - 100; i += 13) {
      for (const wrong of [0xff, 0x7f, 0x00]) {
        const broken = Buffer.from(bytes);
        broken.fill(wrong, i, i + (i % 3) + 1);
        writeFileSync(file, broken);
        said.add(await everything(file));
      }
    }
    expect([...said].filter((s) => !/fine|damaged|taken apart/.test(s))).toEqual([]);
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(400e6);
  }, 60_000);

  it('does not unpack more than belongs to a layer', async () => {
    const file = path();
    const bomb = Buffer.concat([Buffer.from([0, 2]), deflateSync(Buffer.alloc(60e6))]);
    writeFileSync(file, design([{ name: 'A', raw: bomb, paint: () => [0, 0, 0] }]));
    const began = performance.now();
    expect(await everything(file)).toBe('fine');
    expect(performance.now() - began).toBeLessThan(500);
    // A row that claims to be longer than any way of packing could make it.
    writeFileSync(file, design([{ name: 'A', raw: Buffer.concat([Buffer.from([0, 1, 0xff, 0xff]), Buffer.alloc(1e6)]), paint: () => [0, 0, 0] }]));
    expect(await everything(file)).toBe('This Photoshop file is damaged.');
  });

  it('refuses groups without end', async () => {
    let layers: Drawn[] = [{ name: 'deep', paint: () => [0, 0, 0] }];
    for (let i = 0; i < 60; i++) layers = [{ name: `${i}`, layers }];
    const file = path();
    writeFileSync(file, design(layers));
    expect(await everything(file)).toBe('This Photoshop file is damaged.');
  });

  it('still opens a file without layers', async () => {
    const file = layered(path(), { width: 8, height: 8, layers: [] });
    await reading(file, (psd) => expect(psd.layers).toEqual([]));
  });
});

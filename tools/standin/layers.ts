/** A made-up poster as a Photoshop file, taken apart by the real reader. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LayerPlace } from '../../packages/core/src/index';
import { places, smallLayer, writeLayer, writeWhole } from '../../apps/server/src/layerDraw';
import { listLayers } from '../../apps/server/src/layerList';
import { openLayers } from '../../apps/server/src/layers';
import { layered, named, type Drawn } from '../../apps/server/src/testingPsd';

const [WIDTH, HEIGHT] = [800, 1000];
const LETTERS: Record<string, string> = {
  A: '01110100011000111111100011000110001', C: '01110100011000010000100001000101110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000', H: '10001100011000111111100011000110001', I: '11111001000010000100001000010011111',
  K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111', R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110', '7': '11111000010001000100010000100001000', '9': '01110100011000101111000010000101110', $: '00100011111010001110001011111000100',
};
/** Text in square dots, as one layer. */
function words(name: string, text: string, left: number, top: number, dot: number, colour: number[], more: Partial<Drawn> = {}): Drawn {
  const lit = (x: number, y: number) => {
    const [col, row] = [Math.floor(x / dot), Math.floor(y / dot)];
    return LETTERS[text[Math.floor(col / 6)] ?? ' ']?.[row * 5 + (col % 6)] === '1' && col % 6 < 5;
  };
  return { name, at: [left, top, text.length * 6 * dot, 7 * dot], paint: (x, y) => [...colour, lit(x, y) ? 1 : 0], blocks: [['TySh', Buffer.alloc(2)]], ...more };
}
const soft = (distance: number, edge = 1.5) => Math.min(1, Math.max(0, 0.5 - distance / edge));
const numbers = (...all: number[]) => Buffer.concat(all.map((n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; }));

const POSTER: Drawn[] = [
  { name: 'Background', paint: (x, y) => [0.93 - y / 2600, 0.86 - y / 2100, 0.76 - y / 1700] },
  { name: 'Warmer', blocks: [['phfl', Buffer.alloc(4)]] },
  { name: 'Product', blend: 'pass', layers: [
    { name: 'Shadow on the table', at: [90, 640, 620, 150], blend: 'mul ', opacity: 150, paint: (x, y) => [0.2, 0.13, 0.08, 0.9 * (1 - Math.min(1, Math.hypot((x - 310) / 310, (y - 75) / 75))) ** 0.7] },
    { name: 'Handle', at: [500, 440, 230, 64], paint: (x, y) => [0.17 + y / 700, 0.12 + y / 700, 0.1 + y / 700, soft(Math.max(Math.abs(y - 32) - 22, x - 206) + 2)] },
    { name: 'Pan', at: [120, 280, 440, 440], paint: (x, y) => { const r = Math.hypot(x - 220, y - 220); const rim = r > 180 ? 0.14 : 0; const lit = 0.16 + rim + (440 - y) / 2600; return [lit, lit, lit + 0.02, soft(r - 216)]; } },
    { name: 'Shine', at: [170, 330, 260, 200], blend: 'scrn', opacity: 140, paint: (x, y) => [1, 0.97, 0.9, 0.55 * Math.max(0, 1 - Math.hypot((x - 110) / 120, (y - 80) / 70))] },
    { name: 'Old handle, do not use', at: [500, 520, 200, 50], hidden: true, paint: () => [0.7, 0.2, 0.1, 1] },
  ] },
  { name: 'Words', layers: [
    words('Headline', 'SEAR LIKE', 70, 90, 12, [0.13, 0.1, 0.08]), words('Headline, second line', 'A CHEF', 70, 190, 12, [0.75, 0.24, 0.12]),
    { name: 'Price tag', at: [560, 780, 180, 90], paint: (x, y) => [0.75, 0.24, 0.12, soft(Math.hypot(Math.max(0, Math.abs(x - 90) - 65), Math.max(0, Math.abs(y - 45) - 20)) - 24)], blocks: [['lfx2', Buffer.concat([numbers(0, 16), named({ DrSh: { enab: true }, FrFX: { enab: true } })])]] },
    words('Price', '$79', 604, 800, 7, [1, 0.98, 0.94]),
  ] },
];

/** Writes the file and what the server would have made of it, once. */
export async function makePoster(folder: string): Promise<void> {
  const [psdFile, picture] = [join(folder, 'poster.psd'), join(folder, 'poster.png')];
  if (existsSync(picture)) return;
  const psd = await openLayers(layered(psdFile, { width: WIDTH, height: HEIGHT, layers: POSTER }));
  await writeWhole(psd, picture);
  await psd.close();
}

async function reading<T>(folder: string, use: (psd: Awaited<ReturnType<typeof openLayers>>) => Promise<T> | T): Promise<T> {
  const psd = await openLayers(join(folder, 'poster.psd'));
  try {
    return await use(psd);
  } finally {
    await psd.close();
  }
}

export const posterLayers = (folder: string) => reading(folder, listLayers);
export const posterLayer = (folder: string, id: number) => reading(folder, (psd) => smallLayer(psd, places(psd).find((p) => p.layer.id === id)!, 160));

/** One layer as a picture, with its place, ready to be taken in like an upload. */
export const takePosterLayer = (folder: string, fileId: string, id: number, to: string) => reading(folder, async (psd) => {
  const place = places(psd).find((p) => p.layer.id === id)!;
  const area = await writeLayer(psd, place, to);
  if (!area) return null;
  const layer: LayerPlace = {
    fileId, order: id, ...(place.groups.length ? { groups: place.groups } : {}), aspect: WIDTH / HEIGHT, opacity: place.opacity, blend: place.blend.mode, ...(place.shown ? {} : { off: true }),
    area: { x: area.left / WIDTH, y: area.top / HEIGHT, width: (area.right - area.left) / WIDTH, height: (area.bottom - area.top) / HEIGHT },
  };
  return { name: `${place.layer.name}.png`, bytes: readFileSync(to), layer };
});

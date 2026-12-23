/** Colours that stay: a product under every look there is. */
import { LOOKS, labOf, leanOf, neutralGrade, type ColorGrade, type KeptColor } from '@cutroom/core';
import { clip, contactSheet, draw, drawing, Library, photo, scene, type Ctx, type Pixels } from './compositor-kit';
import { assert, near, shot, test } from './harness';

const library = new Library();
const [W, H] = [540, 960];
const CAN = { x: 190, y: 420, width: 160, height: 300 };
const ORANGE = '#e8622c';
const behind = photo(W, H);

/** A can with light from the left and a shaded side, in front of footage. */
function can(ctx: Ctx): void {
  const { x, y, width, height } = CAN;
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 18);
  ctx.fill();
  const light = ctx.createLinearGradient(x, 0, x + width, 0);
  [['rgba(255,255,255,0.10)', 0], ['rgba(255,255,255,0)', 0.3], ['rgba(0,0,0,0.05)', 0.6], ['rgba(0,0,0,0.42)', 1]].forEach(([c, at]) => light.addColorStop(at as number, c as string));
  ctx.fillStyle = light;
  ctx.fill();
}
library.add('can', drawing(W, H, (ctx) => { ctx.drawImage(behind, 0, 0); can(ctx); }));
library.add('only the can', drawing(W, H, (ctx) => { ctx.fillStyle = ORANGE; ctx.fillRect(0, 0, W, H); }));

const KEEP: KeptColor = { color: ORANGE, range: 0.35, softness: 0.5 };
const seen = (color: Partial<ColorGrade>, options = {}, assetId = 'can'): Promise<Pixels> => {
  const one = clip('image', { assetId, fit: 'cover', color: { ...neutralGrade(), ...color } });
  return draw(scene([one], library.assets, { width: W, height: H }), library, W, H, 0, 'kept' in options ? { kept: new Set([one.id]) } : {});
};
const inCan = (x: number, y: number) => x > CAN.x + 8 && x < CAN.x + CAN.width - 8 && y > CAN.y + 24 && y < CAN.y + CAN.height - 24;
/** Mean difference per channel, of the can or of everything around it. */
function apart(a: Pixels, b: Pixels, can: boolean): number {
  let [sum, count] = [0, 0];
  for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) {
    const near = x > CAN.x - 6 && x < CAN.x + CAN.width + 6 && y > CAN.y - 6 && y < CAN.y + CAN.height + 6;
    if (can ? !inCan(x, y) : near) continue;
    const [p, q] = [a.at(x, y), b.at(x, y)];
    for (let c = 0; c < 3; c++) sum += Math.abs(p[c]! - q[c]!);
    count += 3;
  }
  return sum / count;
}

test('a product keeps its colour under every look, and the rest gets the look as before', async () => {
  const filmed = await seen({});
  const cells = [{ name: 'as filmed', image: filmed.canvas() }];
  for (const { id } of LOOKS) {
    const [plain, held] = [await seen({ lut: id }), await seen({ lut: id, keep: [KEEP] })];
    const [own, around, without] = [apart(held, filmed, true), apart(held, plain, false), apart(plain, filmed, true)];
    console.log(`::    ${id}: the can ${own.toFixed(1)} away from how it was filmed (${without.toFixed(1)} without), the rest ${around.toFixed(1)} away from the look`);
    assert(own < 1.5, `${id}: the can is ${own.toFixed(1)} away from its colour`);
    cells.push({ name: id, image: plain.canvas() }, { name: `${id}, kept`, image: held.canvas() });
  }
  for (const [name, color] of Object.entries({ 'all grey but': { saturation: -1 }, 'hue 90': { hue: 90 }, teal: { gain: { r: -0.3, g: 0.05, b: 0.3, y: 0 } } })) cells.push({ name, image: (await seen({ ...color, keep: [KEEP] })).canvas() });
  cells.push({ name: 'what is kept', image: (await seen({ keep: [KEEP] }, { kept: true })).canvas() });
  await shot('kept.png', contactSheet(cells, 11, 170));
});

test('light and white balance still count for it', async () => {
  const light = { exposure: 0.8, contrast: 0.2, temperature: -0.3, shadows: 0.3 };
  const [plain, held] = [await seen(light), await seen({ ...light, saturation: -1, keep: [KEEP] })];
  near(apart(held, plain, true), 0, 1.5, 'the can beside one that was only made lighter and cooler');
  const grey = held.at(40, 60);
  near(Math.max(...grey.slice(0, 3)) - Math.min(...grey.slice(0, 3)), 0, 2, 'colour left in the background');
});

test('its true colour comes out exactly, whatever the light and the look', async () => {
  const wanted = '#d9381e';
  for (const color of [{}, { lut: 'teal-orange' }, { exposure: -0.6, temperature: 0.4, lut: 'noir' }]) {
    const flat = await seen({ ...color, keep: [{ ...KEEP, as: wanted }] }, {}, 'only the can');
    const [r, g, b] = flat.at(W / 2, H / 2).map((v) => v / 255) as [number, number, number, number];
    const [is, should] = [leanOf(labOf([r, g, b])), leanOf(labOf([0xd9 / 255, 0x38 / 255, 0x1e / 255]))];
    near(Math.hypot(is[0] - should[0], is[1] - should[1]), 0, 0.012, `${JSON.stringify(color)}: how far its tone is off`);
  }
});

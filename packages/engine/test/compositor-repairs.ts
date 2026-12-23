/** Effects that repair a picture are measured against what it would look like without the fault. */
import { defaultParams, defaultTransform, type Clip, type Effect } from '@cutroom/core';
import { clip, contactSheet, draw, drawing, Library, photo, scene, type Ctx, type Pixels } from './compositor-kit';
import { assert, near, shot, test } from './harness';

const library = new Library();
const [W, H] = [540, 960];
const effect = (type: string, params: Effect['params'] = {}): Effect => ({ id: type, type, enabled: true, params: { ...defaultParams(type), ...params } });
const shown = (id: string, fields: Partial<Clip> = {}): Clip => clip('image', { assetId: id, fit: 'cover', ...fields });
/** At the size of the picture itself, so that a pixel stays a pixel. */
const seen = (id: string, effects: Effect[] = [], fields: Partial<Clip> = {}, [width, height] = [W, H]): Promise<Pixels> =>
  draw(scene([shown(id, { effects, ...fields })], library.assets, { width, height }), library, width, height);

/** The same on every computer. */
function randoms(seed: number): () => number {
  let state = seed;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

/** Changes every pixel of a picture. */
function changed(source: OffscreenCanvas, change: (rgb: [number, number, number], x: number, y: number) => readonly number[]): OffscreenCanvas {
  const { width, height } = source;
  const image = source.getContext('2d')!.getImageData(0, 0, width, height);
  for (let i = 0; i < image.data.length; i += 4) {
    const to = change([image.data[i]!, image.data[i + 1]!, image.data[i + 2]!], (i / 4) % width, Math.floor(i / 4 / width));
    for (let c = 0; c < 3; c++) image.data[i + c] = to[c]!;
  }
  return drawing(width, height, (ctx) => ctx.putImageData(image, 0, 0));
}

/** How close two pictures are, in decibels. Three more is half the error. */
function closeness(a: Pixels, b: Pixels): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < a.data.length; i++) if (i % 4 < 3) { sum += (a.data[i]! - b.data[i]!) ** 2; count++; }
  return -10 * Math.log10(sum / count / 255 ** 2);
}

const clean = photo(W, H);
library.add('clean', clean);

test('less noise finds the picture under the grain', async () => {
  const random = randoms(7);
  const bell = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const truth = await seen('clean');
  const cells = [];
  for (const [sigma, amount, least] of [[4, 0.15, 3], [11, 0.4, 6], [24, 0.9, 6]] as const) {
    const noisy = library.add(`grain ${sigma}`, changed(clean, (rgb) => rgb.map((v) => v + bell() * sigma)));
    const [before, after] = [await seen(noisy), await seen(noisy, [effect('denoise', { amount })])];
    const gain = closeness(after, truth) - closeness(before, truth);
    console.log(`::    grain ${sigma}: ${closeness(before, truth).toFixed(1)} dB, ${closeness(after, truth).toFixed(1)} dB with ${amount}`);
    assert(gain > least, `grain of ${sigma} levels: only ${gain.toFixed(1)} dB better`);
    cells.push({ name: `grain ${sigma}`, image: before.canvas() }, { name: `less noise ${amount}`, image: after.canvas() });
  }
  await shot('less-noise.png', contactSheet(cells, 6, 400));
});

test('less noise leaves a clean picture nearly alone', async () => {
  const [truth, after] = [await seen('clean'), await seen('clean', [effect('denoise')])];
  assert(closeness(after, truth) > 38, `${closeness(after, truth).toFixed(1)} dB`);
});

// ---------------------------------------------------------------------------------------------------------------------

/** Spots of about ten pixels, and pores of a single one. */
const spots = (x: number, y: number) => Math.sin(x / 3.4) * Math.sin(y / 3.1);
const swatches = { pale: '#f3d3bd', light: '#dca07e', tan: '#b97a55', brown: '#83502f', deep: '#4a2b1d' };

test('smoother skin evens out blotches, keeps pores, and leaves everything else alone', async () => {
  const random = randoms(3);
  for (const [name, color, isSkin] of [...Object.entries(swatches).map(([n, c]) => [n, c, true] as const), ['a blue shirt', '#3a5f93', false], ['a green wall', '#5f8f62', false], ['a white wall', '#dfe0e2', false]] as const) {
    const size = 540;
    const flat = drawing(size, size, (ctx) => { ctx.fillStyle = color; ctx.fillRect(0, 0, size, size); });
    const level = parseInt(color.slice(1, 3), 16);
    const [bumps, pores] = [level * 0.045, level * 0.03];
    const patch = library.add(name, changed(flat, (rgb, x, y) => { const pore = (random() - 0.5) * 2 * pores; return rgb.map((v) => v + spots(x, y) * bumps + pore); }));
    /** How much of the spots and of the pores there is in the red of a picture. */
    const measure = (p: Pixels) => {
      let [with_, norm, rough] = [0, 0, 0];
      for (let y = 30; y < 130; y++) for (let x = 30; x < 130; x++) {
        with_ += p.at(x, y)[0] * spots(x, y);
        norm += spots(x, y) ** 2;
        rough += (p.at(x, y)[0] - (p.at(x - 1, y)[0] + p.at(x + 1, y)[0] + p.at(x, y - 1)[0] + p.at(x, y + 1)[0]) / 4) ** 2;
      }
      return { spots: with_ / norm, pores: Math.sqrt(rough) };
    };
    const at = { transform: { ...defaultTransform(), scale: 1 } };
    const [before, after] = [measure(await seen(patch, [], at, [size, size])), measure(await seen(patch, [effect('skin', { amount: 0.8, size: 28 })], at, [size, size]))];
    const [bumpy, fine] = [after.spots / before.spots, after.pores / before.pores];
    console.log(`::    ${name}: ${Math.round(bumpy * 100)} % of the blotches, ${Math.round(fine * 100)} % of the pores`);
    if (isSkin) assert(bumpy < 0.45 && fine > 0.6, `${name}: ${bumpy.toFixed(2)} of the blotches and ${fine.toFixed(2)} of the pores are left`);
    else assert(bumpy > 0.97, `${name} is not skin, but ${bumpy.toFixed(2)} of its texture is left`);
  }
});

test('smoother skin keeps eyes, hair and the edge of a face', async () => {
  const [before, after] = [await seen('clean'), await seen('clean', [effect('skin', { amount: 1 })])];
  await shot('skin.png', contactSheet([{ name: 'before', image: before.canvas() }, { name: 'smoother skin 1', image: after.canvas() }], 2, 540));
  // The face of the drawing has its middle at 40 % and 52 %; its eyes are 6.4 to the side and 3 up, in hundredths of the width.
  const u = W / 100;
  const [x, y] = [W * 0.4, H * 0.52];
  for (const [name, dx, dy] of [['pupil', 6.4, -3], ['white of the eye', 8.8, -3], ['hair', 0, -26], ['mouth', 0, 10]] as const) {
    const [a, b] = [before.at(x + dx * u, y + dy * u), after.at(x + dx * u, y + dy * u)];
    for (let c = 0; c < 3; c++) near(b[c]!, a[c]!, 6, `${name}, colour ${c}`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------

/** A grid of straight lines as a very wide lens shows it: what lies so many radians to the side is that much further from the middle. */
function bent(width: number, height: number, radians: number): OffscreenCanvas {
  const half = Math.hypot(width, height) / 2;
  const flat = drawing(width, height, (ctx) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height); });
  const ink = (v: number): number => { const d = Math.abs(v - Math.round(v / 60) * 60); return Math.min(1, Math.max(0, 2.5 - d)); };
  const darkness = (dx: number, dy: number): number => {
    const turn = (Math.hypot(dx, dy) / half) * radians;
    const far = turn > 1e-6 ? (Math.tan(turn) / turn) * radians : radians;
    return Math.max(ink(dx * far), ink(dy * far));
  };
  const inside = [1 / 6, 1 / 2, 5 / 6];
  return changed(flat, (_, x, y) => {
    let sum = 0;
    for (const i of inside) for (const j of inside) sum += darkness(x + i - width / 2, y + j - height / 2);
    return [255, 255, 255].map((v) => v * (1 - sum / 9));
  });
}

/** How far the dark lines that cross the rows of a picture, or its columns, are from where they cross the one next to the middle. */
function wander(p: Pixels, rows: boolean): number {
  const [long, wide] = rows ? [p.height, p.width] : [p.width, p.height];
  const linesAt = (along: number): number[] => {
    const found: number[] = [];
    let [sum, weight, length, darkest] = [0, 0, 0, 0];
    for (let i = 0; i <= wide; i++) {
      const dark = i < wide ? 255 - p.at(rows ? i : along, rows ? along : i)[0] : 0;
      if (dark > 40) { sum += dark * i; weight += dark; length++; darkest = Math.max(darkest, dark); continue; }
      // A longer or a lighter one is a line that runs along here, or the edge of it.
      if (length < 14 && darkest > 200) found.push(sum / weight);
      [sum, weight, length, darkest] = [0, 0, 0, 0];
    }
    return found;
  };
  const middle = linesAt(Math.round(long / 2) + 25);
  let worst = 0;
  for (let along = 4; along < long - 4; along += 7) {
    for (const at of linesAt(along)) if (at > 12 && at < wide - 12) worst = Math.max(worst, Math.min(...middle.map((m) => Math.abs(m - at))));
  }
  return worst;
}

test('straightens what a wide lens bent', async () => {
  const cells = [];
  for (const [width, height] of [[960, 540], [540, 960]] as const) {
    for (const amount of [0.4, 0.8]) {
      const grid = library.add(`grid ${width} ${amount}`, bent(width, height, amount * 1.25));
      const [before, after] = [await seen(grid, [], {}, [width, height]), await seen(grid, [effect('lens', { amount })], {}, [width, height])];
      const [was, is] = [before, after].map((p) => Math.max(wander(p, true), wander(p, false)));
      console.log(`::    ${width}x${height}, ${amount}: lines wander ${was!.toFixed(1)} px before and ${is!.toFixed(1)} after`);
      if (width > height) cells.push({ name: `bent ${amount}`, image: before.canvas() }, { name: 'straightened', image: after.canvas() });
      await shot('lens.png', contactSheet(cells, 2, 640));
      assert(is! < 1.6, `lines still wander by ${is!.toFixed(1)} px`);
    }
  }
});

test('bending never shows anything from outside the picture', async () => {
  // The rim is red, and behind the picture lies green. Whatever is green or missing came from outside.
  const plain = (ctx: Ctx) => { ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); };
  library.add('wide', drawing(960, 540, plain));
  const cells = [];
  for (const [type, all] of [['lens', [-1, -0.4, 0.4, 1]], ['bulge', [-1, -0.4, 0.4, 1]]] as const) {
    for (const amount of all) {
      for (const [width, height] of [[960, 540], [540, 960], [600, 600]] as const) {
        const s = scene([clip('solid', { fill: '#00ff00' }), shown('wide', { effects: [effect(type, { amount })] })], library.assets, { width, height });
        const out = await draw(s, library, width, height);
        let worst = 0;
        for (let i = 0; i < out.data.length; i += 4) worst = Math.max(worst, Math.abs(out.data[i]! - 128), Math.abs(out.data[i + 1]! - 128));
        near(worst, 0, 2, `${type} ${amount} at ${width}x${height}`);
      }
      cells.push({ name: `${type} ${amount}`, image: (await seen('clean', [effect(type, { amount })])).canvas() });
    }
  }
  await shot('bending.png', contactSheet(cells, 8, 270));
});

test('a place that is hidden stays on its thing when the lens is straightened', async () => {
  // A white square on black, off to the side, is covered by a spot that was laid on it in the footage.
  library.add('thing', drawing(960, 540, (ctx) => { ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, 960, 540); ctx.fillStyle = '#ffffff'; ctx.fillRect(720, 330, 100, 100); }));
  const spot = effect('spot', { style: 'solid', color: '#ff0000', shape: 'box', softness: 0, x: 770 / 960, y: 380 / 540, width: 110 / 960, height: 110 / 540 });
  const lens = effect('lens', { amount: 1 });
  const white = (p: Pixels) => { let n = 0; for (let i = 0; i < p.data.length; i += 4) if (p.data[i + 1]! > 60) n++; return n; };
  const orders = await Promise.all([[lens], [lens, spot], [spot, lens]].map((effects) => seen('thing', effects, {}, [960, 540]).then(white)));
  assert(orders[0]! > 5000, 'the thing has to be there without the spot');
  near(orders[1]!, 0, 0, 'lens first');
  near(orders[2]!, 0, 0, 'spot first');
});

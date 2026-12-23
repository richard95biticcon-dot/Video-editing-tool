/** Things that belong to a place in the picture: hidden spots and steadied shots. And colours by numbers. */
import { defaultParams, defaultTransform, makeLayer, neutralGrade, packShake, pictureOnCanvas, resolveGrade, spotOnCanvas, type Clip, type ColorGrade, type Effect, type Spot } from '@cutroom/core';
import { balanced, gradeColors, matched, measureColors, type Colors } from '../src/matching';
import { clip, compositor, contactSheet, draw, drawing, Library, photo, Pixels, scene } from './compositor-kit';
import { assert, near, shot, test } from './harness';

const library = new Library();
/** Grey, with a red dot in one place and a green one beside it. */
const DOT: Spot = { x: 0.62, y: 0.36, width: 0.08, height: 0.08 * (16 / 9), turn: 0 };
library.add('dot', drawing(1280, 720, (ctx) => {
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 1280, 720);
  for (const [color, x] of [['#ff0000', DOT.x], ['#00ff00', DOT.x - 0.14]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x * 1280, DOT.y * 720, 0.04 * 1280, 0, Math.PI * 2);
    ctx.fill();
  }
}), { kind: 'video', duration: 10, fps: 30 });
library.add('photo', photo(1280, 720), { kind: 'video', duration: 10, fps: 30 });
library.add('tall', photo(1080, 1920));

const spot = (params: Effect['params'] = {}): Effect => ({ id: 'fx', type: 'spot', enabled: true, params: { ...defaultParams('spot'), ...params } });
const corrected = (params: Effect['params']): Effect => ({ id: 'fx', type: 'local-color', enabled: true, params: { ...defaultParams('local-color'), ...params } });
const at = (fields: Partial<Clip['transform']>): Clip['transform'] => ({ ...defaultTransform(), ...fields });
const film = (fields: Partial<Clip> = {}): Clip => clip('video', { assetId: 'dot', ...fields });

/** Middle and size of everything of one colour. */
function find(p: Pixels, is: (r: number, g: number, b: number) => boolean): { x: number; y: number; count: number } {
  let [x, y, count] = [0, 0, 0];
  for (let j = 0; j < p.height; j++) {
    for (let i = 0; i < p.width; i++) {
      const [r, g, b] = p.at(i, j);
      if (!is(r, g, b)) continue;
      x += i + 0.5;
      y += j + 0.5;
      count++;
    }
  }
  return { x: x / count, y: y / count, count };
}
const red = (r: number, g: number, b: number) => r > 200 && g < 90 && b < 90;
const green = (r: number, g: number, b: number) => g > 200 && r < 90 && b < 90;
const blue = (r: number, g: number, b: number) => b > 200 && r < 90 && g < 90;

const WAYS: Partial<Clip>[] = [
  {}, { fit: 'contain' }, { transform: at({ flipX: true }) }, { transform: at({ rotation: 35, scale: 0.8 }) }, { transform: at({ flipX: true, rotation: -20, x: 0.1 }) },
  { transform: at({ flipY: true, scale: 1.6 }), crop: { left: 0.1, right: 0.05, top: 0, bottom: 0.1 } },
];

test('a spot covers its thing and nothing beside it, however the clip lies', async () => {
  for (const way of WAYS) {
    const bare = await draw(scene([film(way)], library.assets), library, 960, 540);
    const [dot, other] = [find(bare, red), find(bare, green)];
    assert(dot.count > 500, `the dot is in the picture: ${JSON.stringify(way)}`);
    const covered = await draw(scene([film({ ...way, effects: [spot({ ...DOT, style: 'solid', color: '#0000ff', softness: 0 })] })], library.assets), library, 960, 540);
    near(find(covered, red).count, 0, 12, `red left of ${JSON.stringify(way)}`);
    near(find(covered, green).count, other.count, other.count * 0.01, `green of ${JSON.stringify(way)}`);
    const cover = find(covered, blue);
    near(cover.x, dot.x, 0.7, 'x');
    near(cover.y, dot.y, 0.7, 'y');
    near(cover.count / dot.count, 1, 0.06, 'size');
  }
});

test('core knows where the engine draws', async () => {
  for (const way of WAYS) {
    const s = scene([film(way)], library.assets);
    const picture = await draw(s, library, 960, 540);
    const canvas = { width: 960, height: 540 };
    const place = spotOnCanvas(pictureOnCanvas(makeLayer(s.seq.tracks[0]!.clips[0]!, s.seq.tracks[0]!, 0, 30), { width: 1280, height: 720 }, canvas), DOT);
    const dot = find(picture, red);
    near(place.cx, dot.x, 0.6, `x of ${JSON.stringify(way)}`);
    near(place.cy, dot.y, 0.6, `y of ${JSON.stringify(way)}`);
  }
});

test('a steadied shot is drawn where core says, with its mask and edges in place', async () => {
  const shake = packShake(16 / 9, Array.from({ length: 60 }, (_, i) => ({ t: i / 30, x: i ? 0.03 * (Math.sin(i * 2) - Math.sin(i * 2 - 2)) : 0, y: i ? 0.02 * (Math.cos(i * 1.7) - Math.cos(i * 1.7 - 1.7)) : 0, turn: i ? 1.5 * (Math.sin(i * 1.3) - Math.sin(i * 1.3 - 1.3)) : 0 })));
  const steady = { enabled: true, strength: 1, zoom: 1.12, assetId: 'dot', shake };
  for (const way of WAYS) {
    for (const frame of [7, 20]) {
      const s = scene([film({ ...way, steady })], library.assets);
      const dot = find(await draw(s, library, 960, 540, frame), red);
      const place = spotOnCanvas(pictureOnCanvas(makeLayer(s.seq.tracks[0]!.clips[0]!, s.seq.tracks[0]!, frame, 30), { width: 1280, height: 720 }, { width: 960, height: 540 }), DOT);
      near(place.cx, dot.x, 0.7, `x at ${frame} of ${JSON.stringify(way)}`);
      near(place.cy, dot.y, 0.7, `y at ${frame} of ${JSON.stringify(way)}`);
      const covered = await draw(scene([film({ ...way, steady, effects: [spot({ ...DOT, style: 'solid', color: '#0000ff', softness: 0 })] })], library.assets), library, 960, 540, frame);
      near(find(covered, red).count, 0, 12, 'red left');
    }
  }
  // The frame itself does not move: a clip that is half as large still ends at the same pixel.
  const small = film({ steady, transform: at({ scale: 0.5 }), assetId: 'photo' });
  const p = await draw(scene([{ ...small, steady: { ...steady, assetId: 'photo' } }], library.assets), library, 960, 540, 20);
  near(p.at(239, 270)[3] * (p.at(239, 270)[0] + p.at(239, 270)[2]), 0, 1, 'outside');
  assert(p.at(242, 200)[2] > 60, 'inside');
});

test('it looks the same in a small preview and in the export, and a face is nobody anymore', async () => {
  const face: Effect['params'] = { x: 0.4, y: 0.52, width: 0.21, height: 0.62 };
  const cells: { name: string; image: OffscreenCanvas }[] = [];
  for (const params of [{ style: 'blur' }, { style: 'pixels' }, { style: 'pixels', shape: 'box', softness: 0 }, { style: 'solid' }, { style: 'blur', strength: 0 }, { style: 'pixels', strength: 1, turn: 20 }]) {
    const s = scene([film({ assetId: 'photo', effects: [spot({ ...face, ...params } as Effect['params'])] })], library.assets);
    const [large, small] = [await draw(s, library, 1280, 720), await draw(s, library, 640, 360)];
    const off = large.shrink(2).difference(small);
    assert(off < 1.2, `${JSON.stringify(params)}: preview and export differ by ${off.toFixed(2)}`);
    cells.push({ name: Object.values(params).join(', '), image: large.canvas() });
  }
  await shot('f-spots.png', contactSheet(cells, 3, 640));
});

test('a spot on an adjustment lies on the canvas', async () => {
  const under = film();
  const cover = clip('adjustment', { transform: at({ flipX: true }), effects: [spot({ x: 0.25, y: 0.5, width: 0.1, height: 0.2, style: 'solid', color: '#0000ff', softness: 0 })] });
  const found = find(await draw(scene([under, cover], library.assets), library, 960, 540), blue);
  near(found.x, 240, 0.6, 'x');
  near(found.y, 270, 0.6, 'y');
});

test('nothing is done for a place without a size', async () => {
  const plain = await draw(scene([film()], library.assets), library, 640, 360);
  const gone = await draw(scene([film({ effects: [spot({ width: 0 })] })], library.assets), library, 640, 360);
  near(gone.largest(plain), 0, 0, 'difference');
});

test('one place is corrected as a whole clip would be, and the rest stays as it was', async () => {
  const change = { exposure: 0.9, contrast: 0.2, highlights: -0.3, shadows: 0.4, temperature: 0.5, tint: -0.2, saturation: 0.3 };
  const place = { x: 0.4, y: 0.45, width: 0.2, height: 0.3, turn: 20 };
  const cells: { name: string; image: OffscreenCanvas }[] = [];
  for (const way of WAYS.slice(0, 5)) {
    const show = (more: Partial<Clip> = {}) => draw(scene([film({ assetId: 'photo', ...way, ...more })], library.assets), library, 960, 540);
    // A turned clip with an effect is sampled once more, so both are drawn with one: far beside the picture, and larger than it.
    const [plain, whole] = [await show({ effects: [corrected({ ...change, x: -0.5, width: 0.01, height: 0.01 })] }), await show({ effects: [corrected({ ...change, width: 2, height: 2, shape: 'box' })] })];
    if (!way.transform?.rotation) near((await show({ color: { ...neutralGrade(), ...change } })).largest(whole), 0, 2, 'the same as the settings of the clip');
    const s = scene([film({ assetId: 'photo', ...way })], library.assets);
    const map = pictureOnCanvas(makeLayer(s.seq.tracks[0]!.clips[0]!, s.seq.tracks[0]!, 0, 30), { width: 1280, height: 720 }, { width: 960, height: 540 });
    const box = spotOnCanvas(map, place);
    const angle = (box.rotation * Math.PI) / 180;
    for (const shape of ['oval', 'box']) {
      for (const outside of [false, true]) {
        const drawn = await show({ effects: [corrected({ ...place, ...change, shape, outside, softness: 0 })] });
        let [inside, beside] = [0, 0];
        for (let y = 0; y < 540; y++) {
          for (let x = 0; x < 960; x++) {
            const [dx, dy] = [x + 0.5 - box.cx, y + 0.5 - box.cy];
            const [u, v] = [(dx * Math.cos(angle) + dy * Math.sin(angle)) / (box.width / 2), (dy * Math.cos(angle) - dx * Math.sin(angle)) / (box.height / 2)];
            const far = shape === 'oval' ? Math.hypot(u, v) : Math.max(Math.abs(u), Math.abs(v));
            if (far > 0.96 && far < 1.06) continue;
            const like = (far < 1) === outside ? plain : whole;
            const off = Math.max(...drawn.at(x, y).map((c, i) => Math.abs(c - like.at(x, y)[i]!)));
            if (far < 1) inside = Math.max(inside, off);
            else beside = Math.max(beside, off);
          }
        }
        const name = `${shape}${outside ? ', all but it' : ''} of ${JSON.stringify(way)}`;
        assert(inside <= 2 && beside <= 2, `${name}: off by ${inside} inside and ${beside} beside it`);
        cells.push({ name, image: (await show({ effects: [corrected({ ...place, ...change, shape, outside })] })).canvas() });
      }
    }
  }
  await shot('f-places.png', contactSheet(cells, 4, 480));
});

test('a correction that has lost its place leaves nothing out, and one without a change is not drawn', async () => {
  const show = (more: Partial<Clip> = {}) => draw(scene([film({ assetId: 'photo', ...more })], library.assets), library, 640, 360);
  const [plain, whole] = [await show(), await show({ color: { ...neutralGrade(), exposure: -1 } })];
  near((await show({ effects: [corrected({})] })).largest(plain), 0, 0, 'without a change');
  near((await show({ effects: [corrected({ exposure: -1, width: 0 })] })).largest(plain), 0, 0, 'nowhere');
  near((await show({ effects: [corrected({ exposure: -1, width: 0, height: 0, outside: true })] })).largest(whole), 0, 2, 'everywhere but nowhere');
});

// Every colour there is, coarsely: 16 shades of red across, 16 of green down, 16 of blue in squares.
library.add('colors', drawing(64, 64, (ctx) => {
  const image = ctx.createImageData(64, 64);
  for (let i = 0; i < 4096; i++) image.data.set([(i % 16) * 17, (Math.floor(i / 64) % 16) * 17, (Math.floor((i % 64) / 16) + Math.floor(i / 1024) * 4) * 17, 255], i * 4);
  ctx.putImageData(image, 0, 0);
}));
library.addLut('table', { size: 5, data: Float32Array.from({ length: 375 }, (_, i) => {
  const [n, c] = [Math.floor(i / 3), i % 3];
  const rgb = [n % 5, Math.floor(n / 5) % 5, Math.floor(n / 25)].map((v) => v / 4);
  return [rgb[1]! ** 1.4, 0.1 + 0.8 * rgb[2]!, rgb[0]! ** 0.7 * 0.9][c]!;
}) });
library.add('dusk', photo(1280, 720, 1), { kind: 'video', duration: 10, fps: 30 });

const colorsOf = (p: Pixels): Colors => Float32Array.from({ length: p.width * p.height * 3 }, (_, i) => p.data[Math.floor(i / 3) * 4 + (i % 3)]! / 255);
const square = { width: 64, height: 64 };

test('the sums give the colours that are drawn', async () => {
  const plain = neutralGrade();
  const wheel = { r: 0.1, g: -0.06, b: 0.04, y: 0.05 };
  const grades: Record<string, Partial<ColorGrade>> = {
    tones: { exposure: 0.8, contrast: 0.4, highlights: -0.5, shadows: 0.6, whites: 0.3, blacks: -0.4 },
    darker: { exposure: -1.2, contrast: -0.5, whites: -0.4, blacks: 0.5 },
    light: { temperature: 0.7, tint: -0.5, saturation: 0.4 },
    dull: { temperature: -0.6, tint: 0.6, saturation: -0.5, vibrance: 0.8 },
    hue: { hue: 70, vibrance: -0.6 },
    wheels: { lift: wheel, gamma: { ...wheel, r: -0.1 }, gain: { ...wheel, b: -0.2 } },
    curves: { curves: { ...plain.curves, master: [[0, 0.05], [0.4, 0.3], [1, 0.95]], b: [[0, 0], [0.5, 0.65], [1, 1]] } },
    bands: { bands: [{ id: 'red', hue: 10, range: 40, hueShift: 30, saturation: -0.5, luminance: 0.3 }, { id: 'blue', hue: 220, range: 60, hueShift: -20, saturation: 0.6, luminance: -0.4 }] },
    look: { lut: 'noir', lutMix: 0.7, exposure: 0.2 },
    table: { lut: 'table', lutMix: 0.8, contrast: 0.2 },
  };
  const before = colorsOf(await draw(scene([clip('image', { assetId: 'colors', fit: 'cover' })], library.assets, square), library, 64, 64));
  for (const [name, fields] of Object.entries(grades)) {
    const color = { ...plain, ...fields };
    const drawn = colorsOf(await draw(scene([clip('image', { assetId: 'colors', fit: 'cover', color })], library.assets, square), library, 64, 64));
    const sums = gradeColors(resolveGrade(color), before, color.lut === 'table' ? library.lut(library.assets.table!) : null);
    const worst = sums.reduce((most, v, i) => Math.max(most, Math.abs(v - drawn[i]!)), 0) * 255;
    assert(worst < 2.1, `${name}: off by ${worst.toFixed(1)} of 255`);
  }
});

test('single pixels of what is on screen, the right way up', async () => {
  const s = scene([film({ assetId: 'photo' })], library.assets);
  const whole = await draw(s, library, 640, 360);
  const c = compositor(640, 360);
  c.render(s.project, s.seq.id, 0, library);
  const few = new Pixels(await c.sample(64, 36), 64, 36);
  for (const [x, y] of [[3, 2], [50, 5], [20, 30], [60, 33]] as const) {
    const [is, around] = [few.at(x, y), [whole.at(x * 10 + 4, y * 10 + 4), whole.at(x * 10 + 5, y * 10 + 5)]];
    assert(around.some((p) => p.every((v, i) => Math.abs(v - is[i]!) <= 2)), `${x}, ${y} is ${is}, not ${around.join(' or ')}`);
  }
});

test('a shot takes on the colours of another, and a cast goes', async () => {
  const small = async (assetId: string, color: ColorGrade = neutralGrade()): Promise<Pixels> => draw(scene([film({ assetId, color })], library.assets), library, 320, 180);
  const day = await small('photo');
  const wanted = measureColors(colorsOf(day));
  // The same shot as another camera would have taken it.
  const spoilt = { ...neutralGrade(), exposure: -0.9, temperature: -0.5, tint: 0.3, contrast: -0.3 };
  library.add('cold', (await draw(scene([film({ assetId: 'photo', color: spoilt })], library.assets), library, 1280, 720)).canvas(), { kind: 'video', duration: 10, fps: 30 });
  const cells = [{ name: 'this shot', image: day.canvas() }];
  for (const assetId of ['cold', 'dusk']) {
    const before = await small(assetId);
    const like = await small(assetId, matched(colorsOf(before), wanted, neutralGrade(), resolveGrade));
    const alone = await small(assetId, { ...neutralGrade(), ...balanced(colorsOf(before)) });
    cells.push({ name: assetId, image: before.canvas() }, { name: `${assetId}, matched`, image: like.canvas() }, { name: `${assetId}, balanced`, image: alone.canvas() });
    if (assetId === 'cold') assert(like.difference(day) < Math.min(3, before.difference(day) / 5), `off by ${before.difference(day).toFixed(1)} before and ${like.difference(day).toFixed(1)} after`);
  }
  await shot('f-matching.png', contactSheet(cells, 4, 320));
});

/** Whether the compositor is right: geometry, colour, reading back, repeatability, and surviving a lost graphics card. */
import {
  AIRY, CAPTION_ANIMATIONS, EFFECTS, LOOKS, TRANSITIONS, STILL, captionPreset, croppedBox, defaultParams, defaultTransform, layerBox, makeTrack, makeTransition, neutralGrade,
  type BlendMode, type Box, type Clip, type ColorGrade, type Effect, type Mask,
} from '@cutroom/core';
import { createCompositor, cubeLut, loadFonts } from '../src/gl';
import type { Compositor, Picture } from '../src/contract';
import { clip, compositor, draw, drawing, Library, photo, Pixels, scene, title, type Scene } from './compositor-kit';
import { assert, near, test } from './harness';

const library = new Library();
await document.fonts.load('700 20px "Inter Variable"');
library.add('photo', photo(270, 480));
library.add('other', photo(270, 480, 1));
library.add('white', drawing(100, 60, (ctx) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 100, 60); }));
library.add('noise', drawing(270, 480, (ctx) => {
  const image = ctx.createImageData(270, 480);
  for (let i = 0; i < image.data.length; i++) image.data[i] = i % 4 === 3 ? 255 : Math.imul(i + 7, 2654435761) >>> 24;
  ctx.putImageData(image, 0, 0);
}));
/** A white disc with soft edges on nothing. */
library.add('disc', drawing(200, 200, (ctx) => { ctx.fillStyle = '#ffffff'; ctx.arc(100, 100, 80, 0, Math.PI * 2); ctx.fill(); }), { hasAlpha: true });

const small = { width: 270, height: 480 };
const shown = (id: string, fields: Partial<Clip> = {}): Clip => clip('image', { assetId: id, fit: 'cover', ...fields });
const only = (...clips: Clip[]): Scene => scene(clips, library.assets, small);
const pixelsOf = (id: string): Pixels => {
  const source = library.picture(library.assets[id]!)!.source as OffscreenCanvas;
  return new Pixels(source.getContext('2d')!.getImageData(0, 0, source.width, source.height).data, source.width, source.height);
};

// ---------------------------------------------------------------------------------------------------------------------
// Colour

test('an untouched full-frame picture comes out exactly as it went in, in one draw', async () => {
  const proto = WebGL2RenderingContext.prototype;
  const original = proto.drawArrays;
  let draws = 0;
  proto.drawArrays = function (...args) { draws++; original.apply(this, args); };
  const out = await draw(only(shown('noise')), library, 270, 480).finally(() => (proto.drawArrays = original));
  assert(out.largest(pixelsOf('noise')) <= 1, `off by ${out.largest(pixelsOf('noise'))}`);
  near(draws, 1, 0, 'draw calls');
});

test('putting a frame together off screen changes no colour either', async () => {
  const out = await draw(only(shown('noise'), clip('solid', { fill: '#000000', blend: 'screen' })), library, 270, 480);
  assert(out.largest(pixelsOf('noise')) <= 1, `off by ${out.largest(pixelsOf('noise'))}`);
});

test('every kind of source arrives the same way up and in the same colours', async () => {
  const source = pixelsOf('photo').canvas();
  const expected = pixelsOf('photo');
  const bitmap = await createImageBitmap(source);
  const frame = new VideoFrame(source, { timestamp: 0 });
  for (const [name, picture] of Object.entries({ bitmap, frame })) {
    library.add(name, picture, {}, { premultiplied: false });
    const out = await draw(only(shown(name)), library, 270, 480);
    assert(out.largest(expected) <= 1, `${name} is off by ${out.largest(expected)}`);
  }
  assert(frame.format !== null && bitmap.width > 0, 'pictures must not be closed by the compositor');
  frame.close();
  library.replace('frame', frame, 'the same, closed');
  const s = only(shown('frame'));
  near(compositor(270, 480).render(s.project, s.seq.id, 0, library).missing.length, 1, 0, 'a picture that was closed too early is reported');
});

test('rotation from the file is applied clockwise', async () => {
  const upright = pixelsOf('photo').canvas();
  for (const rotation of [90, 180, 270] as const) {
    const sideways = rotation !== 180;
    // What the camera stored: the upright picture turned back.
    const stored = drawing(sideways ? 480 : 270, sideways ? 270 : 480, (ctx) => {
      ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2);
      ctx.rotate((-rotation * Math.PI) / 180);
      ctx.drawImage(upright, -135, -240);
    });
    library.add(`turned${rotation}`, stored, { width: 270, height: 480 }, { rotation, width: 270, height: 480 });
    const out = await draw(only(shown(`turned${rotation}`)), library, 270, 480);
    assert(out.difference(pixelsOf('photo')) < 1, `${rotation}: mean difference ${out.difference(pixelsOf('photo'))}`);
  }
});

test('NV12 matches the BT.709 formulas', async () => {
  for (const [width, height] of [[270, 480], [256, 144]] as const) {
    const s = scene([shown('photo')], library.assets, { width, height });
    const rgba = await draw(s, library, width, height);
    const nv12 = await compositor(width, height).readNv12();
    near(nv12.length, width * height * 1.5, 0, 'bytes');
    const rgb = (x: number, y: number) => rgba.at(Math.min(width - 1, Math.max(0, x)), y).map((v) => v / 255) as [number, number, number, number];
    const luma = ([r, g, b]: number[]) => 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    let worst = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) worst = Math.max(worst, Math.abs(nv12[y * width + x]! - (16 + 219 * luma(rgb(x, y)))));
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const mean = [0, 1, 2].map((c) => [[x - 1, 1], [x, 2], [x + 1, 1]].reduce((sum, [at, w]) => sum + (rgb(at!, y)[c]! + rgb(at!, y + 1)[c]!) * w!, 0) / 8);
        const i = width * height + (y / 2) * width + x;
        worst = Math.max(worst, Math.abs(nv12[i]! - (128 + (224 * (mean[2]! - luma(mean))) / 1.8556)), Math.abs(nv12[i + 1]! - (128 + (224 * (mean[0]! - luma(mean))) / 1.5748)));
      }
    }
    assert(worst <= 1, `${width}x${height}: off by ${worst}`);
  }
});

test('a .cube look gives the colours the table says', async () => {
  // A strong, uneven look, so that a mix-up of axes or a coarse lookup cannot hide.
  const look = ([r, g, b]: number[]) => [r! ** 1.6 * 0.9 + 0.1 * g!, 0.05 + 0.9 * g! ** 0.7, Math.min(1, b! * 0.5 + 0.5 * r! * g!)];
  const size = 17;
  const rows = Array.from({ length: size ** 3 }, (_, i) => look([(i % size) / 16, (Math.floor(i / size) % size) / 16, Math.floor(i / size / size) / 16]));
  library.addLut('look', cubeLut(`LUT_3D_SIZE ${size}\n${rows.map((row) => row.join(' ')).join('\n')}`));
  // From the corner below a colour to the one above it, along the axes in order of how far the colour lies on them.
  const lookup = (c: number[]): number[] => {
    const base = c.map((v) => Math.min(size - 2, Math.floor(v * 16)));
    const part = c.map((v, k) => v * 16 - base[k]!);
    const order = [0, 1, 2].sort((a, b) => part[b]! - part[a]!);
    const row = () => rows[(base[2]! * size + base[1]!) * size + base[0]!]!;
    let out = row();
    for (const axis of order) {
      const from = row();
      base[axis]!++;
      const to = row();
      out = out.map((v, k) => v + part[axis]! * (to[k]! - from[k]!));
    }
    return out;
  };
  const source = pixelsOf('noise');
  for (const lutMix of [1, 0.5]) {
    const out = await draw(only(shown('noise', { color: { ...neutralGrade(), lut: 'look', lutMix } })), library, 270, 480);
    let worst = 0;
    for (let i = 0; i < out.data.length; i += 4) {
      const c = [source.data[i]!, source.data[i + 1]!, source.data[i + 2]!];
      lookup(c.map((v) => v / 255)).forEach((v, k) => (worst = Math.max(worst, Math.abs(out.data[i + k]! - (255 * v * lutMix + c[k]! * (1 - lutMix))))));
    }
    assert(worst < 1.3, `off by ${worst.toFixed(1)} at a mix of ${lutMix}`);
  }
  assert(compositor(270, 480).render(only(shown('noise', { color: { ...neutralGrade(), lut: 'gone' } })).project, 'seq', 0, library).missing.length === 0, 'a look that was deleted is simply left out');
});

test('grading keeps greys grey and black and white in place', async () => {
  library.add('ramp', drawing(270, 480, (ctx) => { for (let x = 0; x < 256; x++) { ctx.fillStyle = `rgb(${x},${x},${x})`; ctx.fillRect(x, 0, x === 255 ? 20 : 1, 480); } }));
  const grades: Partial<ColorGrade>[] = [{ contrast: 0.7 }, { exposure: 1 }, { saturation: 1 }, { vibrance: 1 }, { hue: 90 }, { shadows: 1, highlights: -1 }, { bands: [{ id: 'red', hue: 0, range: 60, hueShift: 40, saturation: 1, luminance: 1 }] }];
  for (const grade of grades) {
    const out = await draw(only(shown('ramp', { color: { ...neutralGrade(), ...grade } })), library, 270, 480);
    for (let x = 0; x < 256; x++) {
      const [r, g, b] = out.at(x, 100);
      assert(Math.max(r, g, b) - Math.min(r, g, b) <= 1, `${JSON.stringify(grade)} colours grey ${x}: ${[r, g, b]}`);
      if (x) assert(r >= out.at(x - 1, 100)[0] - 1, `${JSON.stringify(grade)} folds back at ${x}`);
    }
    near(out.at(0, 100)[0], 0, 1, `${JSON.stringify(grade)} black`);
    near(out.at(260, 100)[0], 255, 1, `${JSON.stringify(grade)} white`);
  }
});

/** The W3C formulas, written out once more so a slip in the shader shows. Backdrop first, then the layer. */
const lum = (c: number[]) => 0.3 * c[0]! + 0.59 * c[1]! + 0.11 * c[2]!;
const withLum = (c: number[], l: number): number[] => {
  const moved = c.map((v) => v + l - lum(c));
  const [n, x] = [Math.min(...moved), Math.max(...moved)];
  return moved.map((v) => (n < 0 ? l + ((v - l) * l) / (l - n) : v)).map((v) => (x > 1 ? l + ((v - l) * (1 - l)) / (x - l) : v));
};
const sat = (c: number[]) => Math.max(...c) - Math.min(...c);
const withSat = (c: number[], s: number) => (sat(c) ? c.map((v) => ((v - Math.min(...c)) * s) / sat(c)) : [0, 0, 0]);
const each = (f: (b: number, s: number) => number) => (b: number[], s: number[]) => b.map((v, i) => f(v, s[i]!));
const hard = (b: number, s: number) => (s <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s));
const soft = (b: number, s: number) => (s <= 0.5 ? b - (1 - 2 * s) * b * (1 - b) : b + (2 * s - 1) * ((b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b)) - b));
const BLENDS: Record<BlendMode, (b: number[], s: number[]) => number[]> = {
  normal: (_b, s) => s,
  multiply: each((b, s) => b * s),
  screen: each((b, s) => b + s - b * s),
  overlay: each((b, s) => hard(s, b)),
  darken: each(Math.min),
  lighten: each(Math.max),
  'color-dodge': each((b, s) => (b === 0 ? 0 : s >= 1 ? 1 : Math.min(1, b / (1 - s)))),
  'color-burn': each((b, s) => (b >= 1 ? 1 : s <= 0 ? 0 : 1 - Math.min(1, (1 - b) / s))),
  'hard-light': each(hard),
  'soft-light': each(soft),
  difference: each((b, s) => Math.abs(b - s)),
  exclusion: each((b, s) => b + s - 2 * b * s),
  add: each((b, s) => Math.min(1, b + s)),
  subtract: each((b, s) => Math.max(0, b - s)),
  hue: (b, s) => withLum(withSat(s, sat(b)), lum(b)),
  saturation: (b, s) => withLum(withSat(b, sat(s)), lum(b)),
  color: (b, s) => withLum(s, lum(b)),
  luminosity: (b, s) => withLum(b, lum(s)),
};

test('every blend mode follows the W3C formula, at full and at partial opacity', async () => {
  const hex = (c: number[]) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  const pairs = [[[200, 90, 40], [60, 150, 220]], [[30, 60, 200], [240, 200, 20]], [[128, 128, 128], [10, 250, 90]], [[250, 240, 10], [140, 20, 160]]];
  for (const [mode, formula] of Object.entries(BLENDS) as [BlendMode, (typeof BLENDS)[BlendMode]][]) {
    for (const [below, above] of pairs) {
      for (const opacity of [1, 0.4]) {
        const out = await draw(scene([clip('solid', { fill: hex(below!) }), clip('solid', { fill: hex(above!), blend: mode, opacity })], {}, { width: 8, height: 8 }), library, 8, 8);
        const [b, s] = [below!.map((v) => v / 255), above!.map((v) => v / 255)];
        const expected = formula(b, s).map((v, i) => 255 * (v * opacity + b[i]! * (1 - opacity)));
        expected.forEach((v, i) => near(out.at(4, 4)[i]!, v, 1.01, `${mode} at ${opacity}, channel ${i}`));
      }
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// Geometry

/** Distance from a pixel's middle to the edge of a turned box, negative inside. */
function outsideBy(box: Box, x: number, y: number): number {
  const a = (-box.rotation * Math.PI) / 180;
  const [dx, dy] = [x + 0.5 - box.cx, y + 0.5 - box.cy];
  return Math.max(Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) - box.width / 2, Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) - box.height / 2);
}

function checkBox(out: Pixels, box: Box, what: string, tolerance = 0.75): void {
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const d = outsideBy(box, x, y);
      const value = out.at(x, y)[0];
      if ((d < -tolerance && value < 253) || (d > tolerance && value > 2)) throw new Error(`${what}: pixel ${x},${y} is ${value} but lies ${d.toFixed(2)} px ${d < 0 ? 'inside' : 'outside'} the box`);
    }
  }
}

test('clips land where core says, to the pixel', async () => {
  const canvas = small;
  const cases: Partial<Clip>[] = [
    { fit: 'contain' },
    { fit: 'none', transform: { ...defaultTransform(), x: 0.13, y: -0.21 } },
    { fit: 'contain', transform: { ...defaultTransform(), scale: 0.5, x: -0.2, y: 0.3, rotation: 33 } },
    { fit: 'cover', transform: { ...defaultTransform(), scale: 0.4, scaleX: 0.6, anchorX: 0, anchorY: 1, rotation: -70 } },
    { fit: 'contain', crop: { left: 0.2, top: 0.1, right: 0.05, bottom: 0.3 } },
    { fit: 'contain', crop: { left: 0.4, top: 0, right: 0, bottom: 0.2 }, transform: { ...defaultTransform(), scale: 0.8, rotation: 120, flipX: true } },
    { fit: 'stretch', transform: { ...defaultTransform(), scale: 0.31 } },
  ];
  for (const [i, fields] of cases.entries()) {
    const c = shown('white', fields);
    const s = only(c);
    const out = await draw(s, library, canvas.width, canvas.height);
    const natural = fields.fit === 'none' ? { width: 100, height: 60 } : fields.fit === 'stretch' ? canvas : (() => {
      const k = (fields.fit === 'cover' ? Math.max : Math.min)(canvas.width / 100, canvas.height / 60);
      return { width: 100 * k, height: 60 * k };
    })();
    const box = croppedBox(layerBox({ clip: c, motion: STILL }, natural, canvas), c.crop);
    checkBox(out, box, `case ${i}`);
    const reported = compositor(canvas.width, canvas.height).render(s.project, s.seq.id, 0, library).layers;
    near(reported.length, 1, 0, 'layers');
    for (const key of ['cx', 'cy', 'width', 'height', 'rotation'] as const) near(reported[0]!.box[key], box[key], 1e-6, `case ${i} ${key}`);
  }
});

test('effects, corners and strokes stay on the box too', async () => {
  const place = { ...defaultTransform(), scale: 0.6, x: 0.1, y: -0.1, rotation: 20 };
  for (const fields of [{ radius: 0.01 }, { stroke: { color: '#ffffff', width: 12 } }, { effects: [{ id: 'e', type: 'mirror', enabled: true, params: {} }] }] satisfies Partial<Clip>[]) {
    const c = shown('white', { fit: 'contain', transform: place, ...fields });
    // With an effect the edge is drawn upright first and turned afterwards, which softens it by another half pixel.
    checkBox(await draw(only(c), library, 270, 480), layerBox({ clip: c, motion: STILL }, { width: 270, height: 162 }, small), Object.keys(fields)[0]!, 'effects' in fields ? 1.3 : 0.75);
  }
});

test('a full-frame picture keeps its edges under blur, shake and shadow: nothing dark or see-through creeps in', async () => {
  library.add('grey', drawing(270, 480, (ctx) => { ctx.fillStyle = '#c0c0c0'; ctx.fillRect(0, 0, 270, 480); }));
  const strengths = { blur: 80, 'motion-blur': 80, 'zoom-blur': 0.8, 'tilt-shift': 80, shake: 100, handheld: 60, wave: 80, 'rgb-split': 80, bulge: 0.8, mirror: 1, kaleidoscope: 1, glitch: 1 };
  for (const [type, amount] of Object.entries(strengths)) {
    const c = shown('grey', { effects: [{ id: 'e', type, enabled: true, params: { ...defaultParams(type), amount } }] });
    const out = await draw(only(c), library, 270, 480, 9, { transparent: true });
    for (let i = 0; i < out.data.length; i++) {
      // Glitches recolour blocks on purpose, but must not tear holes.
      const expected = i % 4 === 3 ? 255 : type === 'glitch' ? out.data[i]! : 192;
      if (Math.abs(out.data[i]! - expected) > 1) throw new Error(`${type}: ${out.data[i]} at ${(i >> 2) % 270},${Math.floor((i >> 2) / 270)}`);
    }
  }
});

test('the ground of a photo goes on to the border of the frame, and nobody sees where the photo ends', async () => {
  // Darker towards the bottom right, as light from a window is.
  library.add('packshot', drawing(400, 500, (ctx) => {
    const light = ctx.createLinearGradient(0, 0, 400, 500);
    light.addColorStop(0, '#efece6');
    light.addColorStop(1, '#d0c8ba');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 400, 500);
    ctx.fillStyle = '#8a4a1c';
    ctx.fillRect(140, 160, 120, 200);
  }));
  for (const rotation of [0, 20]) {
    const photo = shown('packshot', { fit: 'contain', transform: { ...defaultTransform(), scale: 0.5, y: 0.1, rotation }, backdrop: { type: 'edges', color: '#ff0000', blur: 24, dim: 0 } });
    const out = await draw(scene([photo], library.assets), library, 270, 480, 0, { transparent: true });
    [[2, 2, [239, 236, 230]], [267, 477, [208, 200, 186]]].forEach(([x, y, color]) => (color as number[]).forEach((v, c) => near(out.at(x as number, y as number)[c]!, v, 4, `corner ${x},${y} at ${rotation} degrees`)));
    // All around the photo, from pixel to pixel, there is no step.
    for (let y = 4; y < 476; y++) {
      for (const x of [20, 40, 60, 80, 200, 220, 240]) {
        const [here, below] = [out.at(x, y), out.at(x, y + 1)];
        for (let c = 0; c < 4; c++) if (Math.abs(here[c]! - below[c]!) > 2) throw new Error(`a step from ${here} to ${below} at ${x},${y}, turned by ${rotation} degrees`);
      }
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// See-through pictures

test('cut-outs have no dark fringe and come back with straight colour', async () => {
  const cases: Partial<Clip>[] = [
    {},
    { transform: { ...defaultTransform(), scale: 0.43, rotation: 14 } },
    { effects: [{ id: 'e', type: 'blur', enabled: true, params: { amount: 30 } }] },
    { effects: [{ id: 'e', type: 'motion-blur', enabled: true, params: { amount: 60, angle: 30 } }] },
  ];
  for (const fields of cases) {
    const c = shown('disc', { fit: 'contain', ...fields });
    const onWhite = await draw(only(clip('solid', { fill: '#ffffff' }), c), library, 270, 480);
    for (let i = 0; i < onWhite.data.length; i++) if (onWhite.data[i]! < 253) throw new Error(`white on white shows ${onWhite.data[i]}`);
    const alone = await draw(only(c), library, 270, 480, 0, { transparent: true });
    let edge = 0;
    for (let i = 0; i < alone.data.length; i += 4) {
      const a = alone.data[i + 3]!;
      if (a > 3 && a < 252) edge++;
      if (a > 3 && alone.data[i]! < 250) throw new Error(`colour ${alone.data[i]} at alpha ${a}`);
    }
    assert(edge > 50, 'the disc should have soft edges');
    near(alone.at(2, 2)[3], 0, 0, 'corner alpha');
  }
});

test('a line around a cut-out leaves out the specks beside it', async () => {
  library.add('specks', drawing(200, 200, (ctx) => {
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(60, 60, 80, 80);
    ctx.globalAlpha = 0.25;
    for (const at of [10, 30, 170, 188]) ctx.fillRect(at, at, 3, 3);
    ctx.fillRect(100, 20, 60, 2);
  }), { hasAlpha: true });
  const lined = await draw(only(clip('image', { assetId: 'specks', fit: 'contain', stroke: { color: '#ff0000', width: 80 } })), library, 270, 480, 0, { transparent: true });
  // The picture fills the width, so one of its pixels is 1.35 of the canvas, and the line is 20 wide.
  const [x, y] = [(px: number) => Math.round(px * 1.35), (py: number) => Math.round(105 + py * 1.35)];
  const red = (px: number, py: number) => lined.at(x(px), y(py))[0] > 200 && lined.at(x(px), y(py))[3] > 200;
  assert(red(52, 100) && red(100, 148), 'there is no line around it');
  for (const at of [11, 31, 171, 189]) assert(!red(at + 5, at), `a line goes around the speck at ${at}`);
  assert(!red(130, 26), 'a line goes around the haze');
});

test('a matte in its own picture becomes the alpha channel', async () => {
  const matte = await createImageBitmap(drawing(270, 480, (ctx) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 135, 480); }));
  library.add('matted', await createImageBitmap(pixelsOf('photo').canvas()), { hasAlpha: true }, { matte, premultiplied: false });
  const out = await draw(only(shown('matted')), library, 270, 480, 0, { transparent: true });
  near(out.at(60, 200)[3], 255, 0, 'kept side');
  near(out.at(200, 200)[3], 0, 0, 'cut side');
  out.at(60, 200).slice(0, 3).forEach((v, i) => near(v, pixelsOf('photo').at(60, 200)[i]!, 1, 'colour'));
});

test('a green screen goes and the person in front of it stays, without a green rim', async () => {
  library.add('screen', drawing(270, 480, (ctx) => {
    ctx.fillStyle = '#1fbf3a';
    ctx.fillRect(0, 0, 270, 480);
    ctx.fillStyle = '#128026';
    ctx.fillRect(0, 380, 270, 100);
    ctx.fillStyle = '#d9a07c';
    ctx.fillRect(80, 100, 110, 200);
    ctx.strokeStyle = '#4a2c1c';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) { ctx.beginPath(); ctx.moveTo(135, 150); ctx.lineTo(135 + Math.cos(i / 3.8) * 90, 150 + Math.sin(i / 3.8) * 110); ctx.stroke(); }
  }));
  const c = shown('screen', { key: { enabled: true, color: '#1fbf3a', similarity: 0.35, smoothness: 0.1, spill: 0.5 } });
  const out = await draw(only(c), library, 270, 480, 0, { transparent: true });
  near(out.at(20, 50)[3], 0, 2, 'lit backdrop');
  near(out.at(20, 430)[3], 0, 2, 'shaded backdrop');
  near(out.at(100, 280)[3], 255, 2, 'skin');
  [0xd9, 0xa0, 0x7c].forEach((v, i) => near(out.at(100, 280)[i]!, v, 2, 'skin colour'));
  near(out.at(135 + 80, 150)[3], 255, 60, 'a hair two pixels wide');
  for (let i = 0; i < out.data.length; i += 4) {
    const [r, g, b, a] = [out.data[i]!, out.data[i + 1]!, out.data[i + 2]!, out.data[i + 3]! / 255];
    if ((g - Math.max(r, b)) * a > 8) throw new Error(`green left at ${(i >> 2) % 270},${Math.floor((i >> 2) / 270)}: ${[r, g, b, a]}`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The same at every size, every time

test('a blur follows its radius without jumps, however it is worked out inside', async () => {
  library.add('edge', drawing(540, 960, (ctx) => { ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, 540, 960); ctx.fillStyle = '#ffffff'; ctx.fillRect(270, 0, 270, 960); }));
  let before = 0;
  for (let amount = 6; amount <= 200; amount *= 1.18) {
    const out = await draw(scene([shown('edge', { effects: [{ id: 'e', type: 'blur', enabled: true, params: { amount: Math.round(amount) } }] })], library.assets), library, 540, 960);
    const row = Array.from({ length: 540 }, (_, x) => Array.from({ length: 64 }, (__, y) => out.at(x, 400 + y)[0]).reduce((a, b) => a + b) / 64 / 255);
    const crosses = (level: number) => {
      const x = row.findIndex((v) => v >= level);
      return x - (row[x]! - level) / (row[x]! - row[x - 1]!);
    };
    // Between a tenth and nine tenths of the way up, a Gaussian edge takes 2.563 times its spread. Half the radius is the spread, and this canvas is half size.
    const spread = (crosses(0.9) - crosses(0.1)) / 2.563;
    const wanted = Math.round(amount) / 4;
    assert(Math.abs(spread / wanted - 1) < 0.06, `radius ${Math.round(amount)} spreads ${spread.toFixed(2)} px instead of ${wanted}`);
    assert(spread > before, `radius ${Math.round(amount)} is softer than the next smaller one`);
    before = spread;
  }
});

/** A bit of everything that has a size of its own. */
async function busy(): Promise<Scene> {
  const caption = clip('caption', { caption: { words: ['made', 'for', 'you'].map((text, i) => ({ text, start: i * 0.2, end: i * 0.2 + 0.2 })), style: {} } });
  const s = scene(
    [
      shown('photo', {
        fit: 'contain', transform: { ...defaultTransform(), scale: 0.8 }, radius: 60, stroke: { color: '#ffd23f', width: 14 },
        shadow: { enabled: true, color: '#000000cc', blur: 60, x: 10, y: 30 }, backdrop: { type: 'blur', color: '#000000', blur: 60, dim: 0.35 },
      }),
      title('Any size *looks* the same', { transform: { ...defaultTransform(), y: -0.3 } }),
      clip('shape', { shape: { shape: 'star', width: 0.2, height: 0.12, fill: '#ff5fa2', fillTo: '#ffd23f', stroke: { color: '#ffffff', width: 8 }, radius: 10 }, transform: { ...defaultTransform(), x: 0.3, y: 0.05, rotation: 12 } }),
      makeTrack('video', { role: 'captions', captionStyle: captionPreset('punch'), clips: [caption] }),
    ],
    library.assets,
  );
  await loadFonts(s.project, s.seq.id);
  return s;
}

test('a small preview and a full-size export look the same', async () => {
  const s = await busy();
  const [preview, full] = [await draw(s, library, 360, 640, 9), await draw(s, library, 1080, 1920, 9)];
  const difference = preview.difference(full.shrink(3));
  assert(difference < 1.2, `mean difference ${difference.toFixed(2)} of 255`);
});

test('every effect looks the same at every size', async () => {
  // Noise is made per pixel, so only its overall strength can match.
  const rough = new Set(['grain', 'vhs', 'old-film', 'halftone']);
  const plain = scene([shown('photo')], library.assets);
  const base = (await draw(plain, library, 270, 480, 5)).difference((await draw(plain, library, 540, 960, 5)).shrink(2));
  for (const { id } of EFFECTS) {
    const s = scene([shown('photo', { effects: [{ id: 'e', type: id, enabled: true, params: defaultParams(id) }] })], library.assets);
    const difference = (await draw(s, library, 270, 480, 5)).difference((await draw(s, library, 540, 960, 5)).shrink(2));
    assert(difference < base + (rough.has(id) ? 9 : 1.6), `${id}: mean difference ${difference.toFixed(2)}, ${base.toFixed(2)} without it`);
  }
});

test('it goes on snowing across a cut, and a wide frame has as much snow as a tall one', async () => {
  const weather = [...AIRY].map((type) => ({ id: type, type, enabled: true, params: defaultParams(type) }));
  const snowed = (fields: Partial<Clip>) => shown('photo', { effects: weather, ...fields });
  const [whole, cut] = [[snowed({ duration: 60 })], [snowed({ duration: 30 }), snowed({ start: 30, duration: 30 })]].map((clips) => scene([clips], library.assets));
  near((await draw(cut!, library, 270, 480, 41)).largest(await draw(whole!, library, 270, 480, 41)), 0, 0, 'behind the cut');
  for (const type of ['snow', 'confetti', 'sparkle']) {
    const [tall, wide] = await Promise.all([[540, 960], [960, 540]].map(async ([width, height]) => {
      const night = (effects: Clip['effects']) => scene([clip('solid', { fill: '#101820', duration: 90, effects })], {}, { width: width! * 2, height: height! * 2 });
      return (await draw(night([{ id: type, type, enabled: true, params: defaultParams(type) }]), library, width!, height!, 60)).difference(await draw(night([]), library, width!, height!, 60));
    }));
    near(wide! / tall!, 1, 0.35, `${type}, wide against tall`);
  }
});

test('the same frame gives the same bytes, whatever was drawn before', async () => {
  const noisy = ['grain', 'glitch', 'old-film', 'shake', 'vhs'].map((type, i) => ({ id: `e${i}`, type, enabled: true, params: defaultParams(type) }));
  const a = shown('photo', { duration: 30, effects: noisy });
  const b = shown('other', { start: 30, duration: 30, transitionIn: makeTransition('glitch', 12) });
  const s = scene([[a, b]], library.assets, small);
  const first = await draw(s, library, 270, 480, 28);
  for (const other of [0, 31, 7]) await draw(s, library, 270, 480, other);
  near((await draw(s, library, 270, 480, 28)).largest(first), 0, 0, 'after other frames');
  const fresh = createCompositor(new OffscreenCanvas(270, 480));
  fresh.render(s.project, s.seq.id, 28, library);
  near(new Pixels(await fresh.readRgba(), 270, 480).largest(first), 0, 0, 'in a new compositor');
  fresh.dispose();
  assert((await draw(s, library, 270, 480, 10)).difference(await draw(s, library, 270, 480, 11)) > 1, 'noise has to change from frame to frame');
});

test('several frames can be read at once and arrive in order', async () => {
  const c = compositor(270, 480);
  const order: number[] = [];
  const reads = ['#ff0000', '#00ff00', '#0000ff', '#ffffff'].map((fill, i) => {
    const s = scene([clip('solid', { fill })], {}, small);
    c.render(s.project, s.seq.id, 0, library);
    return (i % 2 ? c.readNv12() : c.readRgba()).then((bytes) => { order.push(i); return bytes; });
  });
  const [red, , blue] = await Promise.all(reads);
  assert(order.join() === '0,1,2,3', `order ${order}`);
  assert(red![0] === 255 && red![2] === 0 && blue![0] === 0 && blue![2] === 255, 'each read has to hold its own frame');
  const into = new Uint8Array(270 * 480 * 4);
  assert((await c.readRgba(into)) === into, 'the given buffer is used');
  await c.readRgba(new Uint8Array(10)).then(() => assert(false, 'a buffer that is too small must be refused'), () => undefined);
});

// ---------------------------------------------------------------------------------------------------------------------
// Everything in the registries is really there

const changes = async (name: string, s: Scene, plain: Pixels, frame = 9, least = 0.4) => {
  const difference = (await draw(s, library, 270, 480, frame)).difference(plain);
  assert(difference > least, `${name} changes nothing (mean difference ${difference.toFixed(3)})`);
};

test('every effect, look, mask and transition does something', async () => {
  const plain = await draw(only(shown('photo')), library, 270, 480, 9);
  // A flash between two beats is meant to be nearly over, and a drift starts gently.
  // Correcting one place begins without a change, like every other slider for colour.
  const set: Record<string, Effect['params']> = { 'local-color': { exposure: 1 } };
  // Motes of dust are tiny. What takes faults out finds little to do in a drawing. How well it does that is measured in compositor-repairs.
  const subtle: Record<string, number> = { sharpen: 0.05, denoise: 0.05, skin: 0.005, dust: 0.1 };
  for (const { id } of EFFECTS) await changes(`effect ${id}`, only(shown('photo', { effects: [{ id: 'e', type: id, enabled: true, params: { ...defaultParams(id), ...set[id] } }] })), plain, 9, subtle[id] ?? 0.2);
  for (const { id } of LOOKS) await changes(`look ${id}`, only(shown('photo', { color: { ...neutralGrade(), lut: id } })), plain);
  const mask: Mask = { shape: 'rect', x: 0.5, y: 0.5, width: 0.5, height: 0.5, rotation: 10, feather: 0.1, radius: 0.2, invert: false };
  for (const shape of ['rect', 'ellipse', 'linear'] as const) {
    for (const invert of [false, true]) await changes(`mask ${shape}${invert ? ' inverted' : ''}`, only(shown('photo', { mask: { ...mask, shape, invert } })), plain);
  }
  const next = await draw(only(shown('other')), library, 270, 480, 9);
  for (const { id } of TRANSITIONS) {
    const s = scene([[shown('photo', { duration: 30 }), shown('other', { start: 30, duration: 30, transitionIn: makeTransition(id, 11) })]], library.assets, small);
    await changes(`transition ${id}, from`, s, plain, 29);
    await changes(`transition ${id}, to`, s, next, 29);
    // Eleven frames around frame 30 leave the two outside it untouched.
    near((await draw(s, library, 270, 480, 20)).largest(plain), 0, 1, `${id} before it starts`);
    near((await draw(s, library, 270, 480, 40)).largest(next), 0, 1, `${id} after it ends`);
  }
});

test('every transition also works with nothing on one side', async () => {
  const behind = clip('solid', { fill: '#204060' });
  const blank = await draw(only(behind), library, 270, 480);
  const full = await draw(only(behind, shown('photo')), library, 270, 480);
  for (const { id } of TRANSITIONS) {
    const enters = only(behind, shown('photo', { transitionIn: makeTransition(id, 20) }));
    const leaves = only(behind, shown('photo', { transitionOut: makeTransition(id, 20) }));
    // Some change sides all at once in the middle, so look at the half in which the clip shows.
    for (const [what, s, frame] of [['enters', enters, 11], ['leaves', leaves, 48]] as const) {
      const out = await draw(s, library, 270, 480, frame);
      assert(out.difference(blank) > 0.3 && out.difference(full) > 0.3, `${id} ${what}: ${out.difference(blank).toFixed(2)} from nothing, ${out.difference(full).toFixed(2)} from the clip`);
    }
    near((await draw(enters, library, 270, 480, 20)).largest(full), 0, 1, `${id} after entering`);
  }
});

test('every caption animation draws, and moves with the voice', async () => {
  const words = ['follow', 'every', 'word'].map((text, i) => ({ text, start: i * 0.3, end: i * 0.3 + 0.3 }));
  for (const { id } of CAPTION_ANIMATIONS) {
    const style = { ...captionPreset('clean'), animation: id, activeColor: '#ff3b30' };
    const s = scene([makeTrack('video', { role: 'captions', captionStyle: style, clips: [clip('caption', { caption: { words, style: {} } })] })], {}, small);
    await loadFonts(s.project, s.seq.id);
    const [first, last] = [await draw(s, library, 270, 480, 5), await draw(s, library, 270, 480, 24)];
    assert(first.data.some((v, i) => i % 4 === 0 && v > 200), `${id} draws nothing`);
    const moved = first.largest(last) > 60;
    assert(moved === (id !== 'none'), `${id} ${moved ? 'should stay still' : 'does not follow the voice'}`);
  }
});

test('what a newer version added, or a file that is gone, is skipped without an error', async () => {
  const plain = await draw(only(shown('photo')), library, 270, 480);
  const odd = shown('photo', { effects: [{ id: 'e', type: 'from-the-future', enabled: true, params: { amount: 9 } }] });
  near((await draw(only(odd), library, 270, 480)).largest(plain), 0, 0, 'unknown effect');
  const cut = scene([[shown('photo', { duration: 30 }), shown('other', { start: 30, duration: 30, transitionIn: makeTransition('from-the-future', 10) })]], library.assets, small);
  near((await draw(cut, library, 270, 480, 27)).largest(plain), 0, 0, 'unknown transition');
  library.add('late', null, { width: 270, height: 480 });
  const s = only(shown('photo'), shown('late'), shown('deleted'), clip('sequence', { sequenceId: 'gone' }), clip('text'), clip('caption'), clip('shape'));
  const report = compositor(270, 480).render(s.project, s.seq.id, 0, library);
  assert(report.missing.length === 1 && report.missing[0]!.assetId === 'late', `missing: ${JSON.stringify(report.missing)}`);
  assert(report.layers.length === 2, 'a picture that is still loading keeps its handles');
});

/** What went wrong on the graphics card since this was last asked, 0 for nothing. */
const errorOf = (c: Compositor): number => (c.canvas.getContext('webgl2') as WebGL2RenderingContext).getError();

test('a clip that has no size for a moment is not mistaken for a missing file', async () => {
  const blank = await draw(only(), library, 270, 480);
  const effects = [{ id: 'e', type: 'blur', enabled: true, params: { amount: 20 } }];
  const tiny = (scale: number, fields: Partial<Clip> = {}) => shown('photo', { effects, transform: { ...defaultTransform(), scale }, ...fields });
  const cases: Record<string, Clip> = {
    'scaled to nothing': tiny(0),
    'a thousandth of a pixel': tiny(1e-6),
    'thinner than a pixel': tiny(1, { transform: { ...defaultTransform(), scaleX: 1e-4 } }),
    'cropped away': tiny(1, { crop: { left: 0.6, right: 0.6, top: 0, bottom: 0 }, backdrop: { type: 'blur', color: '#ffffff', blur: 40, dim: 0 } }),
    'the first frame of a slow, strong pop': shown('photo', { motionIn: { id: 'pop', duration: 60, strength: 2 } }),
  };
  const c = compositor(270, 480);
  for (const [name, odd] of Object.entries(cases)) {
    const s = only(odd);
    near(c.render(s.project, s.seq.id, 0, library).missing.length, 0, 0, `${name}: files reported missing`);
    near(errorOf(c), 0, 0, `${name}: graphics error`);
    assert(new Pixels(await c.readRgba(), 270, 480).difference(blank) < 0.5, `${name} draws something`);
  }
});

test('a clip blown up as far as it goes asks for no texture the graphics card cannot hold', async () => {
  const s = scene([title('Big', { transform: { ...defaultTransform(), scale: 20 }, stroke: { color: '#ff0000', width: 80 }, shadow: { enabled: true, color: '#000000', blur: 200, x: 200, y: 200 } })], {}, small);
  await loadFonts(s.project, s.seq.id);
  const c = compositor(540, 960);
  c.render(s.project, s.seq.id, 0, library);
  near(errorOf(c), 0, 0, 'graphics error');
  near(new Pixels(await c.readRgba(), 540, 960).at(270, 480)[0], 255, 1, 'the middle of the canvas, inside the letter or its red outline');
});

test('a sequence inside a sequence draws, and one inside itself stops', async () => {
  const inner = scene([shown('photo')], library.assets, small).seq;
  const nested = clip('sequence', { sequenceId: 'inner' });
  const s = scene([nested], library.assets, small);
  s.project.sequences.inner = { ...inner, id: 'inner', tracks: [...inner.tracks, makeTrack('video', { clips: [clip('sequence', { sequenceId: 'seq', opacity: 0.5 })] })] };
  const out = await draw(s, library, 270, 480);
  near(out.largest(await draw(only(shown('photo')), library, 270, 480)), 0, 1, 'nested picture');
  const report = compositor(270, 480).render(s.project, s.seq.id, 0, library);
  assert(report.layers.length === 1 && report.layers[0]!.clipId === nested.id, 'a nested sequence is one layer');
});

test('an adjustment changes only what its mask covers, and "before / after" switches grading off', async () => {
  const plain = await draw(only(shown('photo')), library, 270, 480);
  const adjust = clip('adjustment', { effects: [{ id: 'e', type: 'invert', enabled: true, params: { amount: 1 } }], mask: { shape: 'rect', x: 0.25, y: 0.5, width: 0.5, height: 1, rotation: 0, feather: 0, radius: 0, invert: false } });
  const out = await draw(only(shown('photo'), adjust), library, 270, 480);
  plain.at(40, 200).slice(0, 3).forEach((v, i) => near(out.at(40, 200)[i]!, 255 - v, 1, 'covered'));
  plain.at(230, 200).forEach((v, i) => near(out.at(230, 200)[i]!, v, 1, 'not covered'));
  const graded = shown('photo', { color: { ...neutralGrade(), lut: 'noir' }, effects: [{ id: 'e', type: 'blur', enabled: true, params: { amount: 40 } }] });
  near((await draw(only(graded), library, 270, 480, 0, { bypass: new Set([graded.id]) })).largest(plain), 0, 1, 'bypassed');
});

// ---------------------------------------------------------------------------------------------------------------------
// Living with the graphics card

/** Counts the textures of every compositor made while `run` lasts. */
async function countingTextures(run: (alive: () => number) => Promise<void>): Promise<void> {
  const proto = WebGL2RenderingContext.prototype;
  const { createTexture, deleteTexture } = proto;
  const alive = new Set<WebGLTexture>();
  proto.createTexture = function () { const t = createTexture.call(this); alive.add(t); return t; };
  proto.deleteTexture = function (t) { if (t) alive.delete(t); deleteTexture.call(this, t); };
  await run(() => alive.size).finally(() => Object.assign(proto, { createTexture, deleteTexture }));
}

test('300 frames of a busy edit do not pile up textures', () =>
  countingTextures(async (alive) => {
    const own = new Library();
    own.add('film', photo(135, 240));
    const film = own.picture(own.assets.film!)!;
    const s = scene(
      [
        clip('video', { assetId: 'film', duration: 400, motionLoop: { id: 'push-in', duration: 30, strength: 1 }, effects: [{ id: 'e', type: 'glow', enabled: true, params: defaultParams('glow') }] }),
        title('Counting *up*', { duration: 400, motionLoop: { id: 'pulse', duration: 20, strength: 1 }, shadow: { enabled: true, color: '#000000', blur: 20, x: 0, y: 8 } }),
        clip('sequence', { sequenceId: 'inner', duration: 400, transform: { ...defaultTransform(), scale: 0.3, y: 0.3 } }),
      ],
      own.assets,
      { width: 135, height: 240 },
    );
    s.project.sequences.inner = { ...scene([clip('solid', { fill: '#336699', duration: 400 })], {}, { width: 135, height: 240 }).seq, id: 'inner' };
    const c = createCompositor(new OffscreenCanvas(135, 240));
    const counts: number[] = [];
    for (let frame = 0; frame < 300; frame++) {
      own.replace('film', film.source as Picture['source'], `film ${frame}`);
      c.render(s.project, s.seq.id, frame, own);
      if (frame % 50 === 49) {
        await c.readRgba();
        counts.push(alive());
      }
    }
    assert(Math.max(...counts.slice(2)) <= counts[1]! + 4, `textures alive every 50 frames: ${counts}`);
    c.dispose();
  }));

test('a canvas on the page can be handed to a second compositor, and the first leaves nothing behind', () =>
  countingTextures(async (alive) => {
    const canvas = document.createElement('canvas');
    const s = await busy();
    let first: Pixels | undefined;
    for (let round = 0; round < 3; round++) {
      const c = createCompositor(canvas);
      c.resize(270, 480);
      c.render(s.project, s.seq.id, 9, library);
      const abandoned = c.readNv12().then(() => 'read', () => 'given up');
      const pixels = new Pixels(await c.readRgba(), 270, 480);
      first ??= pixels;
      near(pixels.largest(first), 0, 0, `round ${round}`);
      c.resize(135, 240);
      c.render(s.project, s.seq.id, 9, library);
      c.dispose();
      await abandoned;
      near(alive(), 0, 0, 'textures left behind');
    }
  }));

test('a title is drawn in a stand-in font until its own has come by itself, and then painted again', async () => {
  const font = 'Caveat';
  const faces = [...document.fonts].filter((f) => f.family.includes(font));
  assert(faces.length > 0 && faces.every((f) => f.status === 'unloaded'), `${font} has to be new to this page`);
  const s = only(title('Handwritten', {}, { font, weight: 700 }));
  const arrived = new Promise<boolean>((done) => {
    document.fonts.addEventListener('loadingdone', () => done(true), { once: true });
    setTimeout(() => done(false), 4000);
  });
  const standIn = await draw(s, library, 270, 480);
  assert(await arrived, 'painting did not make the browser fetch the font');
  const real = await draw(s, library, 270, 480);
  assert(real.difference(standIn) > 0.5, 'still the stand-in');
  await loadFonts(s.project, s.seq.id);
  near((await draw(s, library, 270, 480)).largest(real), 0, 0, 'after loadFonts()');
});

test('text is painted once, not again on every frame', async () => {
  const words = ['quick', 'little', 'words'].map((text, i) => ({ text, start: i * 0.3, end: i * 0.3 + 0.3 }));
  const s = scene([
    title('Moves *all* the time', { motionIn: { id: 'pop', duration: 12, strength: 1 }, motionLoop: { id: 'pulse', duration: 20, strength: 1 } }),
    clip('shape', { motionLoop: { id: 'rotate', duration: 40, strength: 1 } }),
    makeTrack('video', { role: 'captions', captionStyle: captionPreset('slider'), clips: [clip('caption', { caption: { words, style: {} } })] }),
  ], {}, small);
  await loadFonts(s.project, s.seq.id);
  const c = compositor(270, 480);
  c.render(s.project, s.seq.id, 0, library);
  const Original = globalThis.OffscreenCanvas;
  let made = 0;
  globalThis.OffscreenCanvas = class extends Original { constructor(w: number, h: number) { super(w, h); made++; } };
  try {
    for (let frame = 1; frame < 60; frame++) c.render(s.project, s.seq.id, frame, library);
  } finally {
    globalThis.OffscreenCanvas = Original;
  }
  near(made, 0, 0, 'canvases painted after the first frame');
});

test('losing the graphics card is survived', async () => {
  const canvas = new OffscreenCanvas(270, 480);
  const c = createCompositor(canvas);
  const s = await busy();
  c.render(s.project, s.seq.id, 9, library);
  const before = new Pixels(await c.readRgba(), 270, 480);
  const lose = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
  c.render(s.project, s.seq.id, 9, library);
  const pending = c.readRgba().then(() => 'read', (e: Error) => e.message);
  // Restoring is only allowed once the event has been dealt with, so go on in a new task.
  const lost = new Promise((done) => canvas.addEventListener('webglcontextlost', () => setTimeout(done), { once: true }));
  lose.loseContext();
  await lost;
  assert((await pending) !== 'read', 'a frame that was lost must not come back as if it were fine');
  c.render(s.project, s.seq.id, 9, library);
  await c.readNv12().then(() => assert(false, 'reading while the card is away must fail'), (e: Error) => assert(/again/.test(e.message), e.message));
  const restored = new Promise<void>((done) => (c.onRestored = done));
  lose.restoreContext();
  await restored;
  c.render(s.project, s.seq.id, 9, library);
  near(new Pixels(await c.readRgba(), 270, 480).largest(before), 0, 0, 'after the card came back');
  c.dispose();
});

test('it runs in a worker, where there is no page', async () => {
  const worker = new Worker(new URL('./compositor-worker.ts', import.meta.url), { type: 'module' });
  const answer = await new Promise<{ error?: string; lit?: number }>((done) => {
    worker.onmessage = (e) => done(e.data);
    worker.onerror = (e) => done({ error: e.message });
  });
  worker.terminate();
  assert(!answer.error, answer.error);
  assert(answer.lit! > 500, `only ${answer.lit} bright pixels of text`);
});

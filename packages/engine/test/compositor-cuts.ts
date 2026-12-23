/** The smooth cut, measured against what a camera would have seen between the two pictures. */
import { makeTransition, type Clip } from '@cutroom/core';
import { clip, contactSheet, draw, drawing, Library, photo, scene, type Ctx, type Pixels } from './compositor-kit';
import { assert, near, shot, test } from './harness';

const library = new Library();
const [W, H] = [540, 960];

function closeness(a: Pixels, b: Pixels): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < a.data.length; i++) if (i % 4 < 3) { sum += (a.data[i]! - b.data[i]!) ** 2; count++; }
  return -10 * Math.log10(sum / count / 255 ** 2);
}

/** Somebody in front of a wall who sways: `t` 0 to 1 moves the head across by about an eighth of the picture and nods it a little. */
function person(ctx: Ctx, t: number): void {
  const [x, y] = [W * (0.44 + 0.12 * t), H * (0.36 + 0.02 * t)];
  const oval = (dx: number, dy: number, rx: number, ry: number, color: string) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(dx, dy, rx, ry, 0, 0, 7); ctx.fill(); };
  ctx.save();
  ctx.translate(W * (0.47 + 0.05 * t), H * 0.74);
  oval(0, 0, 190, 230, '#31465f');
  for (let i = -3; i <= 3; i++) oval(i * 46, -60 + Math.abs(i) * 22, 9, 90, '#46638a');
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.06 + 0.12 * t);
  oval(0, -22, 104, 132, '#3a2418');
  oval(0, 0, 86, 112, '#d9a47f');
  for (const side of [-1, 1]) { oval(side * 34, -14, 15, 9, '#f6f1ea'); oval(side * 34, -14, 7, 8, '#2b2320'); oval(side * 34, -38, 19, 5, '#4a2f20'); }
  oval(0, 20, 10, 20, '#c78d68');
  oval(0, 58, 28, 9, '#a14f48');
  ctx.restore();
}

const wall = photo(W, H);
const at = (t: number) => drawing(W, H, (ctx) => { ctx.drawImage(wall, 0, 0); person(ctx, t); });
library.add('before', at(0));
library.add('after', at(1));

const LENGTH = 9;
/** Nine frames around frame 30, evenly paced, so that frame 30 is exactly the middle: 26 is a tenth of the way. */
const cut = (type: string, before: Partial<Clip> = {}, after: Partial<Clip> = {}) => scene([[
  clip('image', { assetId: 'before', fit: 'cover', duration: 30, ...before }),
  clip('image', { assetId: 'after', fit: 'cover', start: 30, duration: 30, transitionIn: makeTransition(type, LENGTH, { ease: 'linear' }), ...after }),
]], library.assets, { width: W, height: H });
const seen = (type: string, frame: number) => draw(cut(type), library, W, H, frame);
const truth = async (t: number): Promise<Pixels> => {
  const id = library.add(`truth ${t}`, at(t));
  return draw(scene([clip('image', { assetId: id, fit: 'cover' })], library.assets, { width: W, height: H }), library, W, H);
};

test('a smooth cut shows the head on its way, where a dissolve shows two', async () => {
  const cells = [];
  for (const frame of [27, 28, 29, 30, 31, 32, 33]) {
    const [glide, mix] = [await seen('smooth', frame), await seen('dissolve', frame)];
    const real = await truth((frame - 25) / (LENGTH + 1));
    const [good, plain] = [closeness(glide, real), closeness(mix, real)];
    console.log(`::    frame ${frame}: ${good.toFixed(1)} dB, a dissolve ${plain.toFixed(1)} dB`);
    assert(good > plain + 4, `frame ${frame}: only ${(good - plain).toFixed(1)} dB better than a dissolve`);
    cells.push({ name: `smooth ${frame}`, image: glide.canvas() }, { name: `dissolve ${frame}`, image: mix.canvas() });
  }
  await shot('smooth-cut.png', contactSheet(cells, 14, 200));
});

test('what stands still stays exactly as sharp as it was', async () => {
  const still = await truth(0);
  const glide = await seen('smooth', 28);
  let worst = 0;
  for (let y = 20; y < H * 0.12; y++) for (let x = 20; x < W - 20; x++) worst = Math.max(worst, ...[0, 1, 2].map((c) => Math.abs(glide.at(x, y)[c]! - still.at(x, y)[c]!)));
  near(worst, 0, 6, 'largest change of the wall');
});

test('two shots with nothing in common still change over, and a cut-out keeps its edge', async () => {
  library.add('elsewhere', drawing(W, H, (ctx) => { for (let y = 0; y < H; y += 40) for (let x = 0; x < W; x += 40) { ctx.fillStyle = `hsl(${(x * 7 + y * 3) % 360} 70% ${30 + ((x + y) % 50)}%)`; ctx.fillRect(x, y, 40, 40); } }));
  const other = scene([[clip('image', { assetId: 'before', duration: 30 }), clip('image', { assetId: 'elsewhere', start: 30, duration: 30, transitionIn: makeTransition('smooth', LENGTH, { ease: 'linear' }) })]], library.assets, { width: W, height: H });
  const [first, last] = [await draw(other, library, W, H, 26), await draw(other, library, W, H, 34)];
  assert(closeness(first, await truth(0)) > closeness(last, await truth(0)) + 6, 'it does not change over');
  for (const [i, t] of [0, 1].entries()) library.add(`person ${i}`, drawing(W, H, (ctx) => person(ctx, t)));
  const alone = scene([clip('solid', { fill: '#1f7a4d' }), [clip('image', { assetId: 'person 0', duration: 30 }), clip('image', { assetId: 'person 1', start: 30, duration: 30, transitionIn: makeTransition('smooth', LENGTH, { ease: 'linear' }) })]], library.assets, { width: W, height: H });
  const middle = await draw(alone, library, W, H, 30);
  library.add('person half', drawing(W, H, (ctx) => person(ctx, 0.5)));
  const real = await draw(scene([clip('solid', { fill: '#1f7a4d' }), clip('image', { assetId: 'person half' })], library.assets, { width: W, height: H }), library, W, H);
  assert(closeness(middle, real) > 24, `${closeness(middle, real).toFixed(1)} dB for a cut-out`);
  await shot('smooth-cut-out.png', contactSheet([{ name: 'cut-out', image: middle.canvas() }, { name: 'as it should be', image: real.canvas() }, { name: 'start', image: first.canvas() }, { name: 'end', image: last.canvas() }], 4, 300));
});

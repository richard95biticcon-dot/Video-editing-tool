/** Sign-offs: how the logo arrives, moment by moment, in each shape and with each kind of logo. */
import { SIGN_OFFS, runCommand, type BrandKit, type Project, type SignOff } from '@cutroom/core';
import type { PictureSource } from '../src/contract';
import { loadFonts } from '../src/gl';
import { clip, contactSheet, draw, drawing, Library, photo, scene, type Pixels } from './compositor-kit';
import { assert, shot, test } from './harness';

const library = new Library();
await document.fonts.load('700 20px "Inter Variable"');
library.add('film', photo(1080, 1920));
library.add('wide film', photo(1920, 1080, 1));
/** A sign and a name beside it, as most logos are. */
library.add('wide', drawing(1200, 320, (ctx) => {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(160, 160, 130, 0, 7); ctx.arc(220, 120, 90, 0, 7, true); ctx.fill('evenodd');
  ctx.font = '700 210px "Inter Variable"';
  ctx.fillText('Lumo', 350, 236);
}), { hasAlpha: true, role: 'logo' });
library.add('round', drawing(800, 800, (ctx) => {
  ctx.fillStyle = '#d9480f'; ctx.beginPath(); ctx.arc(400, 400, 390, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff4e6'; ctx.beginPath(); ctx.roundRect(210, 300, 300, 260, [0, 0, 110, 110]); ctx.fill();
  ctx.lineWidth = 44; ctx.strokeStyle = '#fff4e6'; ctx.beginPath(); ctx.arc(520, 400, 80, -1.3, 1.6); ctx.stroke();
}), { hasAlpha: true, role: 'logo' });
const source: PictureSource = { picture: library.picture, lut: library.lut };

const LUMO: Partial<BrandKit> = { name: 'Lumo', website: 'https://www.lumo.studio', logoAssetId: 'wide', colors: ['#ffffff', '#14213d', '#fca311'], headingFont: 'Poppins', bodyFont: 'Poppins' };
const MUG: Partial<BrandKit> = { name: 'Morning Mug', website: 'morningmug.com', logoAssetId: 'round', colors: ['#2b1d16', '#fff4e6', '#d9480f'], headingFont: 'Playfair Display', bodyFont: 'Inter' };
const NONE: Partial<BrandKit> = { name: 'Halden', website: 'halden.co' };

const SHAPES = { tall: [1080, 1920], wide: [1920, 1080], square: [1080, 1080] } as const;

async function made(way: SignOff['id'], shape: keyof typeof SHAPES, brand: Partial<BrandKit>, more: object = {}): Promise<Project> {
  const [width, height] = SHAPES[shape];
  const s = scene([clip('image', { assetId: shape === 'wide' ? 'wide film' : 'film', duration: 90, fit: 'cover' })], library.assets, { width, height });
  const start = { ...s.project, activeSequenceId: s.seq.id, brand: { ...s.project.brand, ...brand } };
  const { project } = runCommand(start, 'add_sign_off', { way, ...more });
  await loadFonts(project, s.seq.id);
  return project;
}

async function frame(project: Project, seconds: number, small = 3): Promise<Pixels> {
  const seq = project.sequences.seq!;
  return draw({ project, seq }, source, seq.width / small, seq.height / small, Math.round(seconds * 30));
}

/** Seconds from the start of the sign-off. */
const MOMENTS = [0.1, 0.2, 0.3, 0.4, 0.55, 0.75, 1, 1.3, 2.4];
async function sheet(name: string, shape: keyof typeof SHAPES, brand: Partial<BrandKit>, width: number, more: Record<string, object> = {}, moments = MOMENTS): Promise<void> {
  const cells = [];
  for (const { id, covers } of SIGN_OFFS) {
    const project = await made(id, shape, brand, more[id]);
    for (const t of moments) cells.push({ name: t === moments[0] ? id : `${t}`, image: (await frame(project, 3 - (covers ?? 3) + t)).canvas() });
  }
  await shot(`${name}.png`, contactSheet(cells, moments.length, width));
}

test('contact sheet: tall, a white logo', () => sheet('e-tall', 'tall', LUMO, 150));
test('contact sheet: wide, a round logo', () => sheet('e-wide', 'wide', MUG, 210, Object.fromEntries(SIGN_OFFS.map(({ id }) => [id, { ground: '#fff4e6', line: 'Warm until the last sip' }]))));
test('contact sheet: square, only a name', () => sheet('e-square', 'square', NONE, 190, Object.fromEntries(SIGN_OFFS.map(({ id }) => [id, { line: 'Knives for people who cook' }])), [0.3, 0.55, 0.75, 1, 1.3, 2.4]));

test('nothing of the film looks out once it is covered', async () => {
  for (const shape of ['tall', 'wide', 'square'] as const) {
    for (const { id, covers } of SIGN_OFFS) {
      if (covers === null) continue;
      const end = await frame(await made(id, shape, NONE), 3 - 1 / 30, 6);
      const after = await frame(await made(id, shape, NONE), 3 + 1 / 30, 6);
      const corners = (p: Pixels) => [[2, 2], [p.width - 3, 2], [2, p.height - 3], [p.width - 3, p.height - 3]].map(([x, y]) => p.at(x!, y!));
      const apart = (p: Pixels) => Math.max(...corners(p).flatMap((a) => corners(p).map((b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]!))))));
      if (id !== 'stamp') assert(apart(end) < 14, `${id} in ${shape}: the film looks out in a corner (${corners(end).join(' | ')})`);
      assert(apart(after) < 2, `${id} in ${shape}: black looks out in a corner (${corners(after).join(' | ')})`);
    }
  }
});

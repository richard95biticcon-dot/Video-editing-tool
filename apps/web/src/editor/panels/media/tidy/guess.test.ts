import { makeAsset, type Asset } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { guessRole, seenIn } from './guess';

const file = (name: string, fields: Partial<Asset> = {}): Asset => makeAsset({ id: 'ast_x', kind: 'video', name, duration: 60, width: 1920, height: 1080, hasAudio: true, ...fields });
const still = (name: string, fields: Partial<Asset> = {}): Asset => file(name, { kind: 'image', duration: 0, hasAudio: false, ...fields });

type Paint = (x: number, y: number) => [number, number, number, number?];
function seen(paint: Paint, noise = 0) {
  const [width, height] = [96, 54];
  const data = new Uint8ClampedArray(width * height * 4);
  let seed = 3;
  for (let i = 0; i < width * height; i++) {
    const [r, g, b, a = 255] = paint((i % width) / width, Math.floor(i / width) / height);
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const n = ((seed / 0x7fffffff) * 2 - 1) * noise;
    data.set([r + n, g + n, b + n, a], i * 4);
  }
  return seenIn([{ data, width, height }]);
}
const outdoors = seen((x, y) => [90 + 90 * Math.sin(x * 9 + y * 4), 120 + 70 * Math.sin(y * 7 + x * 3), 100 + 80 * Math.cos(x * 5)], 8);
const night = seen(() => [0, 0, 0]);
/** A window with a bar on the left, a head, panels and lines of text. */
const page = seen((x, y) => {
  const [col, row] = [Math.round(x * 96), Math.round(y * 54)];
  if (col < 12) return row % 8 < 3 && col > 3 && col < 9 ? [180, 184, 190] : [22, 24, 28];
  if (row < 6) return row === 5 ? [60, 64, 72] : [30, 33, 38];
  if (col % 28 === 12 || row % 16 === 6) return [60, 64, 72];
  return row % 4 === 1 && col % 28 > 15 && (col * 7 + row * 3) % 5 < 3 ? [200, 204, 210] : [30, 33, 38];
});
const bottle = seen((x, y) => (Math.abs(x - 0.5) < 0.18 && y > 0.12 && y < 0.92 ? [120 + 120 * x, 60 + 150 * y, 200 - 120 * y] : [244, 243, 245]), 3);
/** A lighthouse: the sky gets paler towards the ground, and the edge of the picture is not even. */
const tower = seen((x, y) => (Math.abs(x - 0.5) < 0.16 && y > 0.2 ? [200, (Math.floor(x * 24) + Math.floor(y * 14)) % 2 ? 60 : 130, 50] : [90 + 110 * y, 150 + 70 * y, 235]));
const sign = seen((x, y) => (Math.abs(x - 0.5) < 0.3 && Math.abs(y - 0.5) < 0.2 ? [230, 40, 50] : [0, 0, 0, 0]));
const cup = seen((x, y) => (Math.abs(x - 0.5) < 0.3 && Math.abs(y - 0.5) < 0.3 ? [120 + 200 * (x - 0.2), 60 + 190 * y, 220 - 190 * y] : [0, 0, 0, 0]));

describe('what a file is', () => {
  it('goes by its name first', () => {
    const roles = ['Screen Recording 2026-03-01 at 10.12.44.mov', 'ACME_logo-white.mp4', 'DJI B-Roll 04.mp4', 'customer_review_anna.mov', 'interview-take2.mov', 'pack-shot front.mp4', 'Bildschirmaufnahme 12.mov'].map((name) => guessRole(file(name))?.role);
    expect(roles).toEqual(['screen-recording', 'logo', 'broll', 'testimonial', 'talking-head', 'product', 'screen-recording']);
    // Parts of longer words say nothing.
    expect(guessRole(file('catalogo.mp4'))).toBeNull();
    expect(guessRole(file('IMG_4312.MOV'))).toBeNull();
  });

  it('then by who speaks and what is seen', () => {
    expect(guessRole(file('IMG_1.MOV'), { seen: outdoors, words: 140 })).toMatchObject({ role: 'talking-head', sure: false });
    expect(guessRole(file('IMG_1.MOV'), { seen: outdoors, words: 140, faces: 0.9 })).toMatchObject({ role: 'talking-head', sure: true });
    expect(guessRole(file('IMG_1.MOV'), { seen: outdoors, words: 4 })).toMatchObject({ role: 'broll' });
    expect(guessRole(file('IMG_1.MOV', { hasAudio: false }), { seen: outdoors })).toMatchObject({ role: 'broll', why: 'Has no sound' });
    expect(guessRole(file('IMG_1.MOV'), { seen: page, words: 140 })).toMatchObject({ role: 'screen-recording' });
    expect(guessRole(file('IMG_1.MOV', { hasAudio: false }), { seen: night })).toBeNull();
    // Nobody listened yet, so nothing can be said.
    expect(guessRole(file('IMG_1.MOV'), { seen: outdoors })).toBeNull();
  });

  it('hears whether somebody speaks before the words are known', () => {
    expect(guessRole(file('IMG_1.MOV', { voiced: 0 }), { seen: outdoors })).toMatchObject({ role: 'broll', why: 'Nobody speaks' });
    expect(guessRole(file('IMG_1.MOV', { voiced: 0 }), { faces: 0.9 })).toMatchObject({ role: 'broll', why: 'Nobody speaks' });
    expect(guessRole(file('IMG_1.MOV', { voiced: 0.8 }))).toMatchObject({ role: 'talking-head', why: 'Somebody speaks nearly all the time', sure: false });
    expect(guessRole(file('IMG_1.MOV', { voiced: 0.8 }), { faces: 0.9 })).toMatchObject({ role: 'talking-head', why: 'A face, and somebody speaks', sure: true });
    // A word here and there says neither.
    expect(guessRole(file('IMG_1.MOV', { voiced: 0.2 }))).toBeNull();
    // Once the words are there, they count.
    expect(guessRole(file('IMG_1.MOV', { voiced: 0, hasTranscript: true }), { words: 140 })).toMatchObject({ role: 'talking-head' });
    const noises = [12, 60].map((duration) => guessRole(file('REC_4.WAV', { kind: 'audio', duration, voiced: 0 })));
    expect(noises).toMatchObject([{ role: 'sfx', why: 'Nobody speaks in it' }, { role: 'music' }]);
  });

  it('tells pictures apart by their edge, their colours and what is see-through', () => {
    expect(guessRole(still('IMG_2.jpg'), { seen: bottle })).toMatchObject({ role: 'product', sure: false });
    expect(guessRole(still('a.png', { hasAlpha: true }), { seen: sign })).toMatchObject({ role: 'logo' });
    expect(guessRole(still('a.png', { hasAlpha: true }), { seen: cup })).toMatchObject({ role: 'cutout' });
    expect(guessRole(still('a.png'), { seen: page })).toMatchObject({ role: 'screen-recording' });
    expect(guessRole(still('IMG_3.jpg'), { seen: outdoors })).toBeNull();
  });

  it('takes one thing before the sky for a product in an ad, and for nothing in a travel film', () => {
    expect(guessRole(still('IMG_4.jpg'), { seen: tower })).toMatchObject({ role: 'product', sure: false });
    expect(guessRole(still('IMG_4.jpg'), { seen: tower, ads: false })).toBeNull();
    // On paper in a studio it is one anywhere.
    expect(guessRole(still('IMG_2.jpg'), { seen: bottle, ads: false })).toMatchObject({ role: 'product' });
  });

  it('leaves tables and fonts alone and hears music', () => {
    expect(guessRole(file('look.cube', { kind: 'lut' }))).toBeNull();
    expect(guessRole(file('Untitled 3.wav', { kind: 'audio', duration: 120, silences: [] }))).toMatchObject({ role: 'music' });
    expect(guessRole(file('blip.wav', { kind: 'audio', duration: 0.8 }))).toMatchObject({ role: 'sfx', sure: true });
  });
});

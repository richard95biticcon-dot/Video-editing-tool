import { makeAsset, type Asset } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { apart, groupAlike, markOf, outline, relation, type Look } from './alike';

type Paint = (x: number, y: number) => [number, number, number];
/** A picture from a rule over 0..1, with noise and another amount of light when wanted. */
function picture(paint: Paint, { width = 96, height = 54, noise = 0, light = 1 } = {}) {
  const data = new Uint8ClampedArray(width * height * 4);
  let seed = 7;
  for (let i = 0; i < width * height; i++) {
    const rgb = paint((i % width) / width, Math.floor(i / width) / height);
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    data.set([...rgb.map((v) => v * light + ((seed / 0x7fffffff) * 2 - 1) * noise), 255], i * 4);
  }
  return { data, width, height };
}
const near = (x: number, y: number, r: number) => (px: number, py: number): boolean => Math.hypot(px - x, (py - y) * 0.6) < r;
const person: Paint = (x, y) => (near(0.5, 0.35, 0.12)(x, y) ? [220, 170, 140] : near(0.5, 0.9, 0.24)(x, y) ? [60, 80, 150] : [90 + x * 80, 100 + y * 40, 110]);
const moved: Paint = (x, y) => person(x - 0.02, y + 0.01);
const kitchen: Paint = (x, y) => (y > 0.6 ? [150, 110, 70] : x < 0.3 ? [230, 230, 225] : near(0.7, 0.45, 0.1)(x, y) ? [40, 40, 45] : [180, 190, 180]);
const bottle = (colour: [number, number, number]): Paint => (x, y) => (Math.abs(x - 0.5) < 0.1 && y > 0.2 ? colour : [245, 245, 245]);
const plain = (v: number): Paint => () => [v, v, v];

const file = (id: string, fields: Partial<Asset> = {}): Asset => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 10, width: 1920, height: 1080, sizeBytes: 1000, createdAt: 1, ...fields });
const film = (asset: Asset, ...paints: Paint[]): Look => ({ asset, marks: paints.map((p) => [markOf(picture(p, { noise: 3 }))]) });

describe('pictures', () => {
  it('stay the same through another size, noise and light', () => {
    const mark = markOf(picture(person));
    expect(apart(mark, markOf(picture(person, { width: 320, height: 180 })))).toBeLessThan(0.05);
    expect(apart(mark, markOf(picture(person, { noise: 6, light: 1.08 })))).toBeLessThan(0.12);
  });

  it('are told apart by what they show and by colour alone', () => {
    expect(apart(markOf(picture(person)), markOf(picture(kitchen)))).toBeGreaterThan(0.5);
    expect(apart(markOf(picture(bottle([200, 40, 40]))), markOf(picture(bottle([40, 60, 200]))))).toBeGreaterThan(0.12);
  });

  it('without shapes are compared by light, and by the few words on them', () => {
    expect(apart(markOf(picture(plain(0))), markOf(picture(plain(2))))).toBeLessThan(0.12);
    expect(apart(markOf(picture(plain(0))), markOf(picture(plain(255))))).toBe(1);
    expect(apart(markOf(picture(plain(0))), markOf(picture((x, y) => (Math.abs(x - 0.5) < 0.06 && Math.abs(y - 0.5) < 0.03 ? [230, 230, 230] : [0, 0, 0]))))).toBeGreaterThan(0.34);
  });
});

describe('files', () => {
  it('are the same with another encoding, and a copy when even the size agrees', () => {
    const a = film(file('ast_a'), person, moved, kitchen);
    expect(relation(a, film(file('ast_b'), person, moved, kitchen))).toBe('copy');
    expect(relation(a, film(file('ast_c', { width: 1280, height: 720, sizeBytes: 400 }), person, moved, kitchen))).toBe('same');
  });

  it('are versions when something was written on them, or when they sound different', () => {
    const a = film(file('ast_a'), person, person, person);
    const written: Paint = (x, y) => (Math.abs(y - 0.8) < 0.02 && x > 0.3 && x < 0.7 ? [255, 255, 255] : person(x, y));
    expect(relation(a, film(file('ast_b'), written, written, written))).toBe('alike');
    const [english, german] = [Array.from({ length: 64 }, (_, i) => (i % 3) / 2), Array.from({ length: 64 }, (_, i) => (i % 5) / 4)];
    expect(relation({ ...a, loudness: english }, { ...film(file('ast_c'), person, person, person), loudness: english })).toBe('copy');
    expect(relation({ ...a, loudness: english }, { ...film(file('ast_c'), person, person, person), loudness: german })).toBe('alike');
    expect(relation({ ...a, loudness: english }, film(file('ast_d'), person, person, person))).toBe('alike');
  });

  it('are the same when they begin a picture later, because one of two neighbours fits', () => {
    const at = (...pairs: [Paint, Paint][]): Look['marks'] => pairs.map((pair) => pair.map((p) => markOf(picture(p))));
    expect(relation({ asset: file('ast_a'), marks: at([person, kitchen], [kitchen, person]) }, { asset: file('ast_b', { duration: 10.04, sizeBytes: 5 }), marks: at([kitchen, person], [person, person]) })).toBe('same');
  });

  it('are takes when they look alike and are not equally long', () => {
    const a = film(file('ast_a'), person, moved, person);
    expect(relation(a, film(file('ast_b', { duration: 14, sizeBytes: 1700 }), moved, person, moved))).toBe('alike');
    expect(relation(a, film(file('ast_c'), kitchen, kitchen, kitchen))).toBeNull();
    // The same shot in another shape is a version somebody made on purpose.
    expect(relation(a, film(file('ast_d', { width: 1080, height: 1920 }), person, moved, person))).toBeNull();
  });

  it('two photos of one thing are not doubles, unless they are nearly the same', () => {
    const still = (id: string, paint: Paint) => film(file(id, { kind: 'image', duration: 0 }), paint);
    expect(relation(still('ast_a', bottle([200, 40, 40])), still('ast_b', bottle([200, 40, 40])))).toBe('copy');
    expect(relation(still('ast_a', bottle([200, 40, 40])), still('ast_b', (x, y) => bottle([200, 40, 40])(x - 0.12, y)))).toBeNull();
  });

  it('sounds are compared by how loud they are over time', () => {
    const sound = (id: string, wave: (i: number) => number, duration = 30): Look => ({ asset: file(id, { kind: 'audio', duration, width: 0, height: 0 }), marks: [], loudness: outline({ data: Uint8Array.from({ length: 6400 }, (_, i) => wave(i)) }) });
    const song = (i: number) => 120 + 100 * Math.sin(i / 500);
    expect(relation(sound('ast_a', song), sound('ast_b', (i) => song(i) * 0.7))).toBe('copy');
    expect(relation(sound('ast_a', song), sound('ast_c', (i) => 120 + 100 * Math.sin(i / 230)))).toBeNull();
    expect(relation(sound('ast_a', song), sound('ast_d', song, 45))).toBeNull();
  });
});

describe('groups', () => {
  const small = film(file('ast_small', { width: 1280, height: 720, sizeBytes: 300 }), person, person, person);
  const large = film(file('ast_large', { width: 3840, height: 2160, sizeBytes: 9000 }), person, person, person);
  const take = film(file('ast_take', { duration: 13, sizeBytes: 1300 }), moved, moved, moved);
  const other = film(file('ast_other'), kitchen, kitchen, kitchen);

  it('begin with the best file and say what the others are', () => {
    expect(groupAlike([small, take, other, large], new Set())).toEqual([{ members: [{ id: 'ast_large', is: null }, { id: 'ast_take', is: 'alike' }, { id: 'ast_small', is: 'same' }] }]);
  });

  it('keep what is in use before anything else', () => {
    expect(groupAlike([large, small], new Set(['ast_small']))[0]!.members[0]!.id).toBe('ast_small');
    expect(groupAlike([large, { ...small, asset: { ...small.asset, favorite: true } }], new Set())[0]!.members[0]!.id).toBe('ast_small');
  });
});

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fontFacts } from './fontfile';
import { mostMemory } from './testing';

const packages = dirname(dirname(dirname(createRequire(import.meta.url).resolve('@fontsource/anton/package.json'))));
const file = (path: string) => readFileSync(join(packages, path));

/** A minimal .ttf: a name table, and weight and slant. */
function plain(names: [id: number, text: string, language?: number][], weight: number, italic: boolean): Buffer {
  const texts = names.map(([, text]) => Buffer.from(text, 'utf16le').swap16());
  const name = Buffer.alloc(6 + names.length * 12);
  name.writeUInt16BE(names.length, 2);
  name.writeUInt16BE(name.length, 4);
  names.forEach(([id, , language = 0x409], i) => [3, 1, language, id, texts[i]!.length, texts.slice(0, i).reduce((n, t) => n + t.length, 0)].forEach((v, k) => name.writeUInt16BE(v, 6 + i * 12 + k * 2)));
  const os2 = Buffer.alloc(78);
  os2.writeUInt16BE(weight, 4);
  os2.writeUInt16BE(italic ? 1 : 0, 62);
  const tables: [string, Buffer][] = [['OS/2', os2], ['name', Buffer.concat([name, ...texts])]];
  const head = Buffer.alloc(12 + tables.length * 16);
  head.writeUInt32BE(0x00010000, 0);
  head.writeUInt16BE(tables.length, 4);
  let at = head.length;
  tables.forEach(([tag, body], i) => {
    head.write(tag, 12 + i * 16, 'latin1');
    head.writeUInt32BE(at, 20 + i * 16);
    head.writeUInt32BE(body.length, 24 + i * 16);
    at += body.length;
  });
  return Buffer.concat([head, ...tables.map(([, body]) => body)]);
}

describe('font files', () => {
  it.each([
    ['@fontsource/montserrat/files/montserrat-latin-700-normal.woff2', { family: 'Montserrat', weight: 700, italic: false }],
    ['@fontsource/montserrat/files/montserrat-latin-900-italic.woff2', { family: 'Montserrat', weight: 900, italic: true }],
    ['@fontsource/montserrat/files/montserrat-latin-400-normal.woff2', { family: 'Montserrat', weight: 400, italic: false }],
    ['@fontsource/poppins/files/poppins-latin-100-normal.woff2', { family: 'Poppins', weight: 100, italic: false }],
    ['@fontsource/anton/files/anton-latin-400-normal.woff2', { family: 'Anton', weight: 400, italic: false }],
    ['@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2', { family: 'Archivo Black', weight: 400, italic: false }],
  ])('reads %s', (path, facts) => {
    expect(fontFacts(file(path))).toEqual(facts);
  });

  it('knows that a variable font covers a range of weights', () => {
    expect(fontFacts(file('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'))).toMatchObject({ weight: 100, maxWeight: 900, italic: false });
  });

  it('takes the designer\'s family name over the one for old programs, in English, without characters that break a style', () => {
    expect(fontFacts(plain([[1, 'Brand Grotesk Halbfett', 0x407], [1, 'Brand Grotesk SemiBold'], [16, 'Brand "Grotesk"']], 600, false))).toEqual({ family: 'Brand Grotesk', weight: 600, italic: false });
    expect(fontFacts(plain([[1, 'Schrift', 0x407], [1, 'Type']], 1, true))).toEqual({ family: 'Type', weight: 100, italic: true });
  });

  it('reads one name, however many point at the same long text', () => {
    const bytes = plain([[1, 'Brand '.repeat(5000)], ...Array.from({ length: 5000 }, (): [number, string] => [1, ''])], 400, false);
    const table = bytes.indexOf(Buffer.from('Brand', 'utf16le').swap16()) - 5001 * 12;
    // All of them now say that they are as long as the first, and begin where it does.
    for (let i = 1; i <= 5000; i++) bytes.copy(bytes, table + i * 12 + 8, table + 8, table + 12);
    const before = mostMemory();
    expect(fontFacts(bytes).family).toBe('Brand '.repeat(14).slice(0, 80).trim());
    expect(mostMemory() - before).toBeLessThan(150);
  });

  it('refuses a broken file with words that help', () => {
    const whole = file('@fontsource/anton/files/anton-latin-400-normal.woff2');
    for (const bytes of [whole.subarray(0, 400), Buffer.from('OTTO'), plain([], 400, false)]) expect(() => fontFacts(bytes)).toThrow(/damaged/);
  });
});

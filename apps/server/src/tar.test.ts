import { execFileSync } from 'node:child_process';
import { createReadStream, mkdirSync, readFileSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { tar, TarError, tarSize, untar, type TarFile } from './tar';
import { tempDir } from './testing';

const dir = tempDir('tar');
const all = async (source: AsyncIterable<Buffer>): Promise<Buffer> => {
  const parts: Buffer[] = [];
  for await (const part of source) parts.push(part);
  return Buffer.concat(parts);
};
const held = (name: string, content: string | Buffer): TarFile => ({ name, from: Buffer.from(content), size: Buffer.byteLength(content) });
async function* pieces(bytes: Buffer, length: number) {
  for (let at = 0; at < bytes.length; at += length) yield bytes.subarray(at, at + length);
}
const read = async (source: AsyncIterable<Buffer>) => {
  const found: [string, string][] = [];
  for await (const { name, body } of untar(source)) found.push([name, (await all(body)).toString()]);
  return found;
};

describe('an archive', () => {
  const path = join(dir, 'film.bin');
  writeFileSync(path, 'x'.repeat(1300));
  const files: TarFile[] = [held('a.json', '{"a":1}'), { name: 'media/film.bin', from: path, size: 1300 }, held('empty', ''), held('full', 'y'.repeat(512))];

  it('comes back as it was, in whatever pieces it arrives, and is as long as was said before', async () => {
    const bytes = await all(tar(files));
    expect(bytes.length).toBe(tarSize(files));
    for (const length of [1, 511, 700, 1e6]) expect(await read(pieces(bytes, length))).toEqual([['a.json', '{"a":1}'], ['media/film.bin', 'x'.repeat(1300)], ['empty', ''], ['full', 'y'.repeat(512)]]);
  });

  it('can be unpacked by other programs', async () => {
    const [archive, out] = [join(dir, 'a.tar'), join(dir, 'out')];
    writeFileSync(archive, await all(tar(files)));
    mkdirSync(out);
    execFileSync('tar', ['-xf', archive, '-C', out]);
    expect(readFileSync(join(out, 'media/film.bin'), 'utf8')).toBe('x'.repeat(1300));
  });

  it('holds files larger than the old format could count', async () => {
    const big = join(dir, 'big.bin');
    writeFileSync(big, '');
    truncateSync(big, 9e9);
    const stream: Readable = tar([{ name: 'big.bin', from: big, size: 9e9 }]);
    for await (const { name, size } of untar(stream)) {
      expect({ name, size }).toEqual({ name: 'big.bin', size: 9e9 });
      break;
    }
    stream.destroy();
    truncateSync(big, 0);
  });

  it('breaks off when a file is no longer as long as was said', async () => {
    await expect(all(tar([{ name: 'film.bin', from: path, size: 1301 }]))).rejects.toThrow(TarError);
  });

  it('says so when it is damaged, cut off or something else', async () => {
    const bytes = await all(tar(files));
    const broken = Buffer.from(bytes);
    broken[3] = 65;
    const link = Buffer.from(bytes);
    link[156] = 50;
    link.write((parseInt(link.toString('latin1', 148, 154), 8) + 2).toString(8).padStart(6, '0'), 148);
    for (const wrong of [broken, link, bytes.subarray(0, 1200), bytes.subarray(0, 100), Buffer.from('hello')]) await expect(read(pieces(wrong, 400))).rejects.toThrow(TarError);
    await expect(read(createReadStream(path))).rejects.toThrow(TarError);
  });
});

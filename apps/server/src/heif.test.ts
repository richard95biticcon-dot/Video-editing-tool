import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Converter } from './convert';
import { readPhoto, withTiles } from './heif';
import { probe, type Facts } from './probe';
import { sniff } from './sniff';
import { box, mostMemory, phonePhoto, pixel, tempDir, testFfmpeg, u16, u32, u8, type PhoneShape } from './testing';

const folder = tempDir('photo');
const at = (name: string) => join(folder, name);
const convert = new Converter(testFfmpeg, folder);

const photo = (name: string, shape: PhoneShape): string => phonePhoto(at(`${name}.heic`), shape);
const facts = async (path: string): Promise<Facts> => {
  const found = await sniff(path);
  if (found.type !== 'still') throw new Error('Not seen as a picture.');
  return probe(testFfmpeg, path, found);
};
/** The copy the page shows. */
async function shown(path: string): Promise<{ path: string; width: number; height: number }> {
  const known = await facts(path);
  const { width, height } = known.video!;
  await withTiles(path, (stream) => convert.stillCopy({ path: stream, facts: known }, { width, height }, false, `${path}.jpg`));
  return { path: `${path}.jpg`, width, height };
}
const near = (path: string, x: number, y: number, [r, g, b]: [number, number, number], what: string) => {
  const found = pixel(path, x, y);
  [r, g, b].forEach((wanted, i) => expect(Math.abs(found[i]! - wanted), `${what}: ${found.slice(0, 3).join(', ')}`).toBeLessThan(12));
};
const RED: [number, number, number] = [200, 0, 0];
const GREEN: [number, number, number] = [0, 200, 0];
const BLUE: [number, number, number] = [0, 0, 200];
const GREY: [number, number, number] = [128, 128, 128];
const FOUR = { cols: 2, rows: 2, width: 240, height: 200, colours: ['0xc80000', '0x00c800', '0x0000c8', '0x808080'] };

describe('photos from phones', () => {
  it('are put together from their tiles, without the edge that is only padding', async () => {
    const path = photo('four', FOUR);
    expect(await readPhoto(path)).toEqual({ width: 240, height: 200, turn: '', colour: {}, clear: false, tiles: { cols: 2, rows: 2, width: 240, height: 200 } });
    expect(await facts(path)).toMatchObject({ kind: 'image', ext: 'heic', mime: 'image/heic', playable: false, video: { width: 240, height: 200, hdr: null } });
    const copy = await shown(path);
    near(copy.path, 60, 60, RED, 'top left');
    near(copy.path, 200, 60, GREEN, 'top right');
    near(copy.path, 60, 170, BLUE, 'bottom left');
    near(copy.path, 200, 170, GREY, 'bottom right');
  });

  it('are turned and mirrored as they say', async () => {
    const quarter = await shown(photo('quarter', { ...FOUR, irot: 3 }));
    expect(quarter).toMatchObject({ width: 200, height: 240 });
    // Upright means a quarter turn with the clock: what was at the bottom left comes to the top left.
    near(quarter.path, 30, 60, BLUE, 'top left');
    near(quarter.path, 150, 60, RED, 'top right');
    near(quarter.path, 150, 200, GREEN, 'bottom right');
    const other = await shown(photo('other', { ...FOUR, irot: 1 }));
    near(other.path, 60, 60, GREEN, 'top left after a turn against the clock');
    const mirrored = await shown(photo('mirrored', { ...FOUR, imir: 1 }));
    near(mirrored.path, 40, 60, GREEN, 'top left after swapping left and right');
    const flipped = await shown(photo('flipped', { ...FOUR, imir: 0 }));
    near(flipped.path, 60, 30, BLUE, 'top left after swapping top and bottom');
  });

  it('can be one piece', async () => {
    const copy = await shown(photo('one', { cols: 1, rows: 1, width: 120, height: 100, colours: ['0xc80000'] }));
    expect(copy).toMatchObject({ width: 120, height: 100 });
    near(copy.path, 60, 50, RED, 'the middle');
  });

  it('get the colours of ordinary screens', async () => {
    const wide = u16(12, 13, 6);
    const byNumber = photo('p3', { ...FOUR, colr: Buffer.concat([Buffer.from('nclx'), wide, u8(0x80)]) });
    const byName = photo('named', { ...FOUR, colr: Buffer.concat([Buffer.from('prof'), Buffer.from('\0D\0i\0s\0p\0l\0a\0y\0 \0P\x003', 'latin1')]) });
    for (const path of [byNumber, byName]) {
      expect(await facts(path)).toMatchObject({ video: { hdr: 'p3', colour: { matrix: 'smpte170m' } } });
      const copy = await shown(path);
      // A phone's green is stronger than BT.709 can show; grey is grey everywhere.
      near(copy.path, 200, 170, GREY, 'grey');
      near(copy.path, 200, 60, [0, 204, 0], 'green');
      expect(pixel(copy.path, 60, 60)[0], 'red').toBeGreaterThan(212);
    }
  });

  it('are read the way the file says, also when the pictures inside do not say it', async () => {
    const full = photo('full', { ...FOUR, silent: true, colr: Buffer.concat([Buffer.from('nclx'), u16(1, 13, 6), u8(0x80)]) });
    expect(await facts(full)).toMatchObject({ video: { hdr: null, colour: { primaries: 'bt709', matrix: 'smpte170m' }, tiles: { range: 'pc' } } });
    const copy = await shown(full);
    near(copy.path, 60, 60, RED, 'red');
    near(copy.path, 200, 170, GREY, 'grey');
    near(copy.path, 60, 170, BLUE, 'blue');
  });

  it('are refused with a reason when they are damaged', async () => {
    const path = photo('cut', FOUR);
    const whole = readFileSync(path);
    writeFileSync(at('short.heic'), whole.subarray(0, whole.length - 200));
    await expect(facts(at('short.heic'))).rejects.toThrow('This photo is damaged.');
    writeFileSync(at('stub.heic'), whole.subarray(0, 300));
    await expect(facts(at('stub.heic'))).rejects.toThrow('This photo is damaged.');
  });

  it('are refused before anything is read when they ask for far more than they hold', async () => {
    const data = Buffer.alloc(3e6);
    /** The first item says how the photo is put together, the second is its only tile. Places are lists of [where, how long]. */
    const claiming = (name: string, places: (at: number) => Buffer): string => {
      const item = (id: number, kind: string) => box('infe', u32(0x02000000), u16(id, 0), Buffer.from(`${kind}\0`));
      const meta = (from: number) => box('meta', u32(0),
        box('pitm', u32(0), u16(1)), box('iinf', u32(0), u16(2), item(1, 'grid'), item(2, 'hvc1')), box('iref', u32(0), box('dimg', u16(1, 1, 2))),
        box('iprp', box('ipco', box('ispe', u32(0, 64, 64)), box('hvcC', u8(1), Buffer.alloc(22))), box('ipma', u32(0, 2), u16(1), u8(1, 1), u16(2), u8(2, 1, 2))),
        box('idat', u8(0, 0, 0, 0), u16(64, 64)), box('iloc', places(from)));
      const head = box('ftyp', Buffer.from('heic'), u32(0), Buffer.from('mif1heic'));
      writeFileSync(at(name), Buffer.concat([head, meta(head.length + meta(0).length + 8), box('mdat', data)]));
      return at(name);
    };
    const often = (from: number, times: number) => Buffer.concat([u16(times), Buffer.concat(Array.from({ length: times }, () => u32(from, data.length)))]);
    const before = mostMemory();
    const plan = claiming('plan.heic', (from) => Buffer.concat([u32(0), u8(0x44, 0), u16(1), u16(1, 0), often(from, 600)]));
    await expect(readPhoto(plan)).rejects.toThrow('This photo is damaged.');
    const tile = claiming('tile.heic', (from) => Buffer.concat([u32(0x01000000), u8(0x44, 0), u16(2), u16(1, 1, 0, 1), u32(0, 8), u16(2, 0, 0), often(from, 600)]));
    expect(await readPhoto(tile)).toMatchObject({ width: 64, height: 64 });
    await expect(withTiles(tile, async () => 'read')).rejects.toThrow('This photo is damaged.');
    // Entries without a place and a length take no room in the file at all.
    const empty = claiming('empty.heic', () => Buffer.concat([u32(0), u8(0, 0), u16(4000), ...Array.from({ length: 4000 }, (_, i) => u16(i + 1, 0, 65_535))]));
    await expect(readPhoto(empty)).rejects.toThrow('This photo is damaged.');
    expect(mostMemory() - before).toBeLessThan(150);
  });
});

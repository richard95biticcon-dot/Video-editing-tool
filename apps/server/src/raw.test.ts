import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { Converter } from './convert';
import { clockOfPhoto } from './filmed';
import { probe } from './probe';
import { pictureIn, rawKind, withPicture } from './raw';
import { sniff } from './sniff';
import { box, exifBlock, make, oriented, pixel, tempDir, testFfmpeg, u16, u32, u8 } from './testing';

const folder = tempDir('raw');
const at = (name: string) => join(folder, name);
const convert = new Converter(testFfmpeg, folder);

/** Red on the left, blue on the right. */
const jpeg = (name: string, width: number, height: number): Buffer => readFileSync(make(at(name), '-f', 'lavfi', '-i', `color=0xc80000:s=${width / 2}x${height}`, '-f', 'lavfi', '-i', `color=0x0000c8:s=${width / 2}x${height}`, '-filter_complex', '[0][1]hstack,format=yuvj420p', '-frames:v', '1'));
const [large, small] = [jpeg('large.jpg', 1200, 800), jpeg('small.jpg', 160, 120)];
/** What the sensor saw: larger than any picture, begins like a JPEG, and is packed without loss. In the noise something looks like a start. */
const sensor = Buffer.concat([u8(0xff, 0xd8, 0xff, 0xc3), u16(17), u8(14), u16(4000, 6000), u8(3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0), Buffer.from(Array.from({ length: 40_000 }, (_, i) => (i * 7919 + (i >> 3)) % 251)), u8(0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 9, 9)]);

type Tag = [id: number, type: number, count: number, value: Buffer];
const short = (value: number): Buffer => u16(value, 0);
/** A TIFF as cameras write them: the list of the first picture, the name of the maker, then whatever comes. */
function tiff(name: string, tags: Tag[], ...rest: Buffer[]): string {
  const maker = Buffer.from('NIKON CORPORATION\0\0\0');
  const list: Tag[] = [...tags, [0x010f, 2, 18, u32(8 + 2 + (tags.length + 1) * 12 + 4)]];
  writeFileSync(at(name), Buffer.concat([Buffer.from('MM\0*', 'latin1'), u32(8), u16(list.length), ...list.flatMap(([id, type, count, value]) => [u16(id, type), u32(count), value]), u32(0), maker, ...rest]));
  return at(name);
}
const nikon = (orientation: number, ...rest: Buffer[]): string => tiff(`DSC_${orientation}.NEF`, [[0x00fe, 4, 1, u32(1)], [0x0112, 3, 1, short(orientation)], [0x014a, 4, 1, u32(400)]], ...rest);

const facts = async (path: string) => {
  const found = await sniff(path);
  if (found.type !== 'still') throw new Error('Not seen as a picture.');
  return probe(testFfmpeg, path, found);
};
async function shown(path: string): Promise<{ width: number; height: number; left: number; right: number; top: number }> {
  const known = await facts(path);
  const { width, height, inside } = known.video!;
  await withPicture(path, inside!, (file) => convert.stillCopy({ path: file, facts: known }, { width, height }, false, `${path}.jpg`));
  const red = (x: number, y: number) => pixel(`${path}.jpg`, x, y)[0];
  return { width, height, left: red(20, height / 2), right: red(width - 20, height / 2), top: red(width / 2, 20) };
}

it('shows the finished picture of a camera RAW photo, not the small one it begins with', async () => {
  const path = nikon(1, small, sensor, large, sensor);
  expect(await facts(path)).toMatchObject({ kind: 'image', ext: 'nef', mime: 'image/x-nef', playable: false, video: { width: 1200, height: 800 } });
  const { left, right } = await shown(path);
  expect(left).toBeGreaterThan(180);
  expect(right).toBeLessThan(30);
});

it('turns it the way the camera was held, unless the camera has done that itself', async () => {
  const quarter = await shown(nikon(6, small, large));
  expect(quarter).toMatchObject({ width: 800, height: 1200 });
  expect(quarter.top).toBeGreaterThan(180);
  const tall = readFileSync(make(at('tall.jpg'), '-f', 'lavfi', '-i', 'color=0xc80000:s=800x1200', '-frames:v', '1'));
  expect(await facts(tiff('done.nef', [[0x00fe, 4, 1, u32(1)], [0x0112, 3, 1, short(8)], [0x014a, 4, 1, u32(400)]], tall))).toMatchObject({ video: { width: 800, height: 1200, turn: '' } });
});

it('knows the files of other makers, with the time the photo was taken', async () => {
  const canon = at('IMG_1.CR3');
  writeFileSync(canon, Buffer.concat([box('ftyp', Buffer.from('crx \0\0\0\x01crx isom', 'latin1')), box('moov', box('CMT1', exifBlock(8)), box('CMT2', Buffer.from('MM\0*', 'latin1'), u32(8), u16(1, 0x9003, 2), u32(20, 26), u32(0), Buffer.from('2026:12:18 15:04:05\0'))), box('mdat', small, large, sensor)]));
  expect(await facts(canon)).toMatchObject({ ext: 'cr3', video: { width: 800, height: 1200 }, clock: { at: '2026-12-18T15:04:05' } });

  const fuji = at('DSCF1.RAF');
  const own = readFileSync(oriented(at('large.jpg'), at('held.jpg'), 6, '2026:12:19 09:00:00'));
  writeFileSync(fuji, Buffer.concat([Buffer.from('FUJIFILMCCD-RAW 0201FF159501X-T30'.padEnd(84, '\0'), 'latin1'), u32(148), u32(own.length), Buffer.alloc(56), own, sensor]));
  expect(await facts(fuji)).toMatchObject({ ext: 'raf', video: { width: 800, height: 1200, turn: 'transpose=clock' }, clock: { at: '2026-12-19T09:00:00' } });

  const phone = tiff('IMG_2.DNG', [[0x00fe, 4, 1, u32(0)], [0x0112, 3, 1, short(1)], [0xc612, 1, 4, u8(1, 4, 0, 0)]], large);
  expect(await facts(phone)).toMatchObject({ ext: 'dng', video: { width: 1200, height: 800 } });
});

it('does not take a finished TIFF for one', async () => {
  const path = make(at('scan.tiff'), '-i', at('large.jpg'));
  expect(rawKind(readFileSync(path))).toBeNull();
  expect(await sniff(path)).toMatchObject({ format: 'tiff' });
  expect(await clockOfPhoto(path, { format: 'tiff' })).toBeUndefined();
});

it('refuses one that only holds a small picture, or a photo cut into tiles', async () => {
  await expect(facts(nikon(1, small, sensor))).rejects.toThrow('This camera RAW photo has no finished picture inside, only what the sensor saw.');
  const tile = jpeg('tile.jpg', 1024, 1024);
  expect(await pictureIn(tiff('tiles.dng', [[0xc612, 1, 4, u8(1, 4, 0, 0)]], tile, tile, tile, tile, tile, tile))).toBeNull();
  expect(await pictureIn(nikon(1, small, large.subarray(0, 3000)))).toBeNull();
});

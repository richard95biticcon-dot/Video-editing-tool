import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { filmedAt } from './filmed';
import { probe } from './probe';
import { sniff } from './sniff';
import { beep, exifBlock, make, numbered, oriented, phonePhoto, tempDir, testFfmpeg } from './testing';

const dir = tempDir('filmed');
const at = (name: string) => join(dir, name);
/** What the library writes down about a file, on a computer in Madrid. */
async function filmed(path: string, name = 'clip.mp4') {
  const found = await sniff(path);
  const { clock } = await probe(testFfmpeg, path, found.type === 'still' ? found : undefined);
  return filmedAt(name, clock);
}

const { TZ } = process.env;
beforeAll(() => { process.env.TZ = 'Europe/Madrid'; });
afterAll(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });

describe('the name of a file', () => {
  it.each([
    ['VID_20261212_101500.mp4', '2026-12-12T10:15:00'],
    ['20261212_101500.mp4', '2026-12-12T10:15:00'],
    ['IMG_20261212_101500123_HDR.jpg', '2026-12-12T10:15:00'],
    ['DJI_20261212101500_0007_D.MP4', '2026-12-12T10:15:00'],
    ['WhatsApp Video 2026-12-12 at 10.15.00.mp4', '2026-12-12T10:15:00'],
    ['WhatsApp Image 2026-12-12 at 3.15.00 PM.jpeg', '2026-12-12T15:15:00'],
    ['WhatsApp Image 2026-12-12 at 12.15.00 AM.jpeg', '2026-12-12T00:15:00'],
    ['Screenshot 2026-12-12 at 3.15.00\u202fPM.png', '2026-12-12T15:15:00'],
    ['Bildschirmaufnahme 2026-12-12 um 10.15.00.mov', '2026-12-12T10:15:00'],
    ['VIDEO-2026-12-12-10-15-00.mp4', '2026-12-12T10:15:00'],
    ['signal-2026-12-12-101500.mp4', '2026-12-12T10:15:00'],
    ['WIN_20261212_10_15_00_Pro.mp4', '2026-12-12T10:15:00'],
    ['2026-12-12 10-15-00.mkv', '2026-12-12T10:15:00'],
    ['VID-20261212-WA0007.mp4', '2026-12-12'],
    ['Lisbon 2026-12-12.mov', '2026-12-12'],
  ])('%s tells %s', (name, told) => expect(filmedAt(name, undefined)).toBe(told));

  it.each(['GX010042.MP4', 'IMG_2049.MOV', 'Take 3 of 20.mov', '20269912_101500.mp4', '2026-02-30.mp4', 'order 4820261212333.png', 'sha920261212.png'])('%s tells nothing', (name) => expect(filmedAt(name, undefined)).toBeUndefined());

  it('knows that Pixel phones name their files after the time in Greenwich', () => expect(filmedAt('PXL_20260712_081500123.mp4', undefined)).toBe('2026-07-12T10:15:00'));
});

describe('films', () => {
  const film = (name: string, ...tags: string[]) => make(at(name), ...numbered(5), '-c:v', 'libx264', ...tags);

  it('go by the time an iPhone writes with its zone, whatever this computer\'s clock says', async () => {
    const path = film('phone.mov', '-movflags', 'use_metadata_tags', '-metadata', 'com.apple.quicktime.creationdate=2026-12-12T10:15:00+0900', '-metadata', 'creation_time=2026-12-12T01:15:00Z');
    expect(await filmed(path, 'IMG_2049.MOV')).toBe('2026-12-12T10:15:00');
  });

  it('go by the time in Greenwich, unless the name tells the one of the place', async () => {
    const path = film('other.mp4', '-metadata', 'creation_time=2026-12-12T09:15:40Z');
    expect(await filmed(path)).toBe('2026-12-12T10:15:40');
    expect(await filmed(path, 'VID_20261212_101500.mp4')).toBe('2026-12-12T10:15:00');
    expect(await filmed(path, 'VID-20261213-WA0007.mp4')).toBe('2026-12-12T10:15:40');
  });

  it('of cameras that write down their own clock are taken at their word', async () => {
    expect(await filmed(film('gopro.mp4', '-metadata', 'creation_time=2026-12-12T10:15:00Z', '-metadata:s:v', 'handler_name=GoPro AVC'), 'GX010042.MP4')).toBe('2026-12-12T10:15:00');
  });

  it('without a date have none', async () => expect(await filmed(film('plain.mp4'), 'plain.mp4')).toBeUndefined());

  it('and recordings of a recorder, which writes day and time apart', async () => {
    const path = make(at('zoom.wav'), ...beep(0, 1), '-write_bext', '1', '-metadata', 'origination_date=2026-12-12', '-metadata', 'origination_time=10:15:00');
    expect(await filmed(path, 'ZOOM0001.WAV')).toBe('2026-12-12T10:15:00');
  });
});

describe('photos', () => {
  it('carry the clock of the camera', async () => {
    const plain = make(at('plain.jpg'), ...numbered(1), '-frames:v', '1');
    expect(await filmed(oriented(plain, at('dated.jpg'), 6, '2026:12:12 10:15:00'), 'DSC_0042.JPG')).toBe('2026-12-12T10:15:00');
    expect(await filmed(oriented(plain, at('unset.jpg'), 1, '0000:00:00 00:00:00'), 'DSC_0042.JPG')).toBeUndefined();
    expect(await filmed(oriented(plain, at('turned.jpg'), 6), 'DSC_0042.JPG')).toBeUndefined();
  });

  it('from an iPhone too', async () => {
    const shape = { cols: 1, rows: 1, width: 120, height: 100, colours: ['0xc80000'] };
    expect(await filmed(phonePhoto(at('dated.heic'), { ...shape, exif: exifBlock(1, '2026:12:12 10:15:00') }), 'IMG_2050.HEIC')).toBe('2026-12-12T10:15:00');
    expect(await filmed(phonePhoto(at('broken.heic'), { ...shape, exif: Buffer.from('MM\0*\xff\xff\xff\xff', 'latin1') }), 'IMG_2050.HEIC')).toBeUndefined();
    expect(await filmed(phonePhoto(at('without.heic'), shape), 'IMG_2050.HEIC')).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { overlap, titleSize, upright } from './boxes';
import { makeAsset, makeClip } from './defaults';
import type { Box, Size } from './layout';
import { STILL } from './motion';
import { photoFit, samePicture, withoutTwins, wordsOver, type WordRoom } from './photos';
import { pictureOnCanvas, spotOnCanvas } from './picture';
import { DEFAULT_TEXT_STYLE, mergeStyle } from './textStyles';
import type { Asset, TextContent } from './types';

const TALL = { width: 1080, height: 1920 }, FEED = { width: 1080, height: 1350 }, WIDE = { width: 1920, height: 1080 };
/** A burning candle with a label on a table, lights far behind it. Measured on a real photo. */
const candle = { x: 0.417, y: 0.35, width: 0.238, height: 0.544 };
const table = makeAsset({ kind: 'image', name: 'table.jpg', width: 3000, height: 2000, tones: { colors: '', busy: ['11000000', '01021111', '10112111', '20144102', '11155102', '00072100', '00055100', '00000000'].join(''), main: candle } });
const person = (y: number) => makeAsset({ kind: 'image', name: 'Priya.jpg', width: 3000, height: 2000, faces: { interval: 1, samples: [[{ x: 0.7, y, w: 0.12, h: 0.24 }]] } });
const title: TextContent = { text: '4.9 out of 5, 212 reviews', width: 0.86, style: mergeStyle(DEFAULT_TEXT_STYLE, { font: 'Inter', size: 89, lineHeight: 1.05, box: { mode: 'none' } }) };
const room: WordRoom = { left: 0.06, right: 0.94, top: 0.1, bottom: 0.72, wish: -0.24 };

it('tells a smaller copy of a photo from another photo', () => {
  const photo = (width: number, height: number, colors: string) => ({ width, height, tones: { colors, busy: '' } });
  const large = photo(3000, 2000, 'b4682af6f1e6343f32------'.repeat(16));
  expect(samePicture(large, photo(1200, 800, 'b5682bf5f1e6343e32------'.repeat(16)))).toBe(true);
  expect(samePicture(large, photo(1200, 1200, large.tones.colors))).toBe(false);
  expect(samePicture(large, photo(1200, 800, '2a68b4f6f1e6343f32------'.repeat(16)))).toBe(false);
  expect(samePicture(large, photo(1200, 800, 'b4682af6f1e6343f32343f32'.repeat(16)))).toBe(false);
  expect(samePicture({ ...large, tones: undefined }, { ...large, tones: undefined })).toBe(false);

  const [small, other] = [photo(1200, 800, 'b5682bf5f1e6343e32------'.repeat(16)), photo(1200, 800, '2a68b4f6f1e6343f32------'.repeat(16))];
  expect(withoutTwins([small, other, large])).toEqual([large, other]);
  expect(withoutTwins([large, small, large])).toEqual([large]);
});

function laid(asset: Asset, frame: Size, look = asset.tones?.main) {
  const { x, y } = photoFit(asset, frame, 0)!;
  const photo = makeClip('image', { id: 'photo', start: 0, duration: 60, fit: 'cover' });
  Object.assign(photo.transform, { x, y });
  const map = pictureOnCanvas({ clip: photo, motion: STILL, sourceTime: 0 }, asset, frame);
  const seen: Box | undefined = look && upright(spotOnCanvas(map, { x: look.x + look.width / 2, y: look.y + look.height / 2, width: look.width, height: look.height, turn: 0 }));
  const words = (text = title, wish = room) => {
    const seat = wordsOver(photo, asset, text, frame, wish);
    return { ...seat, box: { cx: (0.5 + seat.x) * frame.width, cy: (0.5 + seat.y) * frame.height, ...titleSize({ text: { ...text, width: seat.width } }, frame), rotation: 0 } };
  };
  return { seen: seen!, words };
}

describe('photos that fill the frame', () => {
  it('are shown around what they mainly show', () => {
    for (const frame of [TALL, FEED]) expect(laid(table, frame).seen.cx / frame.width).toBeCloseTo(0.5, 2);
    // A frame of nearly their own shape cuts little, and the camera takes turns.
    expect([0, 1, 2, 3].map((i) => photoFit(table, WIDE, i)!.motion)).toEqual(['push-in', 'pan-right', 'pull-out', 'pan-left']);
    expect([0, 1].map((i) => photoFit(table, TALL, i)!.motion)).toEqual(['push-in', 'pull-out']);
  });

  it('are glided over when they show something wider than the frame', () => {
    const row = { ...table, tones: { ...table.tones!, main: { x: 0.1, y: 0.3, width: 0.8, height: 0.4 } } };
    expect([0, 1].map((i) => photoFit(row, TALL, i)!.motion)).toEqual(['pan-right', 'pan-left']);
  });

  it('are shown whole where nobody knows what would be cut off, where they are too small, and where they are too tall', () => {
    expect(photoFit({ ...table, tones: undefined }, TALL, 0)).toBeNull();
    expect(photoFit({ ...table, tones: undefined }, WIDE, 0)).not.toBeNull();
    expect(photoFit({ ...table, width: 900, height: 600 }, TALL, 0)).toBeNull();
    expect(photoFit({ ...table, width: 1600, height: 2000 }, WIDE, 0)).toBeNull();
  });
});

describe('words over a photo', () => {
  it('stand beside what it shows in a wide frame, as large as they were', () => {
    const { seen, words } = laid(table, WIDE);
    const { box, x, width } = words();
    expect(overlap(box, seen)).toBe(0);
    expect(Math.abs(x)).toBeGreaterThan(0.15);
    expect(width).toBeLessThan(title.width);
    // The longer they are, the less a column has room for them.
    expect(words({ ...title, text: 'Hand poured in Leeds by two people who only ever make sixty of them at a time, and sign every one' }).x).toBe(0);
  });

  it('stand above it in any other frame', () => {
    for (const frame of [TALL, FEED]) {
      const { seen, words } = laid(table, frame);
      const { box, x, width } = words();
      expect([x, width]).toEqual([0, title.width]);
      // With some air between them.
      expect(seen.cy - seen.height / 2 - box.cy - box.height / 2).toBeGreaterThan(30);
    }
  });

  it('leave a face free, and stay where they were wanted when nothing is known', () => {
    for (const [asset, frame] of [[person(0.3), TALL], [person(0.3), FEED], [person(0.45), WIDE]] as const) {
      const [face] = asset.faces!.samples[0]!;
      const { seen, words } = laid(asset, frame, { x: face!.x - 0.06, y: face!.y - 0.12, width: 0.12, height: 0.24 });
      expect(overlap(words().box, seen)).toBe(0);
    }
    expect(laid({ ...table, tones: undefined }, WIDE).words()).toMatchObject({ x: 0, y: -0.24, width: 0.86 });
  });
});

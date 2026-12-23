import { expect, it } from 'vitest';
import { lineWidth, overlap, roughBox, upright } from './boxes';
import { Editor } from './commands/testing';

const box = (cx: number, cy: number, width: number, height: number, rotation = 0) => ({ cx, cy, width, height, rotation });

it('says how much of the smaller box is covered', () => {
  expect(overlap(box(0, 0, 100, 100), box(200, 0, 100, 100))).toBe(0);
  expect(overlap(box(0, 0, 100, 100), box(100, 0, 100, 100))).toBe(0);
  expect(overlap(box(0, 0, 100, 100), box(50, 0, 100, 100))).toBeCloseTo(0.5);
  expect(overlap(box(0, 0, 1000, 1000), box(10, 10, 20, 20))).toBe(1);
});

it('gives a turned box the room it takes upright', () => {
  expect(upright(box(5, 6, 100, 20, 90))).toMatchObject({ cx: 5, cy: 6, width: expect.closeTo(20), height: expect.closeTo(100) });
  expect(upright(box(0, 0, -100, 100, 45)).width).toBeCloseTo(141.4, 1);
});

it('takes narrow letters for narrow and wide ones for wide', () => {
  // What a browser measures in Montserrat Bold, at a size of 1.
  const measured = { 'Knives for people who cook': 14.5, 'Your brand': 5.76, 'halden.example': 8.37, 'SAVE 30% TODAY': 9.14, illicit: 2.53, women: 3.95, 'Three things that changed': 13.99 };
  for (const [line, width] of Object.entries(measured)) expect(Math.abs(lineWidth(line, 1) / width - 1), line).toBeLessThan(0.06);
});

it('knows about where a title, a graphic, a shape and a picture stand', () => {
  const e = new Editor();
  const at = (id: string) => roughBox(e.project, e.seq, e.clip(id))!;
  const title = at(e.run('add_text', { text: 'Two words', at: 0, y: -0.2 }).clipId);
  expect(title.cy).toBeCloseTo(e.seq.height * 0.3);
  expect(title.width).toBeGreaterThan(title.height);
  const shape = at(e.run('add_shape', { shape: 'rect', at: 0, width: 0.5, height: 0.1, x: 0.1 }).clipId);
  expect(shape).toMatchObject({ width: e.seq.width / 2, height: e.seq.height / 10, cx: expect.closeTo(e.seq.width * 0.6) });
  const sticker = at(e.run('add_sticker', { sticker: 'heart', at: 0, width: 0.2 }).clipId);
  expect(sticker.width).toBeCloseTo(e.seq.width * 0.2);
});

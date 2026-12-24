import { expect, it } from 'vitest';
import { groundUnder, hides, letterWidth, lineWidth, overlap, roughBox, sizeInRoom, titleSize, upright, wordsFit } from './boxes';
import { Editor } from './commands/testing';
import { DEFAULT_TEXT_STYLE } from './textStyles';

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

it('breaks a name without spaces between its words, as it is drawn', () => {
  const title = (text: string, size: number, font = 'Montserrat') => ({ text, width: 0.8, room: { size, height: 0.3 }, style: { ...DEFAULT_TEXT_STYLE, font, size } });
  const frame = { width: 1080, height: 1920 };
  const pan = title('哈尔登不粘煎锅二十八厘米适用于电磁炉燃气灶和陶瓷炉', 92);
  expect(wordsFit(pan, frame)).toBe(true);
  expect(sizeInRoom(pan, frame)).toBe(92);
  // The letters come from a font of the computer, so a narrow font makes them no narrower. Eight of them go on a line.
  for (const font of ['Montserrat', 'Bebas Neue']) expect(Math.round(titleSize({ text: { ...pan, style: { ...pan.style, font } } }, frame).height / (92 * pan.style.lineHeight)), font).toBe(4);
});

it('takes narrow letters for narrow and wide ones for wide', () => {
  // What a browser measures in Montserrat Bold, at a size of 1.
  const measured = { 'Knives for people who cook': 14.5, 'Your brand': 5.76, 'halden.example': 8.37, 'SAVE 30% TODAY': 9.14, illicit: 2.53, women: 3.95, 'Three things that changed': 13.99 };
  for (const [line, width] of Object.entries(measured)) expect(Math.abs(lineWidth(line, 1) / width - 1), line).toBeLessThan(0.06);
});

it('knows how much room a letter of running text takes in every font', () => {
  // What a browser measures on average in a few sentences, at a size of 1: small letters, and the same in capitals.
  const measured: Record<string, [small: number, capital: number]> = {
    Inter: [0.489, 0.592], Montserrat: [0.545, 0.642], Poppins: [0.51, 0.573], Roboto: [0.447, 0.551], 'Space Grotesk': [0.484, 0.537], Anton: [0.401, 0.409], 'Bebas Neue': [0.337, 0.337], 'Archivo Black': [0.545, 0.666],
    Oswald: [0.405, 0.468], Bangers: [0.365, 0.364], 'Luckiest Guy': [0.501, 0.495], 'Permanent Marker': [0.497, 0.588], Caveat: [0.341, 0.454], 'Playfair Display': [0.458, 0.594], 'DM Serif Display': [0.439, 0.522], 'JetBrains Mono': [0.6, 0.6],
  };
  for (const [font, widths] of Object.entries(measured)) {
    widths.forEach((width, i) => {
      const off = letterWidth({ font, uppercase: i === 1, tracking: 0 }) / width;
      expect(off, `${font} ${i ? 'capitals' : 'small'}`).toBeGreaterThan(0.98);
      expect(off, `${font} ${i ? 'capitals' : 'small'}`).toBeLessThan(1.1);
    });
  }
  expect(letterWidth({ font: 'Anton', uppercase: true, tracking: 20 })).toBeCloseTo(letterWidth({ font: 'Anton', uppercase: true, tracking: 0 }) + 0.02);
  expect(letterWidth({ font: 'A font of their own', uppercase: true, tracking: 0 })).toBeCloseTo(0.68);
});

it('takes capitals for as wide as they are, also in fonts where they are no wider than small letters', () => {
  const measured = { Anton: [8.49, 5.05], 'Bebas Neue': [7.08, 4.2], Bangers: [7.41, 4.43], 'Luckiest Guy': [10.44, 6.11], Poppins: [11.87, 7.31], 'JetBrains Mono': [12.6, 7.2], 'Archivo Black': [14.01, 8.19] };
  const canvas = { width: 1080, height: 1920 };
  for (const [font, widths] of Object.entries(measured)) {
    ['Nine people, one oven', 'Black Friday'].forEach((text, i) => {
      const style = { ...DEFAULT_TEXT_STYLE, font, size: 50, tracking: 0, uppercase: true, box: { ...DEFAULT_TEXT_STYLE.box, mode: 'none' as const } };
      expect(Math.abs(titleSize({ text: { text, width: 1, style } }, canvas).width / (widths[i]! * 50) - 1), `${text} in ${font}`).toBeLessThan(0.08);
    });
  }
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

it('sets words smaller until they fit the room they were given', () => {
  const canvas = { width: 1080, height: 1920 };
  const letters = { ...DEFAULT_TEXT_STYLE, font: 'Inter', size: 90, tracking: 0, lineHeight: 1.1 };
  const sized = (words: string, height: number) => {
    const text = { text: words, width: 0.5, style: letters, room: { size: 90, height } };
    const size = sizeInRoom(text, canvas);
    return { size, height: titleSize({ text: { ...text, style: { ...letters, size } } }, canvas).height / 1920 };
  };
  expect(sized('Short', 0.2).size).toBe(90);
  const long = sized('A good deal more than fits into so small a room at that size', 0.1);
  expect(long.size).toBeLessThan(60);
  expect(long.height).toBeLessThanOrEqual(0.1);
  // A word is never cut in two to stay large.
  expect(sized('Unternehmensberatung', 0.5).size).toBeLessThan(60);
  expect(sizeInRoom({ text: 'No room given', width: 0.1, style: letters }, canvas)).toBe(90);
});

it('knows the plain colour that words lie on', () => {
  const e = new Editor();
  const words = (y: number) => e.run('add_text', { text: 'Two words', at: 0, y, style: { size: 40 } }).clipId;
  const under = (id: string) => groundUnder(e.project, e.seq, e.clip(id), e.seq.tracks.find((t) => t.clips.some((c) => c.id === id))!);
  e.run('add_shape', { shape: 'rect', at: 0, y: 0.2, width: 0.9, height: 0.2, fill: '#223344' });
  e.run('add_shape', { shape: 'line', at: 0, y: 0.2, width: 0.9, fill: '#ff0000' });
  expect(under(words(0.2))).toBe('#223344');
  // Half on it, or on the film.
  expect(under(words(0.1))).toBeUndefined();
  expect(under(words(-0.3))).toBeUndefined();
});

it('tells what hides the things below it from what one can look past', () => {
  const e = new Editor();
  const hidden = (id: string) => hides(e.clip(id), e.project.assets);
  const shape = (fields: object) => e.run('add_shape', { shape: 'rect', at: 0, width: 0.5, height: 0.2, fill: '#223344', ...fields }).clipId;
  expect(hidden(shape({}))).toBe(true);
  expect(hidden(shape({ fill: '#22334455' }))).toBe(false);
  expect(hidden(shape({ shape: 'line' }))).toBe(false);
  expect(hidden(e.run('add_text', { text: 'Bare', at: 0, style: { box: { mode: 'none' } } }).clipId)).toBe(false);
  expect(hidden(e.run('add_text', { text: 'On a label', at: 0, style: { box: { mode: 'block', color: '#111111' } } }).clipId)).toBe(true);
  expect(hidden(e.run('add_card', { template: 'number', at: 0, fields: { background: '#00000000' } }).clipId)).toBe(false);
  expect(hidden(e.run('add_card', { template: 'comment', at: 0, fields: { text: 'Hello' } }).clipId)).toBe(true);
});

it('gives a word that grows the width it needs, before it is cut in two', () => {
  const e = new Editor();
  e.run('set_sequence', { aspect: '16:9' });
  const { clipId } = e.run('add_text', { text: 'HALDEN', at: 0, preset: 'headline' });
  const { width } = e.clip(clipId).text!;
  expect(wordsFit(e.clip(clipId).text!, e.seq)).toBe(true);
  e.run('set_text', { clipIds: [clipId], style: { size: 400, weight: 900 } });
  expect(e.clip(clipId).text!.width).toBeGreaterThan(width);
  expect(wordsFit(e.clip(clipId).text!, e.seq)).toBe(true);
  // It never gets wider than the frame, and a width that somebody asked for holds.
  e.run('set_text', { clipIds: [clipId], style: { size: 700 } });
  expect(e.clip(clipId).text!.width).toBe(1);
  e.run('set_text', { clipIds: [clipId], width: 0.4 });
  expect(e.clip(clipId).text!.width).toBe(0.4);
  expect(e.clip(e.run('add_text', { text: 'HALDEN', at: 4, style: { size: 400, weight: 900 } }).clipId).text!.width).toBeGreaterThan(width);
});

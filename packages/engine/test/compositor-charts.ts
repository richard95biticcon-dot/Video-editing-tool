/** Charts: how they look, that they build themselves up, and that what stands on them at the end is what was written. */
import { cardFields, cardSize, cardTemplate, cardWidth, givenBy, makeProject, startValues, type CardValue, type Clip, type Project } from '@cutroom/core';
import type { PictureSource } from '../src/contract';
import { loadFonts } from '../src/gl';
import { layoutCard } from '../src/raster/cards';
import { clip, contactSheet, draw, Library, photo, scene, type Pixels, type Scene } from './compositor-kit';
import { assert, near, shot, test } from './harness';

const library = new Library();
await document.fonts.load('700 20px "Inter Variable"');
library.add('day', photo(1080, 1920));
library.add('wide', photo(1920, 1080));
const source: PictureSource = { picture: library.picture, lut: library.lut };

const BRANDS: Record<string, Partial<Project['brand']>> = {
  none: {},
  warm: { colors: ['#2b1d16', '#fff4e6', '#d9480f'], headingFont: 'Poppins', bodyFont: 'Poppins', name: 'Morning Mug' },
  blue: { colors: ['#101828', '#ffffff', '#2563eb'], headingFont: 'Montserrat', bodyFont: 'Inter', name: 'Halden' },
};

function chart(template: string, fields: Record<string, CardValue> = {}, brand = 'none', frame = { width: 1080, height: 1080 }): Clip {
  const { brand: empty, ad } = makeProject('x', 'edit');
  const made = cardTemplate(template)!;
  return clip('card', {
    duration: 300, card: { template, fields: { ...startValues(made.fields, givenBy({ brand: { ...empty, ...BRANDS[brand] }, ad })), ...fields }, width: cardWidth(made, frame) },
    shadow: { enabled: true, color: '#00000055', blur: 44, x: 0, y: 16 },
  });
}

async function picture(s: Scene, width: number, height: number, frame: number): Promise<Pixels> {
  await loadFonts(s.project, s.seq.id);
  return draw(s, source, width, height, frame);
}
const on = (made: Clip, assetId = 'day'): Scene => scene([clip('image', { assetId, fit: 'cover', duration: 300 }), made], library.assets);
const sheetOf = async (name: string, cells: [string, Clip, number?][], columns: number) => {
  const drawn = [];
  for (const [label, made, frame = 200] of cells) drawn.push({ name: label, image: (await picture(on(made), 1080, 1080, frame)).canvas() });
  await shot(name, contactSheet(drawn, columns, 480));
};

const SURVEY = 'Own survey of 214 customers, March 2026';
const EXAMPLES: Record<string, Record<string, CardValue>> = {
  number: { label: 'We shipped', value: '12,480', text: 'mugs in the first year', note: 'Orders from May 2025 to April 2026' },
  bars: { title: 'What made them buy it?', data: '* It does not leak 62%\nIt keeps coffee hot 48%\nThe colours 21%\nThe price 9%', note: SURVEY },
  line: { title: 'Mugs sold each month', data: 'Jan 120\nFeb 180\nMar 160\n* Apr 310\nMay 420\nJun 640', note: 'Our own shop' },
  ring: { title: '', data: 'would buy it again 3 out of 4', note: SURVEY },
};

for (const brand of Object.keys(BRANDS)) test(`contact sheet: every chart, brand ${brand}`, () => sheetOf(`c-charts-${brand}.png`, Object.entries(EXAMPLES).map(([id, fields]) => [id, chart(id, fields, brand)]), 4));

test('contact sheet: what a new one starts with', () => sheetOf('c-charts-blank.png', Object.keys(EXAMPLES).map((id) => [id, chart(id)]), 4));

test('contact sheet: other numbers', () => sheetOf('c-charts-more.png', [
  ['upright', chart('bars', { look: 'upright', title: 'Orders by month', data: 'Jan 120\nFeb 180\nMar 160\nApr 310\nMay 420\n* Jun 640' })],
  ['upright, many', chart('bars', { look: 'upright', title: '', data: 'Jan 120\nFeb 180\nMar 160\nApr 310\nMay 420\nJun 640\nJul 610\nAug 590\nSep 700\nOct 820\nNov 1,340\nDec 1,710' })],
  ['less than nothing', chart('bars', { title: 'Change since last year', data: 'Returns -38%\nComplaints -12%\n* Orders +64%' })],
  ['upright, less than nothing', chart('bars', { look: 'upright', title: 'Change since last year', data: 'Returns -38%\nComplaints -12%\n* Orders +64%' })],
  ['time, all of them', chart('bars', { title: 'How long it takes', data: 'By hand 3 hours\nWith us 20 minutes' })],
  ['long names', chart('bars', { title: 'Which of these things would you miss the most if your mug were gone tomorrow morning?', data: '* The way the lid closes with one hand while the other one holds a child 62%\nThat it fits under every coffee machine I have ever owned 48%\nNothing 3%' })],
  ['three lines', chart('line', { title: 'Weekly orders', data: 'Week\t*With ads\tWithout\tLast year\n1\t12\t11\t9\n2\t18\t12\t10\n3\t31\t12\t9\n4\t44\t13\t11' })],
  ['many points', chart('line', { title: '', data: Array.from({ length: 24 }, (_, i) => `Week ${i + 1} ${Math.round(80 + 30 * Math.sin(i / 2) + i * 6)}`).join('\n') })],
  ['falling, not from zero', chart('line', { title: 'Weight', data: 'January 82.4 kg\n* March 81.0 kg\nMay 78.9 kg\nJuly 77.5 kg', zero: false })],
  ['uneven upright, many', chart('bars', { look: 'upright', title: 'Visits by hour', data: Array.from({ length: 14 }, (_, i) => `${i + 8}h ${Math.round(900 + 800 * Math.sin(i * 1.3))}${i === 9 ? ' *' : ''}`).join('\n') })],
  ['five parts', chart('ring', { title: 'What people ask about', data: 'Delivery times 31%\nThe lid 24%\nWashing 19%\nColours 15%\nThe rest 11%' }, 'blue')],
  ['a gap', chart('line', { title: 'Orders', data: 'Month\tOrders\nJan\t120\nFeb\t180\nMar\t\nApr\t310\nMay\t290' })],
  ['parts', chart('ring', { title: 'Where the money goes', data: 'Materials 42%\nWork 28%\nShipping 18%\nTaxes 12%' })],
  ['one of the parts', chart('ring', { title: 'Where the money goes', data: 'Materials 42%\n* Work 28%\nShipping 18%\nTaxes 12%' })],
  ['shares of less than a whole', chart('ring', { title: 'Who drinks it when', data: '* Morning 1,240\nAfternoon 610\nEvening 180', note: SURVEY })],
  ['a share', chart('ring', { title: 'Of 214 people we asked', data: 'of our customers come back within a month 73%' })],
  ['money', chart('number', { value: '€1,234.50', text: 'saved in a year', label: '' })],
  ['time', chart('number', { value: '3 minutes', label: 'It takes', text: 'to clean' })],
], 4));

test('contact sheet: how they build themselves up', async () => {
  const cells: [string, Clip, number][] = [];
  for (const [id, fields] of Object.entries({ ...EXAMPLES, ring: { title: 'Where the money goes', data: 'Materials 42%\n* Work 28%\nShipping 18%\nTaxes 12%' } })) for (const frame of [6, 18, 28, 38, 60]) cells.push([`${id} at ${frame}`, chart(id, fields), frame]);
  await sheetOf('c-charts-moving.png', cells, 5);
});

test('contact sheet: wide, with one half of the frame', async () => {
  const cells = [];
  for (const [id, fields] of Object.entries(EXAMPLES)) cells.push({ name: id, image: (await picture(on(chart(id, fields, 'blue', { width: 1920, height: 1080 }), 'wide'), 1920, 1080, 200)).canvas() });
  await shot('c-charts-wide.png', contactSheet(cells, 2, 800));
});

test('the guess at the size of a chart is close to the real one', () => {
  for (const [id, fields] of Object.entries(EXAMPLES)) {
    const { card } = chart(id, fields);
    const plan = layoutCard(card!, card!.width * 1080, 1920)!;
    const guess = cardSize(card!, { width: 1080, height: 1920 });
    near(guess.height, plan.height, plan.height * 0.12, `height of ${id}`);
  }
});

test('a bar is as long as its number says', async () => {
  const { card } = chart('bars', { title: '', data: 'A 100\nB 50\nC 25', accent: '#ff0000', background: '#ffffff', ink: '#000000' });
  const plan = layoutCard(card!, 860, 1920)!;
  const made = clip('card', { duration: 300, card: card! });
  const pixels = await picture(scene([made], library.assets), 1080, 1920, 200);
  const top = 960 - plan.height / 2;
  const red = (y: number): number => { let n = 0; for (let x = 0; x < 1080; x++) { const [r, g] = pixels.at(x, y); if (r > 200 && g < 60) n++; } return n; };
  // The corners at the end of a bar are round, so what counts is the longest line in it.
  const lengths: number[] = [];
  for (let [y, inside] = [Math.ceil(top), false]; y < top + plan.height; y++) {
    const n = red(y);
    if (n > 20) lengths[inside ? lengths.length - 1 : lengths.length] = Math.max(n, inside ? lengths.at(-1)! : 0);
    inside = n > 20;
  }
  const [a, b, c] = lengths as [number, number, number];
  near(b / a, 0.5, 0.02, 'half as much');
  near(c / a, 0.25, 0.02, 'a quarter');
});

test('without a number there is nothing but its title, and nothing breaks', () => {
  for (const id of ['bars', 'line', 'ring', 'number']) {
    for (const fields of [{ data: '', value: '' }, { data: 'no numbers here' }, { data: 'one 5' }, { data: 'a\tb\nc\td' }, { data: 'zero 0\nnothing 0' }, { look: 'upright', data: '' }] as Record<string, CardValue>[]) {
      const { card } = chart(id, fields);
      const plan = layoutCard(card!, 800, 1920);
      assert(plan !== null && Number.isFinite(plan.height) && plan.height > 0, `${id} with ${JSON.stringify(fields)}`);
      plan!.at(0.5, () => []);
      assert(cardFields(card!) !== null, 'its fields');
    }
  }
});

import { readCells } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { pastedSheet, readSheet } from '../lib/table';
import { asAddress, elsewhere } from './leads';
import { keptWords, likeFirst, naming, newRows, patternOf, pausedFor, retagged, tooLong, type How, type NewAd } from './pattern';

const META = [
  ['Campaign ID', 'Campaign Name', 'Campaign Status', 'Ad Set ID', 'Ad Set Run Status', 'Ad Set Name', 'Ad Set Daily Budget', 'Ad ID', 'Ad Status', 'Preview Link', 'Ad Name', 'Title', 'Body', 'Link', 'URL Tags', 'Video Thumbnail URL', 'Video ID', 'Video File Name', 'Call to Action'],
  ['cg:1', 'Bottles', 'ACTIVE', 'c:2', 'ACTIVE', 'Women 25-44', '25', 'a:3', 'ACTIVE', 'https://fb.me/x', 'Halden H1', 'Cold for 24 hours', 'Is your water warm by lunch?', 'https://halden.example', 'utm_content=halden+h1', 'https://cdn/x.jpg', 'v:4', 'halden h1.mp4', 'SHOP_NOW'],
];
const HOW: How = { into: 'same', campaign: 'New campaign', group: 'New set', paused: true, link: '' };
const AD: NewAd = { name: 'Halden H2 · 9:16', video: 'Halden H2 9x16.mp4', title: 'Fits every bag', text: 'Carry it anywhere.' };
/** A new row as the account reads it, by the names of the columns. */
const filled = (rows: string[][], how: Partial<How> = {}, ad: Partial<NewAd> = {}) => {
  const pattern = patternOf(rows);
  const like = likeFirst(pattern, rows);
  const [cells] = newRows(pattern, like === null ? null : rows[like]!, { ...HOW, ...how }, [{ ...AD, ...ad }]);
  return Object.fromEntries(pattern.columns.map((name, i) => [name, cells!.get(i) ?? (like === null ? '' : rows[like]![i])]));
};

describe('the sheet of an account', () => {
  it('knows its columns by the names Meta gives them, and what belongs to the old ad alone', () => {
    const { columns, parts, own, place, group, keep, ads } = patternOf(META);
    expect(Object.fromEntries(Object.entries(parts).map(([part, at]) => [part, columns[at!]]))).toEqual({ name: 'Ad Name', video: 'Video File Name', title: 'Title', text: 'Body', link: 'Link' });
    expect(own.map((i) => columns[i])).toEqual(['Ad ID', 'Preview Link', 'Video Thumbnail URL', 'Video ID']);
    expect([place, group.word, keep, ads]).toEqual(['facebook', 'ad set', 1, [1]]);
  });

  it('keeps the row of a blank template that explains the columns', () => {
    const rows = [
      ['Campaign name', 'Ad group ID', 'Ad group name', 'Ad name', 'Video name', 'Text', 'URL'],
      ['Required. The name of the campaign', 'Leave empty to create one', 'Required. Up to 512 characters', 'Required. Up to 512 characters', 'Exactly as in your creative assets', 'Between 1 and 100 characters', 'Where people land after a click'],
      ['Bottles', '', 'Women', 'Old', 'old', 'Buy it', ''],
    ];
    expect(patternOf(rows)).toMatchObject({ keep: 2, ads: [2], place: 'tiktok', group: { word: 'ad group' } });
    expect(patternOf(rows.slice(0, 2))).toMatchObject({ keep: 2, ads: [] });
    // Its videos are listed without their endings, and it says nothing about where people land.
    expect(filled(rows, { link: 'https://shop.example' })).toMatchObject({ 'Video name': 'Halden H2 9x16', URL: 'https://shop.example' });
    expect(filled(rows.slice(0, 2))).toMatchObject({ 'Campaign name': '', 'Ad name': 'Halden H2 · 9:16', 'Video name': 'Halden H2 9x16.mp4', Text: 'Carry it anywhere.' });
  });

  it('finds the names of the columns below a line about the template', () => {
    expect(patternOf([['Do not change the first rows'], ...META])).toMatchObject({ keep: 2, ads: [2] });
  });

  it('says so when it is the table with the results, or no table of ads at all', () => {
    expect(() => patternOf([['Ad name', 'Amount spent', 'Impressions', 'Results'], ['H1', '5', '900', '2']])).toThrow('the table with the results');
    expect(() => patternOf([['Product', 'Price'], ['Pan', '59']])).toThrow('None of its columns');
  });
});

describe('a new row', () => {
  it('has the campaign, budget and button of the pattern, and its own name, texts and video', () => {
    expect(filled(META)).toEqual({
      'Campaign ID': 'cg:1', 'Campaign Name': 'Bottles', 'Campaign Status': 'ACTIVE', 'Ad Set ID': 'c:2', 'Ad Set Run Status': 'ACTIVE', 'Ad Set Name': 'Women 25-44', 'Ad Set Daily Budget': '25',
      'Ad ID': '', 'Ad Status': 'PAUSED', 'Preview Link': '', 'Ad Name': 'Halden H2 · 9:16', Title: 'Fits every bag', Body: 'Carry it anywhere.', Link: 'https://halden.example', 'URL Tags': 'utm_content=halden+h2+%C2%B7+9%3A16',
      'Video Thumbnail URL': '', 'Video ID': '', 'Video File Name': 'Halden H2 9x16.mp4', 'Call to Action': 'SHOP_NOW',
    });
  });

  it('goes into something new only when that is wanted, under a name of its own', () => {
    expect(filled(META, { into: 'group' })).toMatchObject({ 'Campaign ID': 'cg:1', 'Campaign Name': 'Bottles', 'Ad Set ID': '', 'Ad Set Name': 'New set' });
    expect(filled(META, { into: 'campaign' })).toMatchObject({ 'Campaign ID': '', 'Campaign Name': 'New campaign', 'Ad Set ID': '', 'Ad Set Name': 'New set' });
  });

  it('keeps the text of the pattern when the ad has none, and runs at once only when that is wanted', () => {
    expect(filled(META, { paused: false }, { title: '', text: '' })).toMatchObject({ Title: 'Cold for 24 hours', Body: 'Is your water warm by lunch?', 'Ad Status': 'ACTIVE' });
  });

  it('is made like an ad with a video when there is one', () => {
    const picture = META[1]!.map((cell, i) => (META[0]![i] === 'Video File Name' ? '' : cell));
    expect(likeFirst(patternOf([META[0]!, picture, META[1]!]), [META[0]!, picture, META[1]!])).toBe(2);
    expect(likeFirst(patternOf([META[0]!, picture]), [META[0]!, picture])).toBe(1);
    expect(likeFirst(patternOf([META[0]!]), [META[0]!])).toBe(null);
  });

  it('leads where it should, with the name of that website below the picture and its visits counted', () => {
    const shown = [[...META[0]!, 'Display Link', 'Link Description'], [...META[1]!, 'www.halden.example', 'Free returns']];
    expect(filled(shown)).toMatchObject({ Link: 'https://halden.example', 'Display Link': 'www.halden.example' });
    expect(filled(shown, { link: 'https://brisk.example/can?utm_content=halden-h1' })).toMatchObject({ Link: 'https://brisk.example/can?utm_content=halden-h2-%C2%B7-9%3A16', 'Display Link': 'brisk.example' });
    // Words of the old ad for which the new one has none.
    expect(keptWords(patternOf(shown), shown[1]!)).toEqual([{ column: 'Link Description', words: 'Free returns' }]);
    expect(keptWords(patternOf(META), META[1]!)).toEqual([]);
  });

  it('names what else holds the name of the old ad, and what is too long', () => {
    const tagged = (tags: string) => naming(patternOf(META), META[1]!.map((cell, i) => (META[0]![i] === 'URL Tags' ? tags : cell)));
    expect(['utm_content=halden+h1', 'c=Halden%20H1%209%3A16', 'x=halden_h1&y=100%'].map(tagged)).toEqual([1, 2, 3].map(() => ({ changed: ['URL Tags'], left: [] })));
    expect(tagged('utm_content=halden+h12')).toEqual({ changed: [], left: [] });
    // It may be the address of a page, or a note.
    expect(tagged('Halden H1, first round').left).toEqual(['URL Tags']);
    const place = { id: 'facebook', name: 'Meta ads', title: 10, most: 100, fields: { title: 'Headline', text: 'Primary text' } };
    expect(tooLong(AD, place)).toEqual(['Headline is 4 letters longer than the 10 there is room for']);
    expect(tooLong(AD, undefined)).toEqual([]);
  });

  it('counts the visits of the new ad under its own name, written as the old one was', () => {
    const now = (cell: string, name = 'Halden H2') => retagged(cell, 'Halden H1', name);
    expect(now('utm_source=fb&utm_content=Halden+H1&utm_term=x')).toBe('utm_source=fb&utm_content=Halden+H2&utm_term=x');
    expect(now('c=Halden%20H1%209%3A16')).toBe('c=Halden%20H2%209%3A16');
    expect(now('x=halden_h1&y=100%')).toBe('x=halden_h2&y=100%');
    expect(now('utm_content=Halden+H1', 'HAL_JAN_B_9x16_v2')).toBe('utm_content=HAL_JAN_B_9x16_v2');
    // The page that the ad leads to stays where it is.
    expect(now('https://halden.example/halden-h1?utm_content=halden-h1')).toBe('https://halden.example/halden-h1?utm_content=halden-h2');
    for (const other of ['https://halden.example/halden-h1', 'utm_content=halden+h12', 'utm_content={{ad.name}}', 'Halden H1', '']) expect(now(other)).toBeNull();
    expect(retagged('utm_content=Gr%C3%B6%C3%9Fe', 'Größe', 'Farbe')).toBe('utm_content=Farbe');
  });

  it('pauses in the letters of the account, and leaves words alone that it does not know', () => {
    expect(['ACTIVE', 'Active', 'enabled', 'Learning', '', undefined].map(pausedFor)).toEqual(['PAUSED', 'Paused', 'paused', null, null, null]);
  });
});

describe('where the copied ad leads', () => {
  const brisk = { product: '', website: 'brisk.example' };

  it('is said when it is another shop, or another page than the one of the product', () => {
    expect(elsewhere('https://halden.example/bottle?a=1', brisk)).toEqual({ from: 'halden.example/bottle', to: 'brisk.example', link: 'https://brisk.example/' });
    expect(elsewhere('https://brisk.example/bottle/', { ...brisk, product: 'https://www.brisk.example/can' })).toEqual({ from: 'brisk.example/bottle', to: 'brisk.example/can', link: 'https://www.brisk.example/can' });
    // Of a name that only ends alike nothing is right.
    expect(elsewhere('https://notbrisk.example', brisk)?.to).toBe('brisk.example');
  });

  it('is fine on any page when only the website is known, and when nothing is', () => {
    for (const right of ['https://brisk.example/bottle?x=1', 'http://shop.brisk.example', 'www.brisk.example/']) expect(elsewhere(right, brisk)).toBeNull();
    expect(elsewhere('https://www.brisk.example/can/?utm_source=fb', { product: 'brisk.example/can', website: '' })).toBeNull();
    expect([elsewhere('https://halden.example', { product: '', website: '' }), elsewhere('', brisk), elsewhere('{{link}} x', brisk)]).toEqual([null, null, null]);
  });

  it('keeps the tags that count visits, and gives an account whole addresses', () => {
    expect(elsewhere('https://halden.example/b?a=1&utm_source=fb&utm_content=H1', brisk)?.link).toBe('https://brisk.example/?utm_source=fb&utm_content=H1');
    expect(['brisk.example', 'https://brisk.example/can?x=1', ' ', ''].map(asAddress)).toEqual(['https://brisk.example/', 'https://brisk.example/can?x=1', '', '']);
  });
});

describe('the file that goes back', () => {
  const back = async (file: File) => {
    const sheet = await readSheet(file);
    const pattern = patternOf(sheet.rows);
    const blob = sheet.write(pattern.keep, pattern.ads[0]!, newRows(pattern, sheet.rows[pattern.ads[0]!]!, HOW, [AD, { ...AD, name: 'H3', title: '-20% today' }]));
    return new Uint8Array(await blob.arrayBuffer());
  };
  const tabbed = META.map((row) => row.join('\t')).join('\r\n');

  it('is written as it came: the same marks between the cells and the same letters', async () => {
    const wide = new Uint8Array(2 * tabbed.length + 2);
    wide.set([0xff, 0xfe]);
    [...tabbed].forEach((letter, i) => wide.set([letter.charCodeAt(0) & 255, letter.charCodeAt(0) >> 8], 2 * i + 2));
    const bytes = await back(new File([wide], 'export.csv'));
    expect([...bytes.slice(0, 6)]).toEqual([0xff, 0xfe, 0x43, 0, 0x61, 0]);
    const text = new TextDecoder('utf-16le').decode(bytes);
    expect(text.split('\r\n')[0]).toBe(META[0]!.join('\t'));
    expect(readCells(text)).toHaveLength(3);
    // Another program reads it, for which a space in front would be part of the headline.
    expect(readCells(text)[2]![11]).toBe('-20% today');
    expect(text).toContain('\t-20% today\t');
  });

  it('keeps a file without the mark of its letters without it, and gives old letters a new one', async () => {
    const [plainFile, old] = [await back(new File([tabbed.replaceAll('\t', ';')], 'a.csv')), await back(new File([new Uint8Array([...`${tabbed}\r\nK`].map((c) => c.charCodeAt(0)).concat(0xfc, 9, 0x68))], 'b.txt'))];
    expect(new TextDecoder().decode(plainFile).startsWith('Campaign ID;Campaign Name;')).toBe(true);
    expect([...plainFile.slice(0, 3)]).toEqual([0x43, 0x61, 0x6d]);
    expect([...old.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });

  it('takes pasted cells too, and more columns than the names have', () => {
    const { rows, write } = pastedSheet(tabbed);
    expect(rows).toEqual(META);
    expect(write(1, null, [new Map([[20, 'x']])]).size).toBeGreaterThan(200);
  });
});

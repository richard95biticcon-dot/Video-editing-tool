import { makeAsset } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { columnsSeen } from './seen';

const assets = Object.fromEntries(['front.jpg', 'kids.jpg', 'logo.png'].map((name) => [name, makeAsset({ id: name, kind: 'image', name, width: 800, height: 800 })]));
const table = {
  columns: ['Product', 'Size', 'Price', 'Line', 'Photo', 'Shop'],
  rows: [
    { Product: 'Halden 24', Size: '24', Price: '€39', Line: 'Stays hot for 24 hours', Photo: 'front.jpg', Shop: 'halden.example' },
    { Product: 'Halden Kids', Size: '12', Price: '€24', Line: 'Survives every school bag', Photo: 'kids', Shop: 'halden.example' },
  ],
};
const lines = (...texts: string[]) => texts.map((text, i) => ({ id: String(i), text }));
const seen = (texts: string[], pictures: string[] = [], given = table) => {
  const found = columnsSeen(lines(...texts), pictures, given, assets);
  return found && { row: found.row, texts: Object.fromEntries(found.texts), pictures: Object.fromEntries(found.pictures) };
};

describe('columns that a pattern shows already', () => {
  it('are found in its words and pictures, the longest value first', () => {
    expect(seen(['Halden 24', 'Only *€39* today', 'stays hot for 24 hours', 'halden.example'], ['front.jpg', 'logo.png'])).toEqual({
      row: 0, texts: { 0: '{Product}', 1: 'Only *{Price}* today', 2: '{Line}' }, pictures: { 'front.jpg': 'Photo' },
    });
  });

  it('come from the row that fits best, and a file may be named without its ending', () => {
    expect(seen(['Halden Kids', 'Only €24'], ['kids.jpg'])).toEqual({ row: 1, texts: { 0: '{Product}', 1: 'Only {Price}' }, pictures: { 'kids.jpg': 'Photo' } });
  });

  it('are not guessed from half a word, half a number or a bare one', () => {
    expect(seen(['24 reasons', 'Only €39.50', 'HALDEN 24', 'Haldens'])).toBeNull();
    expect(seen(['Something else'], ['logo.png'])).toBeNull();
    // A price without its currency in the table, as a CSV has it.
    const bare = { ...table, rows: table.rows.map((r) => ({ ...r, Price: r.Price.slice(1) })) };
    expect(seen(['Only €39', '39 people'], [], bare)?.texts).toEqual({ 0: 'Only €{Price}' });
  });

  it('are every place where a value stands', () => {
    expect(seen(['Halden 24. Get your Halden 24 now.'])?.texts).toEqual({ 0: '{Product}. Get your {Product} now.' });
  });
});

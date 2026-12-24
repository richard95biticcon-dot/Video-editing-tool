import { makeAsset } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import type { Table } from '../../lib/table';
import { columnsSeen } from './seen';

const assets = Object.fromEntries(['front.jpg', 'kids.jpg', 'logo.png', 'shelf.jpg', 'desk.jpg'].map((name) => [name, makeAsset({ id: name, kind: 'image', name, width: 800, height: 800 })]));
const table = {
  columns: ['Product', 'Size', 'Price', 'Line', 'Photo', 'Shop'],
  rows: [
    { Product: 'Halden 24', Size: '24', Price: '€39', Line: 'Stays hot for 24 hours', Photo: 'front.jpg', Shop: 'halden.example' },
    { Product: 'Halden Kids', Size: '12', Price: '€24', Line: 'Survives every school bag', Photo: 'kids', Shop: 'halden.example' },
  ],
};
const lines = (...texts: string[]) => texts.map((text, i) => ({ id: String(i), text }));
const seen = (texts: string[], pictures: string[] = [], given: Table = table, product = '') => {
  const found = columnsSeen(lines(...texts), pictures, given, assets, { product, logo: 'logo.png' });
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
    expect(seen(['24 reasons', 'HALDEN 24', 'Haldens'])).toBeNull();
    // Not "{Price}.50". It has a price, though, and the table has a column of them.
    expect(seen(['Only €39.50'])).toEqual({ row: null, texts: { 0: 'Only {Price}' }, pictures: {} });
    expect(seen(['Something else'], ['logo.png'])).toBeNull();
    // A price without its currency in the table, as a CSV has it.
    const bare = { ...table, rows: table.rows.map((r) => ({ ...r, Price: r.Price.slice(1) })) };
    expect(seen(['Only €39', '39 people'], [], bare)?.texts).toEqual({ 0: 'Only €{Price}' });
  });

  it('are found by an amount without its currency, and in the picture that was cut out of the photo in the table', () => {
    const cans = {
      columns: ['Flavour', 'Price can', 'Price pack of 4', 'Picture', 'Shop'],
      rows: [
        { Flavour: 'Original', 'Price can': '$3.49', 'Price pack of 4': '$12.90', Picture: 'front.jpg', Shop: 'brisk.example' },
        { Flavour: 'Orange', 'Price can': '$3.79', 'Price pack of 4': '$13.90', Picture: 'kids.jpg', Shop: 'brisk.example' },
      ],
    };
    const made = { provider: 'local', model: 'local/flat-background', capability: 'remove-background', prompt: '', costUsd: 0, sourceAssetIds: ['front.jpg'] };
    const free = makeAsset({ id: 'free', kind: 'image', name: 'front cutout.png', width: 800, height: 800, hasAlpha: true, ai: made });
    const found = columnsSeen(lines('3.49 a can\n12.90 for a pack of four', '13.490 sold, €3.49 or 3.49 €'), ['free', 'logo.png'], cans, { ...assets, free });
    expect(found).toMatchObject({ row: 0, texts: new Map([['0', '{Price can} a can\n{Price pack of 4} for a pack of four']]), pictures: new Map([['free', 'Picture']]) });
  });

  it('are found by their names when the table is about other things', () => {
    const pattern = ['Fig candle', 'Only £28', 'Fig candle, £28', '60 in a batch'];
    expect(seen(pattern, [], table, 'Fig candle')).toEqual({ row: null, texts: { 0: '{Product}', 1: 'Only {Price}', 2: '{Product}, {Price}' }, pictures: {} });
    const shopify = { columns: ['Handle', 'Title', 'Variant Compare At Price', 'Variant Price'], rows: [{ Handle: 'a-b', Title: 'Rose', 'Variant Compare At Price': '40', 'Variant Price': '32' }, { Handle: 'c-d', Title: 'Sage', 'Variant Compare At Price': '', 'Variant Price': '18' }] };
    expect(seen(pattern, [], shopify, 'Fig candle')?.texts).toEqual({ 0: '{Title}', 1: 'Only £{Variant Price}', 2: '{Title}, £{Variant Price}' });
    // Which of two prices is the new one?
    expect(seen(['Was £40', 'Now £28'], [], table)).toBeNull();
  });

  it('are the price too when the row of this product has another one, and that row is not made yet', () => {
    expect(seen(['Halden 24', 'Only €45'], [], table, 'Halden 24')).toEqual({ row: null, texts: { 0: '{Product}', 1: 'Only {Price}' }, pictures: {} });
  });

  it('are never what one saves, what has to be ordered or what something else costs', () => {
    const pan = ['Halden 24', 'Save €10 today', 'Free delivery over €50'];
    expect(seen(pan)?.texts).toEqual({ 0: '{Product}' });
    expect(seen(pan, [], table, 'Other')?.texts).toEqual({ 0: '{Product}' });
    // The row costs as much as one saves on another day.
    expect(seen(['Halden 24', 'Save €39 on a set', 'Now €39'])?.texts).toEqual({ 0: '{Product}', 2: 'Now {Price}' });
    // The price beside them is still found, and what was taken for it is told.
    const found = columnsSeen(lines('Fig candle', 'Now €28', 'Free delivery over €50'), [], table, assets, { product: 'Fig candle' });
    expect(found).toMatchObject({ row: null, texts: new Map([['0', '{Product}'], ['1', 'Now {Price}']]), guessed: { value: '€28', text: 'Now €28', column: 'Price' } });
    // The row of this product says what it costs, so a sentence with another amount is about another thing.
    expect(seen(['Halden 24', 'The lid with a wooden knob costs €12'])?.texts).toEqual({ 0: '{Product}' });
    expect(columnsSeen(lines('Halden 24', 'Only €39'), [], table, assets)?.guessed).toBeUndefined();
  });

  it('take the blanks that are left in a ready ad, by their own name or by what they are about', () => {
    const ready = ['[Product]', '[Price]', '[Product]', '[Line]!', '[Until Sunday]'];
    expect(seen(ready, ['front.jpg', 'logo.png'])).toEqual({ row: null, texts: { 0: '{Product}', 1: '{Price}', 2: '{Product}', 3: '{Line}!' }, pictures: { 'front.jpg': 'Photo' } });
    // Also where all of them cost the same: a blank has to be filled in any case.
    const same = { columns: ['Artikel', 'Preis'], rows: [{ Artikel: 'Rose', Preis: '9 €' }, { Artikel: 'Salbei', Preis: '9 €' }] };
    expect(seen(ready, [], same)?.texts).toEqual({ 0: '{Artikel}', 1: '{Preis}', 2: '{Artikel}' });
    // One drink in two flavours. Where products have names, those count.
    const cans = { columns: ['Flavour', 'Price'], rows: [{ Flavour: 'Orange', Price: '$3' }, { Flavour: 'Vanilla', Price: '$4' }] };
    expect(seen(ready, [], cans)?.texts).toEqual({ 0: '{Flavour}', 1: '{Price}', 2: '{Flavour}' });
    expect(seen(ready, [], { columns: ['Flavour', 'Product name', 'Price'], rows: cans.rows.map((r) => ({ ...r, 'Product name': `Brisk ${r.Flavour}` })) })?.texts[0]).toBe('{Product name}');
  });

  it('are the picture as well when there is only one, and when the photos are called like the products', () => {
    expect(seen(['Something else'], ['shelf.jpg', 'logo.png'])).toEqual({ row: null, texts: {}, pictures: { 'shelf.jpg': 'Photo' } });
    // Which of the two is the product?
    expect(seen(['Something else'], ['shelf.jpg', 'desk.jpg'])).toBeNull();
    const byName = { columns: ['Product', 'Note'], rows: [{ Product: 'front', Note: 'new' }, { Product: 'Kids', Note: 'sold out' }, { Product: 'Third', Note: '' }] };
    expect(seen(['[Product]'], ['front.jpg'], byName)).toEqual({ row: null, texts: { 0: '{Product}' }, pictures: { 'front.jpg': 'Product' } });
    expect(seen(['[Product]'], ['front.jpg'], { ...byName, rows: byName.rows.slice(1) })?.pictures).toEqual({});
    for (const name of ['Image Src', 'image_link', 'Produktbilder', 'Main photo']) expect(seen(['x'], ['front.jpg'], { columns: [name], rows: [{ [name]: 'a' }, { [name]: 'b' }] })?.pictures ?? {}, name).toEqual(name === 'Produktbilder' ? {} : { 'front.jpg': name });
  });

  it('are every place where a value stands', () => {
    expect(seen(['Halden 24. Get your Halden 24 now.'])?.texts).toEqual({ 0: '{Product}. Get your {Product} now.' });
  });
});

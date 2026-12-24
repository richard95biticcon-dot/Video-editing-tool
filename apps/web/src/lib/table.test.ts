import { describe, expect, it } from 'vitest';
import { readTable, readTextFile } from './table';

describe('a table', () => {
  it('has one value for every column in every row', () => {
    expect(readTable('Name,Price\nPan,59\nPot')).toEqual({ columns: ['Name', 'Price'], rows: [{ Name: 'Pan', Price: '59' }, { Name: 'Pot', Price: '' }] });
  });

  it('gives a name to columns without one, and tells two of the same name apart', () => {
    expect(readTable('Name,,Price,Price,\nPan,24,59,49,\n').columns).toEqual(['Name', 'Column 2', 'Price', 'Price 2']);
  });

  it('begins below what is written about it', () => {
    expect(readTable('"Price list, valid from 1 January",,\n,,\nName,Price,Colour\nPan,$59,#1f3a34\nPot,$49,#d8562a')).toEqual({ columns: ['Name', 'Price', 'Colour'], rows: [{ Name: 'Pan', Price: '$59', Colour: '#1f3a34' }, { Name: 'Pot', Price: '$49', Colour: '#d8562a' }] });
    expect(readTable('Autumn\tDraft\t\t\t\nName\tPrice\tPicture\tColour\tLink\nPan\t59\tpan.jpg\tred\tshop.example').columns).toEqual(['Name', 'Price', 'Picture', 'Colour', 'Link']);
    // Only the first column has a name: what follows are its values.
    expect(readTable('Name,,\nPan,59,pan.jpg\nPot,49,pot.jpg').rows).toHaveLength(2);
    expect(readTable('Name\nPan\nPot')).toEqual({ columns: ['Name'], rows: [{ Name: 'Pan' }, { Name: 'Pot' }] });
  });

  it('has no rows when only one was given', () => {
    expect(readTable('Name,Price')).toEqual({ columns: ['Name', 'Price'], rows: [] });
    expect(readTable('  \n')).toEqual({ columns: [], rows: [] });
  });
});

describe('files', () => {
  const read = (...bytes: number[]) => readTextFile(new Blob([new Uint8Array(bytes)]));
  it('reads what Excel, Numbers and Google Ads save', async () => {
    expect(await readTextFile(new Blob(['Größe;5 €']))).toBe('Größe;5 €');
    expect(await read(0x47, 0x72, 0xf6, 0xdf, 0x65, 0x3b, 0x35, 0x20, 0x80)).toBe('Größe;5 €');
    expect(await read(0xff, 0xfe, 0x41, 0, 0x09, 0, 0xf6, 0)).toBe('A\tö');
    expect(await read(0xfe, 0xff, 0, 0x41)).toBe('A');
  });

  it('says what to do with a file it cannot read', async () => {
    await expect(read(0xd0, 0xcf, 0x11, 0xe0)).rejects.toMatchObject({ message: 'That is an Excel file of the old kind.', hint: 'Save it as .xlsx or CSV, or select its cells and paste them here.' });
    await expect(read(0x89, 0x4e, 0, 0)).rejects.toThrow('That is not a table.');
  });
});

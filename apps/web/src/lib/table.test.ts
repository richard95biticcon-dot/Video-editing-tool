import { describe, expect, it } from 'vitest';
import { readCells, readTable, readTextFile } from './table';

describe('cells', () => {
  it('finds out what stands between them', () => {
    expect(readCells('Name,Price\nPan 24,$59')).toEqual([['Name', 'Price'], ['Pan 24', '$59']]);
    expect(readCells('Name\tPrice\nPan, large\t$1,059')).toEqual([['Name', 'Price'], ['Pan, large', '$1,059']]);
    // Commas in every price of a file with semicolons, and in the sentences beside them.
    expect(readCells('Name;Preis\nPfanne, klein;12,50\nPfanne;17,50\nTopf;30')).toEqual([['Name', 'Preis'], ['Pfanne, klein', '12,50'], ['Pfanne', '17,50'], ['Topf', '30']]);
    // Reports of ad accounts begin with a title and a date.
    expect(readCells('Ad report\nDecember 1, 2026 - December 14, 2026\nAd\tClicks\tCost\nA\t10\t5\nB\t12\t6')[2]).toEqual(['Ad', 'Clicks', 'Cost']);
  });

  it('keeps separators, quotes and line breaks inside of quotes', () => {
    expect(readCells('Name,Text\r\n"Pan, 24","Says ""wow"".\nTwice."\r\n')).toEqual([['Name', 'Text'], ['Pan, 24', 'Says "wow".\nTwice.']]);
  });

  it('leaves out empty rows, reads old line ends and drops the mark at the start of a file', () => {
    expect(readCells('\ufeffName\rA\r\r,\rB')).toEqual([['Name'], ['A'], ['B']]);
    expect(readCells('')).toEqual([]);
  });
});

describe('a table', () => {
  it('has one value for every column in every row', () => {
    expect(readTable('Name,Price\nPan,59\nPot')).toEqual({ columns: ['Name', 'Price'], rows: [{ Name: 'Pan', Price: '59' }, { Name: 'Pot', Price: '' }] });
  });

  it('gives a name to columns without one, and tells two of the same name apart', () => {
    expect(readTable('Name,,Price,Price,\nPan,24,59,49,\n').columns).toEqual(['Name', 'Column 2', 'Price', 'Price 2']);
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
    await expect(read(0x50, 0x4b, 3, 4)).rejects.toMatchObject({ message: 'That is a spreadsheet, not a CSV file.', hint: 'Save it as CSV, or select its cells and paste them here.' });
    await expect(read(0x89, 0x4e, 0, 0)).rejects.toThrow('That is not a table.');
  });
});

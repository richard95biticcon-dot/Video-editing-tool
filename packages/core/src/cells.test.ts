import { describe, expect, it } from 'vitest';
import { decimalMark, readCells, writeCells } from './cells';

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

  it('writes what it can read again, and nothing that a spreadsheet would take for a formula', () => {
    const rows = [['Name', 'Text'], ['Pan, 24', 'Says "wow".\nTwice.'], ['-20% today', '=1+1'], ['-12.5', '@halden'], ['', '+ free shipping']];
    expect(readCells(writeCells(rows))).toEqual(rows);
    expect(writeCells(rows.slice(2))).toBe(' -20% today, =1+1\r\n-12.5, @halden\r\n, + free shipping');
  });

  it('leaves out empty rows, reads old line ends and drops the mark at the start of a file', () => {
    expect(readCells('\ufeffName\rA\r\r,\rB')).toEqual([['Name'], ['A'], ['B']]);
    expect(readCells('')).toEqual([]);
  });

  it('tells the mark in front of decimals from the one between thousands, or says that nothing gives it away', () => {
    expect(decimalMark(['1,234.50', '17'])).toBe('.');
    expect(decimalMark(['1.234', '12,5'])).toBe(',');
    expect(decimalMark(['0.125'])).toBe('.');
    expect(decimalMark(['1,234', '12.000.000'])).toBe(null);
  });
});

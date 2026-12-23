import { describe, expect, it } from 'vitest';
import { wordsOfPdf } from './pdf';
import { bytes, deflated, pdf } from './testing';

/** Lines set one below the other, as a word processor does it. */
const lines = (...all: string[]): string => `BT /F1 12 Tf 72 720 Td 14 TL ${all.map((line) => `(${line}) Tj T*`).join(' ')} ET`;
/** Every letter is 0.6 wide. */
const EVEN = `<</Type/Font/Subtype/Type1/BaseFont/Courier/Encoding/WinAnsiEncoding/FirstChar 32/Widths[${'600 '.repeat(95)}]>>`;
const read = async (content: string, more = {}): Promise<string | undefined> => (await wordsOfPdf(pdf([content], more)))[0];

describe('the words of a page', () => {
  it('puts together what was broken off at the edge, and leaves lines that somebody ended', async () => {
    expect(await read(lines(
      'We sell a steel bottle that keeps water cold for a whole day, and the', 'winter campaign is about tea that is still hot in the afternoon, not', 'about ice.',
    ))).toBe('We sell a steel bottle that keeps water cold for a whole day, and the winter campaign is about tea that is still hot in the afternoon, not about ice.');
    expect(await read(lines('Hook 1', 'Your tea is cold.', 'Mine is not.'))).toBe('Hook 1\nYour tea is cold.\nMine is not.');
    expect(await read(lines('- Office workers who forget their cup', '- Parents on the sideline'))).toBe('- Office workers who forget their cup\n- Parents on the sideline');
  });

  it('finds the spaces that are only a move of the pen, and the columns of a table', async () => {
    expect(await read('BT /F1 12 Tf 72 700 Td [(T) 80 (ea at) -300 (four)] TJ ET')).toBe('Tea at four');
    expect(await read('BT /F1 12 Tf 72 700 Td (9:16) Tj 120 0 Td (15 s) Tj ET')).toBe('9:16\t15 s');
  });

  it('tells the columns of a tight table from words by what stands above and below', async () => {
    const row = (y: number, ...cells: [x: number, text: string][]) => cells.map(([x, text]) => `BT /F1 12 Tf ${x} ${y} Td (${text}) Tj ET`).join(' ');
    // "9:16 TikTok and Reels" ends 5 points before the next column begins, and "Length" no further away from "Number".
    expect(await read(`${row(700, [72, 'Format'], [232, 'Length'], [280, 'Number'])} ${row(670, [72, '9:16 TikTok and Reels'], [228, '15 s'], [286, '6'])} ${row(640, [72, '4:5 Feed'], [228, '30 s'], [286, '3'])}`, { font: EVEN })).toBe('Format\tLength\tNumber\n9:16 TikTok and Reels\t15 s\t6\n4:5 Feed\t30 s\t3');
    // Stretched to the edge: every gap is as wide.
    expect(await read(`${row(700, [72, 'Still'], [115, 'hot'], [144, 'at'], [166, 'four'])} ${row(686, [72, 'in'], [94, 'the'], [123, 'cup'], [152, 'today'])}`, { font: EVEN })).not.toContain('\t');
  });

  it('keeps the rows of a table together whose cells have several lines, cell after cell or line after line', async () => {
    const at = (x: number, y: number, text: string) => `BT /F1 10 Tf ${x} ${y} Td (${text}) Tj ET`;
    const head = [at(72, 700, 'Time'), at(140, 700, 'Picture'), at(300, 700, 'Words')];
    const first = [at(72, 680, '0-3 s'), at(140, 680, 'A cold cup on a desk in'), at(140, 668, 'the morning'), at(300, 680, 'VO: Is it cold again?'), at(300, 668, 'SFX: a sigh')];
    const third = [at(72, 628, '6-9 s'), at(140, 628, 'Steam'), at(300, 628, 'This one stays hot until'), at(300, 616, 'four.')];
    const table = 'Time\tPicture\tWords\n0-3 s\tA cold cup on a desk in the morning\tVO: Is it cold again?\vSFX: a sigh\n3-6 s\t\tMine is.\n6-9 s\tSteam\tThis one stays hot until four.';
    const second = [at(72, 648, '3-6 s'), at(300, 648, 'Mine is.')];
    expect(await read([...head, ...first, ...second, ...third].join(' '), { font: EVEN })).toBe(table);
    const byLine = [first[0], first[1], first[3], first[2], first[4]];
    expect(await read([...head, ...byLine, ...second, ...third].join(' '), { font: EVEN })).toBe(table);
    // Two texts side by side are no table.
    expect(await read([at(72, 700, 'The first text goes on'), at(72, 688, 'for two lines.'), at(300, 700, 'The second one stands'), at(300, 688, 'beside it.')].join(' '), { font: EVEN })).toBe('The first text goes on\nfor two lines.\n\nThe second one stands\nbeside it.');
  });

  it('closes titles whose letters are set apart', async () => {
    const set = (letters: string) => [...letters].map((c, i) => (c === ' ' ? '' : `BT /F1 12 Tf ${72 + i * 11} 700 Td (${c}) Tj ET`)).join(' ');
    expect(await read(set('BRAND GUIDE'), { font: EVEN })).toBe('BRAND GUIDE');
    expect(await read(set('12345'), { font: EVEN })).toBe('1 2 3 4 5');
  });

  it('begins a new paragraph where there is room, and joins one that goes on with a hyphen', async () => {
    expect(await read('BT /F1 20 Tf 72 700 Td (Brief) Tj /F1 12 Tf 0 -40 Td (Cold for a day.) Tj ET')).toBe('# Brief\n\nCold for a day.');
    expect(await read(lines('This is a long first line that ends at the edge with a word that is bro\\255', 'ken in two because of that.'))).toContain('broken in two');
  });

  it('shows letters that are drawn twice to look bold only once', async () => {
    expect(await read('BT /F1 12 Tf 72 700 Td (Offer) Tj 0.3 0 Td (Offer) Tj ET')).toBe('Offer');
  });

  it('knows signs in strings, brackets inside brackets, and small pictures between the words', async () => {
    expect(await read('BT /F1 12 Tf 72 700 Td (\\2003 34.90 \\(until \\)(\\(24th\\))) Tj ET')).toBe('€3 34.90 (until )((24th))');
    expect(await read(`q 8 0 0 8 0 0 cm BI /W 2 /H 2 ID \0(\x80) Tj EI Q ${lines('After it')}`)).toBe('After it');
  });
});

describe('the letters of a font', () => {
  it('come from the table that is in the file, one or several for a code', async () => {
    const table = '/CIDInit /ProcSet findresource begin 1 begincodespacerange <0000> <FFFF> endcodespacerange 2 beginbfchar <0003> <00660069> <0007> <D83DDE00> endbfchar 1 beginbfrange <0010> <0012> <0041> endbfrange endcmap';
    const font = '<</Type/Font/Subtype/Type0/BaseFont/AAAAAA+Inter/Encoding/Identity-H/DescendantFonts[<</Type/Font/Subtype/CIDFontType2/DW 500>>]/ToUnicode 5 0 R>>';
    expect(await read('BT /F1 12 Tf 72 700 Td <001000110012000300070010> Tj ET', { font, more: `5 0 obj <</Length ${table.length}>>\nstream\n${table}\nendstream endobj` })).toBe('ABCfi😀A');
  });

  it('come from their names, when that is all there is', async () => {
    expect(await read('BT /F1 12 Tf 72 700 Td (\\001\\002\\003\\004\\005) Tj ET', { font: '<</Type/Font/Subtype/Type1/BaseFont/X/Encoding<</Type/Encoding/Differences[1/C/a/f_f/eacute/uni20AC]>>>>' })).toBe('Caffé€');
  });

  it('are not guessed: a page that nobody can tell has no words', async () => {
    expect(await read('BT /F1 12 Tf 72 700 Td <00100011> Tj ET', { font: '<</Type/Font/Subtype/Type0/Encoding/Identity-H/DescendantFonts[<<>>]>>' })).toBe('');
  });
});

describe('the file', () => {
  it('gives each page its own words, and none to one that is a picture', async () => {
    expect(await wordsOfPdf(pdf([lines('One'), 'q 595 0 0 842 0 0 cm /Im1 Do Q', lines('Three')]))).toEqual(['One', '', 'Three']);
  });

  it('is read when its things are packed, and packed together', async () => {
    const content = await deflated(lines('Packed'));
    const inside = `1 0 2 33 3 80 ${'<</Type/Catalog/Pages 2 0 R>>'.padEnd(33)}${'<</Type/Pages/Count 1/Kids[4 0 R]>>'.padEnd(47)}<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>`;
    const packed = await deflated(inside);
    const file = `%PDF-1.7\n9 0 obj <</Type/ObjStm/N 3/First 14/Filter/FlateDecode/Length ${packed.length}>>\nstream\n${packed}\nendstream endobj\n4 0 obj <</Type/Page/Parent 2 0 R/Contents 5 0 R/Resources<</Font<</F1 3 0 R>>>>>> endobj\n5 0 obj <</Filter[/FlateDecode]/Length 6 0 R>>\nstream\r\n${content}\nendstream endobj\n6 0 obj ${content.length} endobj`;
    expect(await wordsOfPdf(bytes(file))).toEqual(['Packed']);
  });

  it('says why it cannot be read, and what helps', async () => {
    await expect(wordsOfPdf(pdf([lines('Secret')], { trailer: '/Encrypt 8 0 R' }))).rejects.toMatchObject({ message: expect.stringContaining('protected'), hint: expect.stringContaining('print it into a new PDF') });
    await expect(wordsOfPdf(bytes('%PDF-1.7\nnothing in here'))).rejects.toMatchObject({ message: 'This PDF cannot be read.' });
  });
});

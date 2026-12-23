import { describe, expect, it } from 'vitest';
import { readTextFile } from './table';
import { zip } from './testing';
import { readBook } from './xlsx';

const workbook = (sheets: string, more = '') => ({
  '[Content_Types].xml': '<Types><Override PartName="/xl/workbook.xml" ContentType="a"/><Override PartName="/xl/calcChain.xml" ContentType="b"/></Types>',
  'xl/workbook.xml': `<workbook xmlns:r="r">${more}<sheets>${sheets}</sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/><Relationship Id="rId9" Target="calcChain.xml"/></Relationships>',
  'xl/calcChain.xml': '<calcChain><c r="D3" i="1"/></calcChain>',
});
const ADS = '<sheet name="Ads" sheetId="1" r:id="rId1"/>';
const sheet = (rows: string) => `<worksheet><dimension ref="A1:D3"/><sheetData>${rows}</sheetData><dataValidations count="1"><dataValidation sqref="B2:B99"/></dataValidations></worksheet>`;
const book = async (parts: Record<string, string>) => readBook(await zip(parts));

const SAMPLE = {
  ...workbook(ADS),
  'xl/sharedStrings.xml': '<sst><si><t>Ad name</t></si><si><t>Spent</t></si><si><r><t xml:space="preserve">H1 </t></r><r><rPr><b/></rPr><t>9:16 &amp; more</t></r><rPh sb="0" eb="1"><t>read aloud</t></rPh></si></sst>',
  'xl/styles.xml': '<styleSheet><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy hh:mm"/><numFmt numFmtId="165" formatCode="#,##0.00\\ &quot;days&quot;"/></numFmts><cellStyleXfs><xf numFmtId="9"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="10"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="14"/></cellXfs></styleSheet>',
  'xl/worksheets/sheet1.xml': sheet(
    '<row r="1" spans="1:4"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Rate</t></is></c><c r="D1" t="inlineStr"><is><t>Start</t></is></c></row>'
    + '<row r="2"/><row r="3" ht="15"><c r="A3" s="3" t="s"><v>2</v></c><c r="B3" s="3"><v>1234.5</v></c><c r="C3" s="1"><v>1.2300000000000002E-2</v></c><c r="D3" s="2"><f>TODAY()</f><v>46357.4375</v></c></row>',
  ),
};

describe('an Excel file', () => {
  it('is read as people see it: texts in pieces, shares, dates and amounts', async () => {
    expect((await book(SAMPLE)).rows).toEqual([['Ad name', 'Spent', 'Rate', 'Start'], ['H1 9:16 & more', '1,234.50 days', '1.23%', '2026-12-01 10:30']]);
  });

  it('shows a price with its currency, as Excel does, and a plain number as it is kept', async () => {
    const shown = async (code: string, value: string) => {
      const [id, own] = /^\d+$/.test(code) ? [code, ''] : ['170', `<numFmt numFmtId="170" formatCode="${code.replaceAll('"', '&quot;')}"/>`];
      const styles = `<styleSheet><numFmts>${own}</numFmts><cellXfs><xf numFmtId="${id}"/></cellXfs></styleSheet>`;
      return (await book({ ...SAMPLE, 'xl/styles.xml': styles, 'xl/worksheets/sheet1.xml': sheet(`<row r="1"><c r="A1" s="0"><v>${value}</v></c></row>`) })).rows[0]![0];
    };
    expect(await shown('"€"#,##0.00', '19.5')).toBe('€19.50');
    expect(await shown('#,##0.00\\ "€"', '1299')).toBe('1,299.00 €');
    expect(await shown('[$€-2]\\ #,##0.00', '39')).toBe('€ 39.00');
    expect(await shown('[$£-809]#,##0;[Red]-[$£-809]#,##0', '-39')).toBe('-£39');
    expect(await shown('_("$"* #,##0.00_);_("$"* \\(#,##0.00\\);_("$"* "-"??_);_(@_)', '59')).toBe('$59.00');
    expect(await shown('44', '59')).toBe('$59.00');
    expect(await shown('0" ml"', '500')).toBe('500 ml');
    // Nothing is rounded away where the format says no more than how many digits there are.
    expect(await shown('0.00', '2.345678')).toBe('2.345678');
    expect(await shown('4', '1234.567')).toBe('1234.567');
    expect(await shown('[>=1000]#,##0," k";0', '1500')).toBe('1500');
  });

  it('shows the numbers of an account to the last digit, and what is true or missing', async () => {
    const cells = '<row r="1"><c r="B1"><v>120210123456789012</v></c><c r="C1" t="b"><v>1</v></c><c r="D1" t="e"><v>#N/A</v></c><c r="AA1" s="4"><v>46357</v></c><c r="AB1" t="str"><f>A1&amp;"x"</f><v>line_x000D_&#10;break</v></c></row>';
    const [row] = (await book({ ...SAMPLE, 'xl/worksheets/sheet1.xml': sheet(cells) })).rows;
    expect([row![0], row![1], row![2], row![3], row![26], row![27], row!.length]).toEqual(['', '120210123456789012', 'TRUE', '', '2026-12-01', 'line\r\nbreak', 28]);
  });

  it('counts days from 1904 when it comes from an old Mac', async () => {
    const old = { ...SAMPLE, ...workbook(ADS, '<workbookPr date1904="1"/>'), 'xl/worksheets/sheet1.xml': sheet('<row><c s="4"><v>44895</v></c><c s="2"><v>0.5</v></c></row>') };
    expect((await book(old)).rows).toEqual([['2026-12-01', '12:00']]);
  });

  it('takes the sheet with the most in it, never a hidden one, and prefixes do not matter', async () => {
    const two = {
      ...SAMPLE, ...workbook('<sheet name="Read me" sheetId="1" r:id="rId1"/><sheet name="Lists" sheetId="3" state="hidden" r:id="rId3"/><sheet name="Ads" sheetId="2" r:id="rId2"/>'),
      'xl/worksheets/sheet1.xml': sheet('<row r="1"><c r="A1" t="inlineStr"><is><t>How to use this file</t></is></c></row>'),
      'xl/worksheets/sheet2.xml': '<x:worksheet><x:sheetData><x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>Name</x:t></x:is></x:c><x:c r="B1" t="inlineStr"><x:is><x:t>Price</x:t></x:is></x:c></x:row></x:sheetData></x:worksheet>',
    };
    expect((await book(two)).rows).toEqual([['Name', 'Price']]);
  });

  it('gives a table the way a CSV file does', async () => {
    expect(await readTextFile(new Blob([await zip(SAMPLE)]))).toBe('Ad name,Spent,Rate,Start\r\nH1 9:16 & more,"1,234.50 days",1.23%,2026-12-01 10:30');
  });

  it('says what to do with one that is broken, and with other archives', async () => {
    const whole = await zip(SAMPLE);
    for (const bytes of [whole.slice(0, whole.length - 200), whole.slice(400), await zip({ 'photo.jpg': 'not a sheet' })]) {
      await expect(readBook(bytes)).rejects.toMatchObject({ message: 'This Excel file cannot be read.', hint: expect.stringContaining('paste them here') as string });
    }
  });
});

describe('filling one', () => {
  const filled = async (like: number | null, ...rows: Map<number, string>[]) => {
    const blob = (await book(SAMPLE)).write(1, like, rows);
    return { rows: (await readBook(new Uint8Array(await blob.arrayBuffer()))).rows, text: await readTextFile(blob), bytes: new Uint8Array(await blob.arrayBuffer()) };
  };

  it('copies a row with everything that is not named, so that a date stays a date', async () => {
    const { rows } = await filled(1, new Map([[0, 'H2 "warm" <b>\nnew'], [1, '']]), new Map([[0, 'H3']]));
    expect(rows).toEqual([['Ad name', 'Spent', 'Rate', 'Start'], ['H2 "warm" <b>\nnew', '', '1.23%', '2026-12-01 10:30'], ['H3', '1,234.50 days', '1.23%', '2026-12-01 10:30']]);
  });

  it('starts below the names of the columns when there is no row to copy', async () => {
    const { rows } = await filled(null, new Map([[0, 'H2'], [3, 'today']]));
    expect(rows).toEqual([['Ad name', 'Spent', 'Rate', 'Start'], ['H2', '', '', 'today']]);
  });

  it('leaves the rest of the file as it is, but for the formulas that went', async () => {
    const text = new TextDecoder().decode((await filled(1, new Map([[0, 'H2']]))).bytes);
    // What was changed lies there unpacked.
    expect(text).toContain('<dimension ref="A1:D2"/>');
    expect(text).toContain('<row r="2" ht="15"><c r="A2" s="3" t="inlineStr"><is><t xml:space="preserve">H2</t></is></c><c r="B2" s="3"><v>1234.5</v></c>');
    expect(text).toContain('</sheetData><dataValidations count="1"><dataValidation sqref="B2:B99"/></dataValidations></worksheet>');
    expect(text).not.toMatch(/<f>|calcChain/);
    expect(text).toContain('PartName="/xl/workbook.xml"');
  });
});

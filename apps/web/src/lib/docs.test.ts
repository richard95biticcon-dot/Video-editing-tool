import { describe, expect, it } from 'vitest';
import { blocksOf, picturesIn, readDoc } from './docs';
import { bytes, letters, pdf, zip } from './testing';

const P = (text: string, style = '') => `<w:p><w:pPr>${style && `<w:pStyle w:val="${style}"/>`}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const word = async (body: string, more: Record<string, string> = {}) => readDoc(await zip({ 'word/document.xml': `<w:document><w:body>${body}</w:body></w:document>`, ...more }), 'brief.docx');

describe('Word', () => {
  it('knows headings and lists by the names of their styles, in whatever language the program was', async () => {
    const styles = `<w:styles>
      <w:style w:styleId="berschrift1"><w:name w:val="heading 1"/></w:style>
      <w:style w:styleId="Unser"><w:name w:val="Unser Titel"/><w:basedOn w:val="berschrift1"/></w:style>
      <w:style w:styleId="Punkte"><w:name w:val="List Bullet"/></w:style></w:styles>`;
    const { text } = await word(`${P('Winter', 'berschrift1')}${P('For whom', 'Unser')}${P('Parents', 'Punkte')}${P('Tea at four.')}<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>Dry</w:t></w:r></w:p>`, { 'word/styles.xml': styles });
    expect(text).toBe('# Winter\n# For whom\n- Parents\nTea at four.\n- Dry');
  });

  it('keeps every cell of a table in its column, and a new line inside of one', async () => {
    const cell = (inner: string) => `<w:tc>${inner}</w:tc>`;
    const { text, blocks } = await word(`<w:tbl><w:tr>${cell(P('Time'))}${cell(P('Picture'))}${cell(P('Words'))}</w:tr><w:tr>${cell('<w:p/>')}${cell(P('Bottle') + P('Steam'))}${cell(P('Still hot.'))}</w:tr></w:tbl>${P('After')}`);
    expect(text).toBe('Time\tPicture\tWords\n\tBottle / Steam\tStill hot.\nAfter');
    expect(blocks).toEqual([{ type: 'table', rows: [['Time', 'Picture', 'Words'], ['', 'Bottle\vSteam', 'Still hot.']] }, { type: 'text', text: 'After' }]);
  });

  it('leaves out what was deleted, and gives footnotes and comments at the end', async () => {
    const { text } = await word(
      `<w:p><w:r><w:t>Cold for 24 hours</w:t></w:r><w:r><w:footnoteReference w:id="2"/></w:r><w:del><w:r><w:delText>48</w:delText></w:r></w:del><w:r><w:t>.</w:t></w:r><w:r><w:commentReference w:id="0"/></w:r></w:p>`,
      { 'word/footnotes.xml': `<w:footnotes><w:footnote w:id="-1"><w:p/></w:footnote><w:footnote w:id="2">${P('Measured at 20 degrees.')}</w:footnote></w:footnotes>`, 'word/comments.xml': `<w:comments><w:comment w:id="0" w:author="Anna">${P('Say 12 for hot.')}</w:comment></w:comments>` },
    );
    expect(text).toBe('Cold for 24 hours [Footnote 2]. [Comment 0]\n\n- Footnote 2: Measured at 20 degrees.\n- Comment 0, Anna: Say 12 for hot.');
  });
});

describe('PowerPoint and OpenDocument', () => {
  it('gives the slides in the order of the show, with their titles and notes, and counts the ones that are only pictures', async () => {
    const shape = (text: string, type = '') => `<p:sp><p:nvSpPr><p:nvPr>${type && `<p:ph type="${type}"/>`}</p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp>`;
    const { text, pages, bare } = await readDoc(await zip({
      'ppt/presentation.xml': '<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId9"/><p:sldId id="257" r:id="rId2"/><p:sldId id="258" r:id="rId3"/></p:sldIdLst></p:presentation>',
      'ppt/_rels/presentation.xml.rels': '<Relationships><Relationship Id="rId2" Target="slides/slide1.xml"/><Relationship Id="rId9" Target="slides/slide2.xml"/><Relationship Id="rId3" Target="/ppt/slides/slide3.xml"/></Relationships>',
      'ppt/slides/slide1.xml': shape('Colours', 'title') + shape('Green #0F5A46'),
      'ppt/slides/slide2.xml': shape('Voice', 'ctrTitle') + shape('Calm and dry'),
      'ppt/slides/slide3.xml': '<p:pic/>',
      'ppt/slides/_rels/slide1.xml.rels': '<Relationships><Relationship Id="rId1" Target="../notesSlides/notesSlide1.xml"/></Relationships>',
      'ppt/notesSlides/notesSlide1.xml': shape('Say where the green is from.') + shape('2'),
    }), 'brand.pptx');
    expect(text).toBe('[Slide 1]\n# Voice\nCalm and dry\n\n[Slide 2]\n# Colours\nGreen #0F5A46\n\nNotes: Say where the green is from.\n\n[Slide 3]\nOnly pictures.');
    expect({ pages, bare }).toEqual({ pages: 3, bare: 1 });
  });

  it('reads the files of LibreOffice', async () => {
    const { text } = await readDoc(await zip({
      mimetype: 'application/vnd.oasis.opendocument.text',
      'content.xml': `<office:document-content><office:automatic-styles><style:style style:name="P1" style:parent-style-name="Title"/></office:automatic-styles><office:body><office:text><text:p text:style-name="P1">Brief</text:p><text:h text:outline-level="1">For whom</text:h>
        <text:list><text:list-item><text:p>Parents<text:s text:c="2"/>in  the rain</text:p></text:list-item></text:list><text:p>One<text:tab/>two<text:note><text:note-body><text:p>unseen</text:p></text:note-body></text:note></text:p></office:text></office:body></office:document-content>`,
    }), 'brief.odt');
    expect(text).toBe('# Brief\n# For whom\n- Parents  in the rain\nOne\ttwo');
  });
});

describe('Everything else', () => {
  it('reads what TextEdit writes, in its code page and with letters from anywhere', async () => {
    const { text } = await readDoc(bytes(String.raw`{\rtf1\ansi\ansicpg1252{\fonttbl{\f0 Helvetica;}}{\*\expandedcolortbl;;}\f0 Caf\'e9 cr\'e8me, 12 \'80, \uc0\u26085 \u26412 \
\'95	Steam\
A \{brace\}\par \trowd\intbl 9:16\cell\intbl 15 s\cell\row\pard Done}`), 'notes.rtf');
    expect(text).toBe('Café crème, 12 €, 日本\n- Steam\nA {brace}\n9:16\t15 s\nDone');
  });

  it('takes a table apart by its commas only when it is called one', async () => {
    const table = letters('Name,Text\n"Mia, 34","Still hot, at four"');
    expect((await readDoc(table, 'reviews.csv')).blocks).toEqual([{ type: 'table', rows: [['Name', 'Text'], ['Mia, 34', 'Still hot, at four']] }]);
    expect((await readDoc(table, 'Reviews of May', 'csv')).blocks).toHaveLength(1);
    expect((await readDoc(table, 'notes.txt')).text).toBe('Name,Text\n"Mia, 34","Still hot, at four"');
  });

  it('gives the pages of a PDF, and says when there are only pictures', async () => {
    const set = (words: string) => `BT /F1 12 Tf 72 700 Td (${words}) Tj ET`;
    expect(await readDoc(pdf([set('One'), 'q Q', set('Three')]), 'guide.pdf')).toMatchObject({ text: '[Page 1]\nOne\n\n[Page 2]\nOnly pictures.\n\n[Page 3]\nThree', pages: 3, bare: 1 });
    expect(await readDoc(pdf(['q Q', 'q Q']), 'scan.pdf')).toMatchObject({ text: '', blocks: [], pages: 2, bare: 2 });
  });

  it('calls a file by its name when it cannot be read', async () => {
    await expect(readDoc(pdf(['q Q'], { trailer: '/Encrypt 8 0 R' }), 'plan.pdf')).rejects.toMatchObject({ message: '"plan.pdf" is protected, so its words cannot be taken out.', code: 'unsupported' });
    await expect(readDoc(bytes('PK\x03\x04 and nothing'), 'plan.docx')).rejects.toMatchObject({ message: '"plan.docx" cannot be read.' });
  });
});

describe('the pictures in a document', () => {
  /** What is in it does not matter here, only how much. */
  const photo = (seed: number, size = 5000): Uint8Array<ArrayBuffer> => Uint8Array.from({ length: size }, (_, i) => (i * i * seed) & 255);
  const names = async (file: Uint8Array<ArrayBuffer>, name: string) => (await picturesIn(file, name)).map((f) => `${f.name} ${f.type} ${f.size}`);

  it('come out once each, in their order, without bullets and icons', async () => {
    const file = await zip({ 'word/document.xml': '<w:p/>', 'word/media/image10.png': photo(3), 'word/media/image2.jpeg': photo(5, 6000), 'word/media/image3.png': photo(7, 200), 'word/media/image4.jpg': photo(5, 6000), 'word/media/image5.emf': photo(9) });
    expect(await names(file, 'Winter brief.docx')).toEqual(['Winter brief, picture 1.jpeg image/jpeg 6000', 'Winter brief, picture 2.png image/png 5000']);
    const [first] = await picturesIn(file, 'Winter brief.docx');
    expect(new Uint8Array(await first!.arrayBuffer())).toEqual(photo(5, 6000));
  });

  it('are the photos of a PDF, but not drawings, icons and photos for print', async () => {
    const jpeg = (inks: number) => `\xff\xd8\xff\xc0\x00\x11\x08\x01\x00\x01\x00${String.fromCharCode(inks)}\xff\xd9`;
    const image = (number: number, body: string, more = '/Width 400/Height 300/Filter/DCTDecode') => `${number} 0 obj <</Type/XObject/Subtype/Image${more}/Length ${body.length}>>\nstream\n${body}\nendstream endobj`;
    const more = [image(30, jpeg(3)), image(31, jpeg(4)), image(32, jpeg(3), '/Width 40/Height 30/Filter/DCTDecode'), image(33, 'abc', '/Width 400/Height 300/Filter/FlateDecode')].join('\n');
    expect(await names(pdf(['q Q'], { more }), 'guide.pdf')).toEqual([`guide, picture 1.jpg image/jpeg ${jpeg(3).length}`]);
  });

  it('are none when there is nothing to take them from', async () => {
    expect(await names(letters('Only words.'), 'notes.txt')).toEqual([]);
    expect(await names(bytes('PK\x03\x04 and nothing'), 'plan.docx')).toEqual([]);
  });
});

it('parts a text into what is shown differently', () => {
  expect(blocksOf('[Page 1]\n# Tone\nCalm.\nDry.\n\n- short\n- plain\n\nFormat\tLength\n9:16\t15 s\n\nEnd')).toEqual([
    { type: 'page', text: 'Page 1' }, { type: 'heading', text: 'Tone' }, { type: 'text', text: 'Calm.\nDry.' }, { type: 'list', items: ['short', 'plain'] },
    { type: 'table', rows: [['Format', 'Length'], ['9:16', '15 s']] }, { type: 'text', text: 'End' },
  ]);
});

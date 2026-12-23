import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { sniff } from './sniff';
import { tempDir } from './testing';

const dir = tempDir('sniff');
let count = 0;
/** What is said about a file with these bytes, for somebody who calls it that. */
const said = async (bytes: Buffer | string, name = ''): Promise<string> => {
  const path = join(dir, `${count++}`);
  writeFileSync(path, bytes);
  return sniff(path, name).then((found) => (found.type === 'document' ? `${found.type} ${found.ext}` : found.type), (error) => `${error.message} ${error.hint}`);
};

/** A ZIP archive that is not packed, as Figma writes them. */
function zip(names: string[], bodies: Record<string, string> = {}): Buffer {
  const [files, list]: [Buffer[], Buffer[]] = [[], []];
  let at = 0;
  for (const name of names) {
    const body = Buffer.from(bodies[name] ?? `Content of ${name}`);
    const facts = Buffer.alloc(26);
    facts.writeUInt16LE(20, 0);
    facts.writeUInt32LE(crc32(body), 10);
    facts.writeUInt32LE(body.length, 14);
    facts.writeUInt32LE(body.length, 18);
    facts.writeUInt16LE(name.length, 22);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(at, 10);
    files.push(Buffer.concat([Buffer.from('PK\x03\x04'), facts, Buffer.from(name), body]));
    list.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\0'), facts, place, Buffer.from(name)]));
    at += files.at(-1)!.length;
  }
  const listed = Buffer.concat(list);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(names.length, 4);
  end.writeUInt16LE(names.length, 6);
  end.writeUInt32LE(listed.length, 8);
  end.writeUInt32LE(at, 12);
  return Buffer.concat([...files, listed, Buffer.from('PK\x05\x06'), end]);
}

describe('the own file of a drawing program', () => {
  it('is told from other archives, and says what to export', async () => {
    const parts = Array.from({ length: 4000 }, (_, i) => `6F1C2D0E-9A44-4C1B-8B57-0D5C6E1A${i}/${i % 60}~${i % 40}.chunk`);
    // The name that matters stands in the middle of a long list, far from both ends of the file.
    const procreate = await said(zip([...parts.slice(0, 2000), 'Document.archive', ...parts.slice(2000)]));
    expect(procreate).toMatch(/^This is a Procreate file, not a finished picture\. In Procreate choose Actions, Share, PSD/);
    expect(await said(zip(['canvas.fig', 'meta.json', 'thumbnail.png']))).toMatch(/^This is a Figma file.+PNG at 2x/);
    expect(await said(Buffer.from('fig-kiwi\x0f\0\0\0'))).toContain('a Figma file');
    expect(await said(Buffer.from('\0\xffKA\x0a\0\0\0nsrP', 'latin1'))).toMatch(/^This is an Affinity file.+PSD to keep the layers/);
    expect(await said('%PDF-1.6\n1 0 obj\n<</Type/Metadata>>stream\n<xmp:CreatorTool>Adobe Illustrator 29.1 (Macintosh)</xmp:CreatorTool>')).toMatch(/^This is an Illustrator file.+Export As/);
    expect(await said('%!PS-Adobe-3.0 EPSF-3.0\n%%Creator: Adobe Illustrator(R) 24.0')).toContain('an Illustrator or EPS file');
    expect(await said(Buffer.from('\xc5\xd0\xd3\xc6 \0\0\0', 'latin1'))).toContain('an EPS file');
  });

  it('is not taken for one when it is an ordinary archive or a PDF', async () => {
    expect(await said(zip(['photos/1.jpg', 'photos/2.jpg']))).toMatch(/^This is a ZIP archive or an office document, not media\. Unpack it/);
    expect(await said('%PDF-1.7\n1 0 obj')).toMatch(/^This is a PDF, not media\. Export the page/);
  });

  it('is called an archive when the list at its end is cut off or lies', async () => {
    const whole = zip(['Document.archive']);
    expect(await said(whole.subarray(0, 40))).toContain('ZIP archive');
    const lying = Buffer.from(whole);
    lying.writeUInt32LE(0xffffffff, lying.length - 10);
    lying.writeUInt32LE(0xffffffff, lying.length - 6);
    expect(await said(lying)).toContain('ZIP archive');
  });
});

describe('a document', () => {
  it('is known by what is in it, whatever it is called', async () => {
    expect(await said('%PDF-1.7\n1 0 obj', 'Brief')).toBe('document pdf');
    expect(await said(zip(['[Content_Types].xml', 'word/document.xml']), 'brief.docx')).toBe('document docx');
    expect(await said(zip(['ppt/slides/slide1.xml', 'ppt/presentation.xml']), 'guide')).toBe('document pptx');
    expect(await said(zip(['xl/workbook.xml']), 'table.zip')).toBe('document xlsx');
    expect(await said(zip(['mimetype', 'content.xml'], { mimetype: 'application/vnd.oasis.opendocument.text' }), 'brief.odt')).toBe('document odt');
    expect(await said('{\\rtf1\\ansi Hello}', 'notes.rtf')).toBe('document rtf');
    // Laid out in Illustrator, and saved to be read.
    expect(await said('%PDF-1.6\n<xmp:CreatorTool>Adobe Illustrator 29.1</xmp:CreatorTool>', 'guide.pdf')).toBe('document pdf');
  });

  it('that is plain text is one only when it is called so', async () => {
    expect(await said('Remember the milk', 'notes.TXT')).toBe('document txt');
    expect(await said('Name,Text\nMia,Hot', 'reviews.csv')).toBe('document csv');
    expect(await said('Remember the milk', 'CLIPINF.BIM')).toMatch(/^This is a text file/);
    expect(await said('1\n00:00:00,000 --> 00:00:01,000\nHi\n', 'talk.txt')).toBe('subtitles');
  });

  it('is not taken from a service that was asked for something else', async () => {
    expect(await said(zip(['word/document.xml']))).toMatch(/^This is a ZIP archive or an office document/);
    expect(await said('Name,Text')).toMatch(/^This is a text file/);
  });

  it('that cannot be read here says what to save it as', async () => {
    expect(await said(Buffer.from('\xd0\xcf\x11\xe0\xa1\xb1', 'latin1'), 'plan.docx')).toMatch(/protected with a password.+take the password off/);
    expect(await said(Buffer.from('\xd0\xcf\x11\xe0\xa1\xb1', 'latin1'), 'plan.doc')).toMatch(/of the old kind.+\.docx/);
    expect(await said(zip(['Index/Document.iwa', 'preview.jpg']), 'plan.pages')).toMatch(/Pages, Keynote or Numbers.+Export To/);
    expect(await said('{"url":"https://docs.google.com/open?id=1"}', 'plan.gdoc')).toMatch(/only a link.+Download/);
  });
});

it('says when a file is empty', async () => {
  expect(await said('')).toMatch(/^The file is empty\./);
});

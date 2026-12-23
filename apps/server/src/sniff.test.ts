import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { sniff } from './sniff';
import { tempDir } from './testing';

const dir = tempDir('sniff');
let count = 0;
/** What is said about a file with these bytes. */
const said = async (bytes: Buffer | string): Promise<string> => {
  const path = join(dir, `${count++}`);
  writeFileSync(path, bytes);
  return sniff(path).then(({ type }) => type, (error) => `${error.message} ${error.hint}`);
};

/** A ZIP archive that is not packed, as Figma writes them. */
function zip(names: string[]): Buffer {
  const [files, list]: [Buffer[], Buffer[]] = [[], []];
  let at = 0;
  for (const name of names) {
    const body = Buffer.from(`Content of ${name}`);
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

it('says when a file is empty', async () => {
  expect(await said('')).toMatch(/^The file is empty\./);
});

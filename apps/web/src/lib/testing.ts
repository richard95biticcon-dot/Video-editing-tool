/** Files as other programs write them, for the tests of this folder. */
import { crcOf } from './zip';

/** An archive as other programs write it: its parts packed, and a remark at the end. */
export async function zip(parts: Record<string, string | Uint8Array<ArrayBuffer>>): Promise<Uint8Array<ArrayBuffer>> {
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  const list: Uint8Array<ArrayBuffer>[] = [];
  const numbers = (...of: [size: 2 | 4, value: number][]) => {
    const view = new DataView(new ArrayBuffer(of.reduce((sum, [size]) => sum + size, 0)));
    of.reduce((at, [size, value]) => (size === 2 ? view.setUint16(at, value, true) : view.setUint32(at, value, true), at + size), 0);
    return new Uint8Array(view.buffer);
  };
  let at = 0;
  for (const [name, text] of Object.entries(parts)) {
    const letters = new TextEncoder().encode(name);
    const packed = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    const crc = crcOf(typeof text === 'string' ? new TextEncoder().encode(text) : text);
    // The sizes in front are left open, as programs do that write in one go. The list at the end has them.
    pieces.push(numbers([4, 0x04034b50], [2, 20], [2, 8], [2, 8], [4, 0], [4, 0], [4, 0], [4, 0], [2, letters.length], [2, 0]), letters, packed);
    list.push(numbers([4, 0x02014b50], [2, 20], [2, 20], [2, 8], [2, 8], [4, 0], [4, crc], [4, packed.length], [4, text.length], [2, letters.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), letters);
    at += 30 + letters.length + packed.length;
  }
  const length = list.reduce((sum, piece) => sum + piece.length, 0);
  const end = [numbers([4, 0x06054b50], [2, 0], [2, 0], [2, Object.keys(parts).length], [2, Object.keys(parts).length], [4, length], [4, at], [2, 6]), new TextEncoder().encode('remark')];
  return new Uint8Array(await new Blob([...pieces, ...list, ...end]).arrayBuffer());
}

export const letters = (text: string): Uint8Array<ArrayBuffer> => new Uint8Array(new TextEncoder().encode(text));
/** One byte for each letter. */
export const bytes = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(text, (c) => c.charCodeAt(0));

export async function deflated(text: string): Promise<string> {
  const packed = new Uint8Array(await new Response(new Blob([bytes(text)]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  return Array.from(packed, (b) => String.fromCharCode(b)).join('');
}

/** A small PDF with what is set on each page. Its table of contents is missing, as in files that somebody mended. */
export function pdf(pages: readonly string[], { font = '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', more = '', trailer = '' } = {}): Uint8Array<ArrayBuffer> {
  const things = pages.map((content, i) => `${10 + 2 * i} 0 obj <</Type/Page/Parent 2 0 R/Contents ${11 + 2 * i} 0 R>> endobj\n${11 + 2 * i} 0 obj <</Length ${content.length}>>\nstream\n${content}\nendstream endobj`);
  return bytes(`%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${10 + 2 * i} 0 R`).join(' ')}]/Resources<</Font<</F1 3 0 R>>>>>> endobj\n3 0 obj ${font} endobj\n${things.join('\n')}\n${more}\ntrailer <</Root 1 0 R${trailer}>>\n%%EOF`);
}

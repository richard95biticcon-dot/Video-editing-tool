/** ZIP archives without a library. Office files are such archives: the document inside is plain XML. */
import { ApiFailure } from './api';

/** Letters in one part of the file. A small file can unpack to something enormous. */
const MOST = 60_000_000;
const damaged = () => new Error('This is not an archive that can be read.');

export interface Part {
  name: string;
  /** As it lies in the archive. */
  body: Uint8Array<ArrayBuffer>;
  packed: boolean;
  size: number;
  crc: number;
}

const ENTRY = 0x04034b50;
const LISTED = 0x02014b50;
const END = 0x06054b50;

export function partsOf(file: Uint8Array<ArrayBuffer>): Part[] {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  // The list of contents is found from the end, where a remark of up to 64 KB may stand behind it.
  let end = file.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== END) if (--end < file.length - 65_600) end = -1;
  if (end < 0) throw damaged();
  const parts: Part[] = [];
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    if (view.getUint32(at, true) !== LISTED) throw damaged();
    const [method, nameLength] = [view.getUint16(at + 10, true), view.getUint16(at + 28, true)];
    const local = view.getUint32(at + 42, true);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const length = view.getUint32(at + 20, true);
    // Bit 0 of the flags says that it is locked with a password.
    if ((method !== 0 && method !== 8) || view.getUint16(at + 8, true) & 1 || start + length > file.length) throw damaged();
    parts.push({ name: new TextDecoder().decode(file.subarray(at + 46, at + 46 + nameLength)), body: file.subarray(start, start + length), packed: method === 8, size: view.getUint32(at + 24, true), crc: view.getUint32(at + 16, true) });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return parts;
}

/** For parts that are no text. */
export const fileIn = async ({ body, packed }: Part): Promise<Blob> => (packed ? new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : new Blob([body]));

export async function textIn(part: Part): Promise<string> {
  const bytes = new Blob([part.body]).stream();
  const reader = (part.packed ? bytes.pipeThrough(new DecompressionStream('deflate-raw')) : bytes).pipeThrough(new TextDecoderStream()).getReader();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text;
    text += value;
    if (text.length > MOST) {
      await reader.cancel();
      throw new ApiFailure('unsupported', 'This file holds more than can be read here.', 'Keep only the part you need, and save it again.', 0);
    }
  }
}

export function crcOf(bytes: Uint8Array): number {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

/** The archive again. What did not change is taken over as it was packed. */
export function archive(parts: readonly Part[], type: string): Blob {
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  const list: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  const head = (length: number, write: (view: DataView) => void): Uint8Array<ArrayBuffer> => {
    const bytes = new Uint8Array(length);
    write(new DataView(bytes.buffer));
    return bytes;
  };
  for (const { name, body, packed, size, crc } of parts) {
    const letters = new TextEncoder().encode(name);
    /** What both places say about it: version 2.0, names in UTF-8, how it is packed, and the first day this kind of file knows. */
    const facts = (view: DataView, from: number) => {
      view.setUint16(from, 20, true);
      view.setUint16(from + 2, 0x0800, true);
      view.setUint16(from + 4, packed ? 8 : 0, true);
      view.setUint16(from + 8, 0x21, true);
      view.setUint32(from + 10, crc, true);
      view.setUint32(from + 14, body.length, true);
      view.setUint32(from + 18, size, true);
      view.setUint16(from + 22, letters.length, true);
    };
    pieces.push(head(30, (view) => (view.setUint32(0, ENTRY, true), facts(view, 4))), letters, body);
    const start = at;
    list.push(head(46, (view) => (view.setUint32(0, LISTED, true), view.setUint16(4, 20, true), facts(view, 6), view.setUint32(42, start, true))), letters);
    at += 30 + letters.length + body.length;
  }
  const length = list.reduce((sum, piece) => sum + piece.length, 0);
  const end = head(22, (view) => (view.setUint32(0, END, true), view.setUint16(8, parts.length, true), view.setUint16(10, parts.length, true), view.setUint32(12, length, true), view.setUint32(16, at, true)));
  return new Blob([...pieces, ...list, end], { type });
}

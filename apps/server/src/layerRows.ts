/** The rows of one channel of a layer, from top to bottom. They are read and unpacked as they are needed, so a layer of any size takes little memory. */
import type { FileHandle } from 'node:fs/promises';
import { pipeline } from 'node:stream';
import { createInflate } from 'node:zlib';
import { ServerError } from './contracts';

/** Where the values of a channel are in the file, with the two bytes in front that say how they are packed. */
export interface Channel {
  at: number;
  length: number;
}

export interface Shape {
  width: number;
  height: number;
  /** Bytes for one value. */
  bytes: 1 | 2;
  /** The large kind of file, which counts the bytes of a row with four bytes instead of two. */
  large: boolean;
}

export interface Rows {
  /** The values of a row, good until the next call. Rows are asked for in order, and some may be left out. */
  row(y: number): Promise<Uint8Array>;
  close(): void;
}

const WINDOW = 1 << 16;
const NOTHING = Buffer.alloc(0);

export const damaged = (): ServerError => new ServerError('unsupported', 'This Photoshop file is damaged.', 'Open it in Photoshop, save it again, and import the new one.', 415);

export async function readAt(file: FileHandle, at: number, length: number): Promise<Buffer> {
  const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, at);
  if (bytesRead < length) throw damaged();
  return buffer;
}

/** Reads a little more than is asked for, because the next row is usually what is wanted next. */
function ahead(file: FileHandle, end: number): (at: number, length: number) => Promise<Buffer> {
  let from = 0;
  let bytes: Buffer = NOTHING;
  return async (at, length) => {
    if (at < from || at + length > from + bytes.length) {
      bytes = await readAt(file, at, Math.min(Math.max(length, WINDOW), end - at));
      from = at;
    }
    return bytes.subarray(at - from, at - from + length);
  };
}

/** Undoes PackBits: a count below 128 stands before that many values and one more, a count above it before one value that repeats. */
export function unpack(packed: Uint8Array, out: Uint8Array): void {
  let to = 0;
  for (let at = 0; at < packed.length; ) {
    const count = packed[at++]!;
    if (count === 128) continue;
    const length = count < 128 ? count + 1 : 257 - count;
    if (to + length > out.length || at + (count < 128 ? length : 1) > packed.length) throw damaged();
    if (count > 128) out.fill(packed[at++]!, to, to + length);
    else for (let i = 0; i < length; i++) out[to + i] = packed[at++]!;
    to += length;
  }
  if (to < out.length) throw damaged();
}

/** Undoes "with prediction": every value was stored as its distance to the one before it. */
export function undoDistance(row: Uint8Array, bytes: 1 | 2): void {
  if (bytes === 1) {
    for (let i = 1; i < row.length; i++) row[i] = row[i]! + row[i - 1]!;
    return;
  }
  for (let i = 3; i < row.length; i += 2) {
    const value = (row[i - 1]! << 8) + row[i]! + (row[i - 3]! << 8) + row[i - 2]!;
    row[i - 1] = value >> 8;
    row[i] = value;
  }
}

async function* pieces(file: FileHandle, at: number, length: number): AsyncGenerator<Buffer> {
  for (const end = at + length; at < end; at += WINDOW) yield readAt(file, at, Math.min(WINDOW, end - at));
}

function plain(file: FileHandle, start: number, room: number, size: number, { height }: Shape): Rows {
  if (size * height > room) throw damaged();
  const read = ahead(file, start + room);
  return { row: (y) => read(start + y * size, size), close: () => undefined };
}

async function packed(file: FileHandle, start: number, room: number, size: number, { height, large }: Shape): Promise<Rows> {
  const digits = large ? 4 : 2;
  if (height * digits > room) throw damaged();
  const lengths = await readAt(file, start, height * digits);
  const end = start + room;
  const read = ahead(file, end);
  const out = new Uint8Array(size);
  let next = 0;
  let at = start + lengths.length;
  return {
    async row(y) {
      let length = 0;
      for (; next <= y; next++) {
        at += length;
        length = lengths.readUIntBE(next * digits, digits);
        // The worst way to pack takes two bytes for one. More than that is not a picture.
        if (at + length > end || length > size * 2 + 128) throw damaged();
      }
      unpack(await read(at, length), out);
      at += length;
      return out;
    },
    close: () => undefined,
  };
}

function zipped(file: FileHandle, start: number, room: number, size: number, bytes: 1 | 2, distances: boolean): Rows {
  // What goes wrong in here is noticed where the rows are read.
  const source = pipeline(pieces(file, start, room), createInflate(), () => undefined);
  const parts = source[Symbol.asyncIterator]() as AsyncIterator<Buffer>;
  const out = new Uint8Array(size);
  let rest: Buffer = NOTHING;
  let next = 0;
  const fill = async () => {
    for (let to = 0; to < size; ) {
      if (!rest.length) {
        const part = await parts.next().catch(() => { throw damaged(); });
        if (part.done) throw damaged();
        rest = part.value;
      }
      const length = Math.min(rest.length, size - to);
      out.set(rest.subarray(0, length), to);
      rest = rest.subarray(length);
      to += length;
    }
  };
  return {
    async row(y) {
      for (; next <= y; next++) await fill();
      if (distances) undoDistance(out, bytes);
      return out;
    },
    close: () => { source.destroy(); },
  };
}

export async function openRows(file: FileHandle, { at, length }: Channel, shape: Shape): Promise<Rows> {
  if (length < 2) throw damaged();
  const packing = (await readAt(file, at, 2)).readUInt16BE(0);
  const [start, room, size] = [at + 2, length - 2, shape.width * shape.bytes];
  if (packing === 0) return plain(file, start, room, size, shape);
  if (packing === 1) return packed(file, start, room, size, shape);
  if (packing === 2 || packing === 3) return zipped(file, start, room, size, shape.bytes, packing === 3);
  throw damaged();
}

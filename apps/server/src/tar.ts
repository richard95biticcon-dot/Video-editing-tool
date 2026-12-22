/** The part of the tar format that a project file needs: plain files with short names, of any size. Every system can unpack it. */
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';

const BLOCK = 512;
const CHUNK = 1 << 20;
const SIZE_AT = 124;
const SUM_AT = 148;
const TYPE_AT = 156;
/** The largest number that fits into the eleven digits of the old format. */
const OCTAL_MAX = 8 ** 11 - 1;

export interface TarFile {
  name: string;
  size: number;
  /** What is in it, or where it is on the disk. */
  from: Buffer | string;
}

export interface Unpacked {
  name: string;
  size: number;
  /** Has to be read to its end before the next file comes. */
  body: AsyncIterable<Buffer>;
}

/** The archive is damaged, cut off, or none at all. */
export class TarError extends Error {}

const padded = (size: number): number => Math.ceil(size / BLOCK) * BLOCK;
export const tarSize = (files: Pick<TarFile, 'size'>[]): number => files.reduce((sum, { size }) => sum + BLOCK + padded(size), 2 * BLOCK);

/** The sum of all bytes, with the place of the sum itself counted as spaces. */
const sumOf = (block: Buffer): number => block.reduce((sum, byte, at) => sum + (at >= SUM_AT && at < SUM_AT + 8 ? 32 : byte), 0);

function headerOf(name: string, size: number, seconds: number): Buffer {
  const block = Buffer.alloc(BLOCK);
  if (Buffer.byteLength(name) > 100) throw new Error(`"${name}" is too long for an archive.`);
  const digits = (value: number, at: number, length: number) => block.write(`${value.toString(8).padStart(length - 1, '0')}\0`, at, 'latin1');
  block.write(name, 0);
  digits(0o644, 100, 8);
  digits(0, 108, 8);
  digits(0, 116, 8);
  if (size <= OCTAL_MAX) digits(size, SIZE_AT, 12);
  else {
    // Files from 8 GB on: the size as a plain number, marked by the first bit. GNU tar, macOS and Python read it too.
    block[SIZE_AT] = 0x80;
    block.writeBigUInt64BE(BigInt(size), SIZE_AT + 4);
  }
  digits(seconds, 136, 12);
  block.write('0ustar\x0000', TYPE_AT, 'latin1');
  block.write(`${sumOf(block.fill(' ', SUM_AT, SUM_AT + 8)).toString(8).padStart(6, '0')}\0 `, SUM_AT, 'latin1');
  return block;
}

/** Sends the files one after another. It breaks off when one is not as long as it was said to be, because everything behind it would be unreadable. */
export function tar(files: TarFile[], now = Date.now()): Readable {
  return Readable.from((async function* () {
    for (const { name, size, from } of files) {
      yield headerOf(name, size, Math.floor(now / 1000));
      let sent = 0;
      const body: AsyncIterable<Buffer> | Buffer[] = Buffer.isBuffer(from) ? [from] : size ? createReadStream(from, { end: size - 1, highWaterMark: CHUNK }) : [];
      for await (const chunk of body) {
        sent += chunk.length;
        yield chunk;
      }
      if (sent !== size) throw new TarError(`"${name}" changed while it was read.`);
      if (padded(size) > size) yield Buffer.alloc(padded(size) - size);
    }
    yield Buffer.alloc(2 * BLOCK);
  })(), { objectMode: false, highWaterMark: CHUNK });
}

/** Hands out bytes in the lengths they are asked for, however they arrive. */
class Bytes {
  private readonly source: AsyncIterator<Buffer>;
  private rest: Buffer = Buffer.alloc(0);

  constructor(source: AsyncIterable<Buffer>) {
    this.source = source[Symbol.asyncIterator]();
  }

  async *next(length: number): AsyncGenerator<Buffer> {
    for (let left = length; left > 0;) {
      if (!this.rest.length) {
        const { value, done } = await this.source.next();
        if (done) throw new TarError('It ends too early.');
        this.rest = value;
        continue;
      }
      const part = this.rest.subarray(0, left);
      this.rest = this.rest.subarray(part.length);
      left -= part.length;
      yield part;
    }
  }

  async take(length: number): Promise<Buffer> {
    const parts: Buffer[] = [];
    for await (const part of this.next(length)) parts.push(part);
    return Buffer.concat(parts);
  }
}

function readHeader(block: Buffer): { name: string; size: number } {
  const text = (at: number, length: number) => block.toString('utf8', at, at + length).replace(/\0.*$/s, '');
  const size = block[SIZE_AT]! & 0x80 ? Number(block.readBigUInt64BE(SIZE_AT + 4)) : parseInt(text(SIZE_AT, 12), 8);
  if (parseInt(text(SUM_AT, 8), 8) !== sumOf(block) || !Number.isSafeInteger(size)) throw new TarError('It is damaged.');
  if (block[TYPE_AT] !== 48) throw new TarError('It holds something else than files.');
  return { name: text(0, 100), size };
}

/** The files of an archive while it is still arriving. */
export async function* untar(source: AsyncIterable<Buffer>): AsyncGenerator<Unpacked> {
  const bytes = new Bytes(source);
  for (;;) {
    const block = await bytes.take(BLOCK);
    if (block.every((byte) => !byte)) return;
    const { name, size } = readHeader(block);
    let left = size;
    const body = (async function* () {
      for await (const part of bytes.next(size)) {
        left -= part.length;
        yield part;
      }
    })();
    yield { name, size, body };
    if (left) throw new Error(`"${name}" was not read to its end.`);
    await bytes.take(padded(size) - size);
  }
}

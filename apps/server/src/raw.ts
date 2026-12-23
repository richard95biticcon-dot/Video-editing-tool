/**
 * Photos as the sensor of a camera saw them. Only a program that knows the camera can make a picture of that. But every camera also keeps the finished
 * one inside, as the JPEG that its own screen shows, and that is the one used here.
 */
import { mkdtemp, open, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exifTags, head, jpegExif, type Exif } from './still';

/** Where the picture lies in the file. */
export interface Inside {
  at: number;
  length: number;
}

const LARGEST_FILE = 500e6;
/** Pixels on the longer side. Anything smaller is for the list of photos on the camera. */
const SMALLEST = 1000;
const START = Buffer.from([0xff, 0xd8, 0xff]);
const MAKERS: [name: string, ending: string][] = [['NIKON', 'nef'], ['SONY', 'arw'], ['PENTAX', 'pef'], ['RICOH', 'pef'], ['SAMSUNG', 'srw']];

const text = (b: Buffer, at: number, length: number): string => b.toString('latin1', at, at + length);

/** The ending that belongs to a photo that begins like this, or null when it is no camera RAW. Most of them call themselves a TIFF. */
export function rawKind(b: Buffer): string | null {
  const tag = text(b, 0, 4);
  if (text(b, 0, 11) === 'FUJIFILMCCD') return 'raf';
  if (tag === 'IIRO' || tag === 'IIRS' || tag === 'MMOR') return 'orf';
  if (tag === 'IIU\0') return 'rw2';
  if (text(b, 4, 8) === 'ftypcrx ') return 'cr3';
  if (tag !== 'II*\0' && tag !== 'MM\0*') return null;
  if (text(b, 8, 2) === 'CR') return 'cr2';
  const little = tag === 'II*\0';
  const u16 = (at: number) => (at + 2 > b.length ? 0 : little ? b.readUInt16LE(at) : b.readUInt16BE(at));
  const u32 = (at: number) => (at + 4 > b.length ? 0 : little ? b.readUInt32LE(at) : b.readUInt32BE(at));
  const list = u32(4);
  /** Where the value of each tag of the first picture stands. */
  const tags = new Map(Array.from({ length: Math.min(u16(list), 500) }, (_, i) => list + 2 + i * 12).map((at) => [u16(at), at + 8]));
  const [version, small, more, colours, maker] = [0xc612, 0x00fe, 0x014a, 0x0106, 0x010f].map((id) => tags.get(id));
  if (version) return 'dng';
  // A finished TIFF begins with its picture. These begin with a small one that points at others, or with the bare values of the sensor.
  if (!(small && more && u32(small) & 1) && !(colours && [32803, 34892].includes(u16(colours)))) return null;
  const name = maker ? text(b, u32(maker), 20).toUpperCase() : '';
  return MAKERS.find(([start]) => name.startsWith(start))?.[1] ?? 'raw';
}

interface Found extends Inside {
  width: number;
  height: number;
}

/** The JPEG that begins here, if it is one to look at. What a sensor saw is often packed the same way, without loss, and no program would show that. */
function jpegAt(b: Buffer, from: number): Found | null {
  let size: Pick<Found, 'width' | 'height'> | null = null;
  for (let at = from + 2; at + 1 < b.length; ) {
    if (b[at] !== 0xff) return null;
    const mark = b[at + 1]!;
    if (mark === 0xff) {
      at++;
      continue;
    }
    if (mark === 0xd9) return size && { at: from, length: at + 2 - from, ...size };
    if (at + 9 > b.length || (mark > 0xc2 && mark < 0xd0 && ![0xc4, 0xc8, 0xcc].includes(mark))) return null;
    if (mark >= 0xc0 && mark <= 0xc2) size = { height: b.readUInt16BE(at + 5), width: b.readUInt16BE(at + 7) };
    at += 2 + b.readUInt16BE(at + 2);
    if (mark !== 0xda) continue;
    // Up to the next mark that is not part of the picture itself.
    for (at = b.indexOf(0xff, at); at >= 0 && (b[at + 1] === 0 || (b[at + 1]! >= 0xd0 && b[at + 1]! <= 0xd7)); ) at = b.indexOf(0xff, at + 2);
    if (at < 0) return null;
  }
  return null;
}

/** The largest finished picture in a camera RAW photo. Null when there is only a small one, or none. */
export async function pictureIn(path: string): Promise<Inside | null> {
  if ((await stat(path)).size > LARGEST_FILE) return null;
  const b = await readFile(path);
  const found: Found[] = [];
  for (let at = b.indexOf(START); at >= 0; ) {
    const picture = jpegAt(b, at);
    if (picture) found.push(picture);
    at = b.indexOf(START, at + (picture?.length ?? 1));
  }
  // Some converters cut the photo into many tiles of one size, and each of those is a JPEG as well.
  const whole = found.filter((one) => found.filter((other) => other.width === one.width && other.height === one.height).length < 4);
  const [best] = whole.sort((one, other) => other.width * other.height - one.width * one.height || other.length - one.length);
  return best && Math.max(best.width, best.height) >= SMALLEST ? { at: best.at, length: best.length } : null;
}

/** Lets ffmpeg read the picture as a file of its own. */
export async function withPicture<T>(path: string, { at, length }: Inside, work: (jpeg: string) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), 'cutroom-raw-'));
  try {
    const file = await open(path, 'r');
    try {
      const { buffer } = await file.read(Buffer.alloc(length), 0, length, at);
      await writeFile(join(folder, 'photo.jpg'), buffer);
    } finally {
      await file.close();
    }
    return await work(join(folder, 'photo.jpg'));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** How the camera was held, and when. */
export async function rawExif(path: string): Promise<Exif | null> {
  const b = await head(path);
  const kind = rawKind(b);
  if (kind === 'raf') {
    const exif = jpegExif(b.subarray(b.readUInt32BE(84)));
    return exif && exifTags(exif);
  }
  if (kind !== 'cr3') return exifTags(b);
  // Canon keeps one list for the picture and one for the exposure, each as if it were a file of its own.
  const [picture, exposure] = ['CMT1', 'CMT2'].map((name) => b.indexOf(name, 0, 'latin1')).map((at) => (at < 0 ? null : exifTags(b.subarray(at + 4))));
  return { orientation: picture?.orientation ?? 1, ...(exposure?.taken ? { taken: exposure.taken } : {}) };
}

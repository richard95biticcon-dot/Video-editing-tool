/**
 * Photos from phones. A HEIC file keeps a photo as many small pictures and says in its boxes how they become the one to show.
 * Most versions of ffmpeg only see one of the small ones, so the boxes are read here and ffmpeg gets all of them as frames.
 */
import { mkdtemp, open, rm, writeFile, type FileHandle } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ServerError } from './contracts';
import { exifTags, type Exif } from './still';

export interface Photo {
  /** As it is shown, after turning. */
  width: number;
  height: number;
  /** Filters that turn it upright. */
  turn: string;
  /** What the file says about its colours, in the words of ffmpeg. It counts more than what the pictures inside say. */
  colour: { color_primaries?: string; color_transfer?: string; color_space?: string };
  /** It says that it is see-through. */
  clear: boolean;
  /** The parts, row by row, how much of them is shown, and whether their values use the full range. Missing when they are not stored as H.265. */
  tiles?: { cols: number; rows: number; width: number; height: number; range?: 'pc' | 'tv' };
}

interface Box {
  type: string;
  body: Buffer;
}

/** The colours of a phone screen, which show more than BT.709. */
export const P3 = 'smpte432';
const MAX_META = 8e6;
const MAX_TILES = 4096;
const MAX_PICTURE = 400e6;
/** A few bytes can announce a list of any length, and a thousand entries can point at the same long stretch. A photo has some hundred entries in all of its lists. */
const MAX_ENTRIES = 200_000;
const MAX_EXIF = 8e6;
/** How a photo is put together takes a dozen bytes. */
const MAX_PLAN = 64;
const START = Buffer.from([0, 0, 0, 1]);
const damaged = (): ServerError => new ServerError('unsupported', 'This photo is damaged.', 'Copy it from the phone again, or export it as JPEG.', 415);

/** Reads numbers one after the other. */
class Reader {
  at = 0;
  constructor(private readonly bytes: Buffer) {}

  number(length: number): number {
    if (this.at + length > this.bytes.length) throw damaged();
    const value = length === 8 ? Number(this.bytes.readBigUInt64BE(this.at)) : length ? this.bytes.readUIntBE(this.at, length) : 0;
    this.at += length;
    return value;
  }

  bytesOf(length: number): Buffer {
    if (length < 0 || this.at + length > this.bytes.length) throw damaged();
    return this.bytes.subarray(this.at, (this.at += length));
  }
}

function boxes(bytes: Buffer): Box[] {
  const found: Box[] = [];
  for (const r = new Reader(bytes); r.at + 8 <= bytes.length; ) {
    const from = r.at;
    let size = r.number(4);
    const type = r.bytesOf(4).toString('latin1');
    if (size === 1) size = r.number(8);
    const end = size ? from + size : bytes.length;
    if (end < r.at || found.length > MAX_ENTRIES) throw damaged();
    found.push({ type, body: r.bytesOf(end - r.at) });
  }
  return found;
}

const inside = (list: Box[], type: string): Buffer | undefined => list.find((b) => b.type === type)?.body;

/** The box with all descriptions. It may stand behind the picture itself, so the file is not read from its start to there. */
async function readMeta(file: FileHandle): Promise<Buffer> {
  const { size: end } = await file.stat();
  for (let at = 0; at + 8 <= end; ) {
    const head = await read(file, at, Math.min(16, end - at));
    const r = new Reader(head);
    let size = r.number(4);
    const type = r.bytesOf(4).toString('latin1');
    if (size === 1) size = r.number(8);
    size ||= end - at;
    if (size < r.at) throw damaged();
    if (type === 'meta') {
      if (size > MAX_META) throw damaged();
      return read(file, at + r.at, size - r.at);
    }
    at += size;
  }
  throw damaged();
}

async function read(file: FileHandle, at: number, length: number): Promise<Buffer> {
  const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, at);
  if (bytesRead < length) throw damaged();
  return buffer;
}

/** The items of a file with everything that is said about them. */
class Items {
  readonly primary: number;
  private readonly types = new Map<number, string>();
  private readonly tiles = new Map<number, number[]>();
  private readonly properties = new Map<number, Box[]>();
  private readonly places = new Map<number, { inData: boolean; extents: [at: number, length: number][] }>();
  private readonly data: Buffer;
  private room = MAX_ENTRIES;
  /** Whether anything in the file describes transparency. */
  readonly clear: boolean;

  constructor(meta: Buffer, private readonly file: FileHandle) {
    const all = boxes(meta.subarray(4));
    this.data = inside(all, 'idat') ?? Buffer.alloc(0);
    const first = inside(all, 'pitm');
    if (!first) throw damaged();
    this.primary = new Reader(first.subarray(4)).number(first[0] ? 4 : 2);
    this.readTypes(inside(all, 'iinf') ?? Buffer.alloc(8));
    this.readReferences(inside(all, 'iref'));
    const known = boxes(inside(all, 'iprp') ?? Buffer.alloc(0));
    this.readProperties(boxes(inside(known, 'ipco') ?? Buffer.alloc(0)), known.filter((b) => b.type === 'ipma').map((b) => b.body));
    this.readPlaces(inside(all, 'iloc') ?? Buffer.alloc(8));
    this.clear = meta.includes('auxiliary:alpha') || meta.includes('hevc:2015:auxid:1');
  }

  type = (id: number): string => this.types.get(id) ?? '';
  firstOf = (type: string): number | undefined => [...this.types].find(([, own]) => own === type)?.[0];
  partsOf = (id: number): number[] => this.tiles.get(id) ?? [];
  about = (id: number): Box[] => this.properties.get(id) ?? [];

  /** What an item takes, known before any of it is read. */
  sizeOf = (id: number): number => this.places.get(id)?.extents.reduce((sum, [, length]) => sum + length, 0) ?? 0;

  async bytes(id: number, most = MAX_PICTURE): Promise<Buffer> {
    const place = this.places.get(id);
    if (!place?.extents.length || this.sizeOf(id) > most) throw damaged();
    const parts = await Promise.all(place.extents.map(([at, length]) => (place.inData ? new Reader(this.data.subarray(at)).bytesOf(length) : read(this.file, at, length))));
    return Buffer.concat(parts);
  }

  private entries(count: number): number {
    if ((this.room -= count) < 0) throw damaged();
    return count;
  }

  private readTypes(b: Buffer): void {
    for (const { type, body } of boxes(b.subarray(b[0] ? 8 : 6))) {
      if (type !== 'infe' || body[0]! < 2) continue;
      const r = new Reader(body.subarray(4));
      const id = r.number(body[0] === 2 ? 2 : 4);
      r.number(2);
      this.types.set(id, r.bytesOf(4).toString('latin1'));
    }
  }

  private readReferences(b: Buffer | undefined): void {
    if (!b) return;
    const width = b[0] ? 4 : 2;
    for (const { type, body } of boxes(b.subarray(4))) {
      if (type !== 'dimg') continue;
      const r = new Reader(body);
      const from = r.number(width);
      this.tiles.set(from, Array.from({ length: this.entries(r.number(2)) }, () => r.number(width)));
    }
  }

  private readProperties(list: Box[], tables: Buffer[]): void {
    for (const table of tables) {
      const r = new Reader(table.subarray(4));
      const large = table[3]! & 1;
      for (let count = this.entries(r.number(4)); count > 0; count--) {
        const id = r.number(table[0] ? 4 : 2);
        const mine = Array.from({ length: r.number(1) }, () => (large ? r.number(2) & 0x7fff : r.number(1) & 0x7f));
        this.properties.set(id, mine.flatMap((index) => list[index - 1] ?? []));
      }
    }
  }

  private readPlaces(b: Buffer): void {
    const version = b[0]!;
    const r = new Reader(b.subarray(4));
    const [a, c] = [r.number(1), r.number(1)];
    const [offset, length, base, index] = [a >> 4, a & 15, c >> 4, version ? c & 15 : 0];
    const width = version < 2 ? 2 : 4;
    for (let count = this.entries(r.number(width)); count > 0; count--) {
      const id = r.number(width);
      const method = version ? r.number(2) & 15 : 0;
      r.number(2);
      const start = r.number(base);
      const extents = Array.from({ length: this.entries(r.number(2)) }, (): [number, number] => {
        r.number(index);
        return [start + r.number(offset), r.number(length)];
      });
      if (method < 2) this.places.set(id, { inData: method === 1, extents });
    }
  }
}

interface Read extends Photo {
  parts: number[];
}

async function examine(items: Items): Promise<Read> {
  const { primary } = items;
  const isGrid = items.type(primary) === 'grid';
  const parts = isGrid ? items.partsOf(primary) : [primary];
  const mine = items.about(primary);
  let shown = size(mine);
  let grid = { cols: 1, rows: 1 };
  if (isGrid) {
    const r = new Reader(await items.bytes(primary, MAX_PLAN));
    r.number(1);
    const width = r.number(1) & 1 ? 4 : 2;
    grid = { rows: r.number(1) + 1, cols: r.number(1) + 1 };
    shown = { width: r.number(width), height: r.number(width) };
    if (grid.rows * grid.cols !== parts.length || parts.length > MAX_TILES) throw damaged();
  }
  if (!shown.width || !shown.height) throw damaged();
  // In the order they are listed, which is the order they have to be done in.
  const turns = mine.flatMap(({ type, body }) => (type === 'irot' ? TURNS[body[0]! & 3]! : type === 'imir' ? (body[0]! & 1 ? ['hflip'] : ['vflip']) : []));
  const sideways = turns.filter((t) => t.startsWith('transpose')).length % 2 === 1;
  const { range, ...colour } = coloursOf([...items.about(parts[0]!), ...mine].filter((b) => b.type === 'colr').map((b) => b.body));
  return {
    parts, clear: items.clear, turn: turns.join(','), colour,
    width: sideways ? shown.height : shown.width, height: sideways ? shown.width : shown.height,
    ...(parts.every((id) => items.type(id) === 'hvc1') ? { tiles: { ...grid, ...shown, ...(range ? { range } : {}) } } : {}),
  };
}

/** Quarter turns against the clock. */
const TURNS: string[][] = [[], ['transpose=cclock'], ['hflip', 'vflip'], ['transpose=clock']];

function size(properties: Box[]): { width: number; height: number } {
  const r = new Reader(inside(properties, 'ispe') ?? Buffer.alloc(12));
  r.number(4);
  return { width: r.number(4), height: r.number(4) };
}

const PRIMARIES: Record<number, string> = { 1: 'bt709', 9: 'bt2020', 12: P3 };
const TRANSFER: Record<number, string> = { 1: 'bt709', 13: 'iec61966-2-1', 16: 'smpte2084', 18: 'arib-std-b67' };
const MATRIX: Record<number, string> = { 1: 'bt709', 5: 'bt470bg', 6: 'smpte170m', 9: 'bt2020nc' };

/** Told by numbers, or by a colour profile. The screens of phones are known by the name in it, which has one or two bytes per letter. */
function coloursOf(descriptions: Buffer[]): Photo['colour'] & { range?: 'pc' | 'tv' } {
  return Object.assign({}, ...descriptions.map((body) => {
    if (body.toString('latin1', 0, 4) !== 'nclx') return Buffer.from(body.filter((byte) => byte !== 0)).includes('Display P3') ? { color_primaries: P3 } : {};
    const r = new Reader(body.subarray(4));
    const [color_primaries, color_transfer, color_space] = [PRIMARIES[r.number(2)], TRANSFER[r.number(2)], MATRIX[r.number(2)]];
    return { ...(color_primaries && { color_primaries }), ...(color_transfer && { color_transfer }), ...(color_space && { color_space }), range: r.number(1) >> 7 ? 'pc' : 'tv' };
  }));
}

/** What an AVIF or HEIC file says about itself. */
export async function readPhoto(path: string): Promise<Photo> {
  const file = await open(path, 'r');
  try {
    const { parts: _parts, ...photo } = await examine(new Items(await readMeta(file), file));
    return photo;
  } finally {
    await file.close();
  }
}

/** What the camera wrote into an AVIF or HEIC file. The block begins with how far it is to its first word. */
export async function photoExif(path: string): Promise<Exif | null> {
  const file = await open(path, 'r');
  try {
    const items = new Items(await readMeta(file), file);
    const id = items.firstOf('Exif');
    if (id === undefined) return null;
    const block = await items.bytes(id, MAX_EXIF);
    return block.length < 4 ? null : exifTags(block.subarray(4 + block.readUInt32BE(0)));
  } finally {
    await file.close();
  }
}

/** Gives `work` a file in which every tile is one frame of H.265. It is gone afterwards. */
export async function withTiles<T>(path: string, work: (stream: string) => Promise<T>): Promise<T> {
  const file = await open(path, 'r');
  const folder = await mkdtemp(join(tmpdir(), 'cutroom-photo-'));
  try {
    const items = new Items(await readMeta(file), file);
    const { parts } = await examine(items);
    const settings = parts.map((id) => inside(items.about(id), 'hvcC'));
    // They share one set of settings. Files in which they do not are not made by phones.
    if (!settings[0] || settings.some((s) => !s?.equals(settings[0]!))) throw damaged();
    if (parts.reduce((sum, id) => sum + items.sizeOf(id), 0) > MAX_PICTURE) throw damaged();
    const pictures: Buffer[] = [];
    for (const id of parts) pictures.push(await items.bytes(id));
    const stream = join(folder, 'tiles.hevc');
    await writeFile(stream, Buffer.concat([...setup(settings[0]), ...pictures.flatMap((p) => units(p, (settings[0]![21]! & 3) + 1))]));
    return await work(stream);
  } finally {
    await file.close();
    await rm(folder, { recursive: true, force: true });
  }
}

/** The settings of the decoder, which the file keeps apart from the pictures. */
function setup(settings: Buffer): Buffer[] {
  const r = new Reader(settings);
  r.bytesOf(22);
  return Array.from({ length: r.number(1) }, () => {
    r.number(1);
    return Array.from({ length: r.number(2) }, () => [START, r.bytesOf(r.number(2))]).flat();
  }).flat();
}

/** In the file every piece is preceded by its length, in a stream by a mark. */
function units(picture: Buffer, lengthBytes: number): Buffer[] {
  const found: Buffer[] = [];
  for (const r = new Reader(picture); r.at < picture.length; ) found.push(START, r.bytesOf(r.number(lengthBytes)));
  return found;
}

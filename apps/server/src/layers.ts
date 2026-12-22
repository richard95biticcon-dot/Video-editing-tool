/**
 * The layers of a Photoshop file, read after the description of the format that Adobe publishes. Photoshop keeps a finished picture of nearly every
 * layer, also of texts, shapes and smart objects, and that picture is what is used. What it works out itself each time (adjustment layers, effects,
 * Blend If) is not in the file as a picture. It is named, so that people know what is missing, and never imitated.
 */
import type { LayerKind } from '@cutroom/core';
import { open, type FileHandle } from 'node:fs/promises';
import { ServerError } from './contracts';
import { blendOf, NORMAL, type Blend } from './layerBlend';
import { boardIn, colourIn, effectsIn, factsOf, filtersIn, Piece, type Rgb } from './layerFacts';
import { damaged, readAt, type Channel } from './layerRows';

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Mask {
  rect: Rect;
  channel: Channel;
  /** What holds outside of its rectangle: 1 shows the layer, 0 hides it. */
  outside: number;
  /** 1 is full strength. */
  density: number;
  inverted: boolean;
}

export interface Layer {
  /** Its number in the file, counted from the bottom. */
  id: number;
  name: string;
  kind: LayerKind;
  /** Its own eye. A layer in a group whose eye is closed is not seen either. */
  shown: boolean;
  /** 0 to 1, with what Photoshop calls fill. */
  opacity: number;
  blend: Blend;
  /** Only seen where the layer below it is. */
  clipped: boolean;
  rect: Rect;
  /** By number: colours from 0 up, -1 for what is see-through. */
  channels: Map<number, Channel>;
  mask?: Mask;
  /** Of a layer that is one colour all over, and has no picture for that reason. */
  colour?: Rgb;
  /** What Photoshop shows and the picture does not have. */
  lacks: string[];
  /** The filters of a smart object. They are in its picture as they were when the file was saved. */
  filters?: string[];
  /** What a group holds, from the bottom up. */
  layers?: Layer[];
  /** Of an artboard: the part of the design it is. Nothing on it is seen outside of that. */
  board?: Rect;
}

export interface LayeredFile {
  file: FileHandle;
  width: number;
  height: number;
  /** Bytes for one value. */
  bytes: 1 | 2;
  colours: 'grey' | 'rgb' | 'cmyk';
  /** The large kind of file, for more than 30000 points or two gigabytes. */
  large: boolean;
  /** From the bottom up. */
  layers: Layer[];
  /** The description of its colours, as it is stored in pictures of any kind. */
  profile?: Buffer;
  /** There is a picture of all layers together. Photoshop can be told to leave it out, and puts a page with a few words about that in its place. */
  whole: boolean;
  close(): Promise<void>;
}

const MAX_SIDE = 300_000;
/** Points of one layer. Far beyond any design, and what unpacking a crafted file is held to. */
const MAX_LAYER = 1.2e9;
/** Photoshop nests ten groups. */
const MAX_DEPTH = 24;
const MAX_PIECE = 1 << 24;
const WINDOW = 1 << 16;
/** The fewest bytes that can describe a layer. */
const LEAST = 34;

const COLOURS = new Map<number, LayeredFile['colours']>([[1, 'grey'], [8, 'grey'], [3, 'rgb'], [4, 'cmyk']]);
const DEPTHS = new Set([1, 8, 16, 32]);
/** Bitmap, indexed and multichannel pictures. They never have layers. */
const FLAT = new Set([0, 2, 7]);
/** Blocks that give their length with eight bytes in the large kind of file. */
const LONG = new Set(['LMsk', 'Lr16', 'Lr32', 'Layr', 'Mt16', 'Mt32', 'Mtrn', 'Alph', 'FMsk', 'lnk2', 'FEid', 'FXid', 'PxSD']);

const ADJUSTMENTS = new Map([
  ['levl', 'Levels'], ['curv', 'Curves'], ['expA', 'Exposure'], ['vibA', 'Vibrance'], ['hue ', 'Hue/Saturation'], ['hue2', 'Hue/Saturation'], ['blnc', 'Color Balance'],
  ['blwh', 'Black & White'], ['phfl', 'Photo Filter'], ['mixr', 'Channel Mixer'], ['clrL', 'Color Lookup'], ['nvrt', 'Invert'], ['post', 'Posterize'], ['thrs', 'Threshold'],
  ['grdm', 'Gradient Map'], ['selc', 'Selective Color'], ['brit', 'Brightness/Contrast'], ['CgEd', 'Brightness/Contrast'],
]);

/** Goes through the file once. Every length it gives is held against the part it stands in, so none can lead past the end or ask for endless memory. */
class Walk {
  at = 0;
  private window: Buffer = Buffer.alloc(0);
  private from = 0;
  constructor(private readonly file: FileHandle, private readonly size: number, private end = size) {}

  get left(): number {
    return this.end - this.at;
  }

  async take(length: number): Promise<Piece> {
    if (!(length <= this.left && length <= MAX_PIECE)) throw damaged();
    if (this.at < this.from || this.at + length > this.from + this.window.length) {
      this.window = await readAt(this.file, this.at, Math.min(Math.max(length, WINDOW), this.size - this.at));
      this.from = this.at;
    }
    const start = this.at - this.from;
    this.at += length;
    return new Piece(this.window.subarray(start, start + length));
  }

  async number(length: 1 | 2 | 4 | 8): Promise<number> {
    return (await this.take(length)).number(length);
  }

  skip(length: number): void {
    if (!(length <= this.left)) throw damaged();
    this.at += length;
  }

  /** Lets `inside` see the next `length` bytes only, and goes on behind them however much of it was read. */
  async within<T>(length: number, inside: () => Promise<T>): Promise<T> {
    if (!(length <= this.left)) throw damaged();
    const [outer, next] = [this.end, this.at + length];
    this.end = next;
    const result = await inside();
    [this.end, this.at] = [outer, next];
    return result;
  }

  /** The named blocks that newer versions of Photoshop add. Some are filled up to an even length or a multiple of four without saying so. */
  async blocks(large: boolean, seen: (key: string, length: number) => Promise<void>): Promise<void> {
    while (this.left >= 12) {
      const head = await this.take(Math.min(this.left, 15));
      const skipped = [0, 1, 2, 3].find((i) => /^8B(IM|64)/.test(head.bytes.toString('latin1', i, i + 4)));
      if (skipped === undefined) return;
      this.at += skipped - head.bytes.length;
      const [sign, key] = [(await this.take(4)).text(4), (await this.take(4)).text(4)];
      const length = await this.number(large && (sign === '8B64' || LONG.has(key)) ? 8 : 4);
      await this.within(length, () => seen(key, length));
    }
  }
}

const rectOf = (p: Piece): Rect => {
  const [top, left, bottom, right] = [p.signed(4), p.signed(4), p.signed(4), p.signed(4)];
  if (right < left || bottom < top || right - left > MAX_SIDE || bottom - top > MAX_SIDE || (right - left) * (bottom - top) > MAX_LAYER) throw damaged();
  return { left, top, right, bottom };
};
export const isEmpty = ({ left, top, right, bottom }: Rect): boolean => right <= left || bottom <= top;

/** The old place for a name has no word on how its letters are written. Photoshop means those of the Mac, other programs mostly UTF-8. */
function oldName(bytes: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('macintosh').decode(bytes);
  }
}
const tidy = (name: string): string => name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, 120).replace(/[\ud800-\udbff]$/, '');

interface Found extends Layer {
  /** What a record is when it is no layer: where a group begins (3) or its name and settings (1 and 2). Groups stand in the file from the bottom up. */
  fence: number;
  /** The colour behind everything on an artboard. */
  back?: Rgb;
}

/** A mask lies over the whole design. When one is not tied to its layer, some programs count its place from the layer instead. */
function maskRect(rect: Rect, flags: number, layer: Rect): Rect {
  const near = { left: rect.left + layer.left, top: rect.top + layer.top, right: rect.right + layer.left, bottom: rect.bottom + layer.top };
  const meets = (r: Rect) => r.left < layer.right && r.right > layer.left && r.top < layer.bottom && r.bottom > layer.top;
  return flags & 1 && !isEmpty(layer) && !meets(rect) && meets(near) ? near : rect;
}

async function readRecord(walk: Walk, id: number, large: boolean): Promise<Found> {
  const head = await walk.take(18);
  const rect = rectOf(head);
  const count = head.number(2);
  if (count > 60) throw damaged();
  const list = await walk.take(count * (large ? 10 : 6) + 16);
  const channels = new Map(Array.from({ length: count }, () => [list.signed(2), { at: 0, length: list.number(large ? 8 : 4) }]));
  if (list.text(4) !== '8BIM') throw damaged();
  const mode = list.text(4);
  const [opacity, clipped, flags] = [list.number(1) / 255, list.number(1) === 1, list.number(1)];
  list.take(1);
  const layer: Found = { id, name: '', kind: 'picture', shown: !(flags & 2), opacity, blend: blendOf(mode), clipped, rect, channels, lacks: [], fence: 0 };
  await walk.within(list.number(4), () => readExtras(walk, layer, large));
  return layer;
}

async function readExtras(walk: Walk, layer: Found, large: boolean): Promise<void> {
  if (!walk.left) return settle(layer, new Set());
  const maskSize = await walk.number(4);
  if (maskSize) readMask(await walk.take(maskSize), layer);
  const ranges = await walk.take(await walk.number(4));
  // Black and white are at the ends unless somebody has moved them.
  while (ranges.left >= 4) if (ranges.number(4) !== 0xffff && !layer.lacks.length) layer.lacks.push('Blend If');
  const length = await walk.number(1);
  layer.name = tidy(oldName((await walk.take(length)).bytes));
  walk.skip(Math.min(walk.left, (4 - ((length + 1) % 4)) % 4));

  const keys = new Set<string>();
  await walk.blocks(large, async (key, size) => {
    keys.add(key);
    if (key === 'luni') layer.name = tidy((await walk.take(size)).letters()) || layer.name;
    else if (key === 'iOpa') layer.opacity *= (await walk.number(1)) / 255;
    else if (key === 'lsct' || key === 'lsdk') {
      layer.fence = await walk.number(4);
      if (size >= 12) layer.blend = blendOf((await walk.take(8)).text(8).slice(4));
    } else if (key === 'artb' || key === 'artd' || key === 'abdd') {
      const found = boardIn(factsOf(await walk.take(size), 4));
      if (!found) return;
      const { colour, ...board } = found;
      Object.assign(layer, { board }, colour && { back: colour });
    } else if (key === 'knko' && (await walk.number(1))) layer.lacks.push('knockout');
    else if (key === 'SoCo') layer.colour = colourIn(factsOf(await walk.take(size), 4)) ?? undefined;
    else if (key === 'lfx2' || (key === 'lmfx' && !keys.has('lfx2'))) layer.lacks.push(...effectsIn(factsOf(await walk.take(size), 8)));
    else if (key === 'SoLd' || key === 'SoLE') {
      const filters = filtersIn(factsOf(await walk.take(size), 12));
      if (filters.length) layer.filters = filters;
    }
  });
  settle(layer, keys);
}

/** The outline of a mask, and what was set for it. Behind it stands the mask as it was before a path was added, which is not needed. */
function readMask(p: Piece, layer: Found): void {
  const rect = rectOf(p);
  const [outside, flags] = [p.number(1) / 255, p.number(1)];
  const channel = layer.channels.get(-2);
  if (flags & 2 || !channel) return;
  if (p.bytes.length >= 36) p.take(18);
  const set = flags & 16 ? p.number(1) : 0;
  // A mask that Photoshop drew from a path already has all of this in it.
  const drawn = flags & 8;
  const density = set & 1 && !drawn ? p.number(1) / 255 : 1;
  if (set & 2 && !drawn && p.take(8).readDoubleBE(0) > 0) layer.lacks.push('soft edge of its mask');
  layer.mask = { rect: maskRect(rect, flags, layer.rect), channel, outside, density, inverted: Boolean(flags & 4) };
}

/** What the layer is, once everything about it has been read. */
function settle(layer: Found, keys: ReadonlySet<string>): void {
  const adjustment = [...keys].map((key) => ADJUSTMENTS.get(key)).find(Boolean);
  const has = (...any: string[]) => any.some((key) => keys.has(key));
  const drawn = !isEmpty(layer.rect) && [...layer.channels].some(([id, { length }]) => id >= 0 && length > 2);
  const path = has('vmsk', 'vsms');
  const fill = has('SoCo', 'GdFl', 'PtFl');
  if (drawn) delete layer.colour;
  if (path && !layer.mask && !(fill && drawn)) {
    layer.lacks.push('the outline of its path');
    delete layer.colour;
  }
  if (!has('lfx2', 'lmfx') && has('lrFX')) layer.lacks.push('effects of an old version of Photoshop, if it has any');
  layer.lacks = [...new Set(layer.lacks)];
  layer.kind = layer.fence ? (layer.board ? 'board' : 'group') : adjustment ? 'adjustment' : fill ? (path ? 'shape' : 'fill') : has('TySh', 'tySh') ? 'text' : has('SoLd', 'SoLE', 'PlLd', 'plLd') ? 'smart' : drawn ? 'picture' : 'empty';
  if (adjustment && !layer.name) layer.name = adjustment;
}

/** The records of all layers, then their pictures in the same order. */
async function readInfo(walk: Walk, large: boolean): Promise<Layer[]> {
  if (walk.left < 2) return [];
  // Below zero it says that the picture of the whole has see-through parts.
  const count = Math.abs((await walk.take(2)).signed(2));
  if (count * LEAST > walk.left) throw damaged();
  const found: Found[] = [];
  for (let id = 1; id <= count; id++) found.push(await readRecord(walk, id, large));
  for (const { channels } of found) {
    for (const channel of channels.values()) {
      channel.at = walk.at;
      walk.skip(channel.length);
    }
  }
  return nest(found);
}

function nest(found: readonly Found[]): Layer[] {
  const open: { id: number; layers: Layer[] }[] = [{ id: 0, layers: [] }];
  for (const { fence, back, ...layer } of found) {
    if (fence === 3) {
      if (open.push({ id: layer.id, layers: [] }) > MAX_DEPTH) throw damaged();
      continue;
    }
    if (fence) {
      const { id, layers } = open.length > 1 ? open.pop()! : { id: 0, layers: [] };
      // The colour of an artboard is no layer in the file. Without it a design would lose its background.
      const behind: Layer[] = back ? [{ id, name: 'Background', kind: 'fill', shown: true, opacity: 1, blend: NORMAL, clipped: false, rect: layer.rect, channels: new Map(), colour: back, lacks: [] }] : [];
      layer.layers = [...behind, ...layers];
    }
    layer.name ||= `${fence ? 'Group' : 'Layer'} ${layer.id}`;
    open.at(-1)!.layers.push(layer);
  }
  // A beginning without an end: what is inside belongs to nobody, and is still there.
  while (open.length > 1) open.at(-2)!.layers.push(...open.pop()!.layers);
  return open[0]!.layers;
}

/** The notes about the file: the description of its colours, and whether it has a picture of the whole. */
async function readNotes(walk: Walk): Promise<Pick<LayeredFile, 'profile' | 'whole'>> {
  const notes: Pick<LayeredFile, 'profile' | 'whole'> = { whole: true };
  while (walk.left >= 12) {
    if ((await walk.take(4)).text(4) !== '8BIM') break;
    const id = await walk.number(2);
    const name = await walk.number(1);
    await walk.take(name + ((name + 1) % 2));
    const length = await walk.number(4);
    await walk.within(length, async () => {
      if (id === 1039 && length) notes.profile = Buffer.from((await walk.take(length)).bytes);
      else if (id === 1057 && length > 4) notes.whole = (await walk.take(5)).bytes[4] !== 0;
    });
    walk.skip(Math.min(length % 2, walk.left));
  }
  return notes;
}

async function read(file: FileHandle): Promise<Omit<LayeredFile, 'file' | 'close'>> {
  const walk = new Walk(file, (await file.stat()).size);
  const head = await walk.take(26);
  const [sign, version] = [head.text(4), head.number(2)];
  if (sign !== '8BPS' || version < 1 || version > 2) throw damaged();
  head.take(8);
  const [height, width, depth, mode] = [head.number(4), head.number(4), head.number(2), head.number(2)];
  if (!width || !height || width > MAX_SIDE || height > MAX_SIDE || !DEPTHS.has(depth)) throw damaged();
  const large = version === 2;
  const about = { width, height, bytes: depth === 16 ? 2 : 1, colours: COLOURS.get(mode) ?? 'rgb', large } as const;
  if (FLAT.has(mode)) return { ...about, layers: [], whole: true };

  walk.skip(await walk.number(4));
  const notes = await walk.within(await walk.number(4), () => readNotes(walk));
  const counted = large ? 8 : 4;
  const layers = await walk.within(await walk.number(counted), async () => {
    if (walk.left < counted) return [];
    const usual = await walk.within(await walk.number(counted), () => readInfo(walk, large));
    if (usual.length || walk.left < 4) return usual;
    walk.skip(await walk.number(4));
    // Files with more than eight bits keep their layers here, where older versions of Photoshop do not look.
    let deep: Layer[] = [];
    await walk.blocks(large, async (key) => {
      if (key === 'Lr16' || key === 'Lr32' || key === 'Layr') deep = await readInfo(walk, large);
    });
    return deep;
  });
  if (layers.length && !COLOURS.has(mode)) throw new ServerError('unsupported', 'This Photoshop file uses Lab colours, which cannot be taken apart here.', 'In Photoshop choose Image > Mode > RGB Color, keep the layers, and save it again.', 415);
  if (layers.length && depth === 32) throw new ServerError('unsupported', 'This Photoshop file has 32 bits for each colour, which cannot be taken apart here.', 'In Photoshop choose Image > Mode > 16 Bits/Channel, keep the layers, and save it again.', 415);
  return { ...about, ...notes, layers };
}

/** Opens a file and reads what layers it has. Their pictures are read when they are drawn, so it stays open until `close`. */
export async function openLayers(path: string): Promise<LayeredFile> {
  const file = await open(path, 'r');
  try {
    return { ...(await read(file)), file, close: () => file.close() };
  } catch (error) {
    await file.close();
    throw error;
  }
}

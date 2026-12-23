/**
 * Draws the layers of a file: one by itself, a group as one picture, or all of them the way the file looks. It goes through the picture in strips from
 * top to bottom, so the size of the file decides how long it takes and not how much memory.
 */
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream';
import { pipeline as finished } from 'node:stream/promises';
import { setImmediate as breathe } from 'node:timers/promises';
import { crc32, createDeflate, deflateSync } from 'node:zlib';
import { NORMAL, THROUGH, type Blend } from './layerBlend';
import type { Rgb } from './layerFacts';
import { openRows, type Channel, type Rows } from './layerRows';
import { isEmpty, openLayers, type Layer, type LayeredFile, type Mask, type Rect } from './layers';

/** A layer together with everything around it that has a say in how it looks. */
export interface Place {
  layer: Layer;
  /** The numbers of the groups it is in, from the outside in. */
  groups: number[];
  /** It is only seen where these are: what it, or a group it is in, is clipped to. */
  within: Layer[];
  /** The masks of its groups. */
  masks: Mask[];
  /** With that of its groups. */
  opacity: number;
  /** Its own, or that of a group that mixes as a whole. */
  blend: Blend;
  /** Its eye is open, and so are those of its groups. */
  shown: boolean;
  /** What it is a part of: the design, or its artboard. Nothing is seen outside of that. */
  frame: Rect;
  /** Its artboard, by number. */
  board?: number;
}

const whole = ({ width, height }: Pick<LayeredFile, 'width' | 'height'>): Rect => ({ left: 0, top: 0, right: width, bottom: height });
const cut = (a: Rect, b: Rect): Rect => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });

/** Every layer and group of the file with its place, from the bottom up. A group comes after what is in it. */
export const places = (psd: LayeredFile): Place[] => placed(psd.layers, { groups: [], within: [], masks: [], opacity: 1, blend: NORMAL, shown: true, frame: whole(psd) });

function placed(layers: readonly Layer[], around: Omit<Place, 'layer'>): Place[] {
  let base: Layer | undefined;
  return layers.flatMap((layer) => {
    const under = layer.clipped ? base : undefined;
    if (!layer.clipped) base = layer;
    const plain = layer.blend === NORMAL || layer.blend === THROUGH;
    const place: Place = {
      ...around, layer, within: under ? [...around.within, under] : around.within,
      opacity: around.opacity * layer.opacity, blend: plain ? around.blend : layer.blend, shown: around.shown && layer.shown && under?.shown !== false,
      ...(layer.board ? { frame: cut(layer.board, around.frame), board: layer.id } : {}),
    };
    if (!layer.layers) return [place];
    return [...placed(layer.layers, { ...place, groups: [...around.groups, layer.id], masks: layer.mask ? [...around.masks, layer.mask] : around.masks }), place];
  });
}

/** Points that are worked on at a time. */
const STRIP = 1 << 18;

/** The columns and rows of a strip that a layer reaches. */
interface Span {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** A strip of a picture: red, green, blue, and how much of each point is covered. Everything from 0 to 1. */
class Sheet {
  readonly planes: Float32Array[];
  readonly cover: Float32Array;
  span: Span = { x0: 0, x1: 0, y0: 0, y1: 0 };
  /** Without colours when only the cover is wanted. */
  constructor(size: number, colours = 3) {
    this.planes = Array.from({ length: colours }, () => new Float32Array(size));
    this.cover = new Float32Array(size);
  }
}

/** Calls `each` with the first and the last point of every row of a span. */
function lines({ x0, x1, y0, y1 }: Span, cols: number, each: (from: number, to: number) => void): void {
  if (x1 > x0) for (let y = y0; y < y1; y++) each(y * cols + x0, y * cols + x1);
}

/** What a point looks like with `c` of the top colour over what covers `below` of it. `mixed` is the top colour after mixing. */
const joined = (c: number, below: number, before: number, top: number, mixed: number): number =>
  (below * ((1 - c) * before + c * mixed) + (1 - below) * c * top) / (c + below - c * below);

/** Lays one strip over another. `inside` keeps to what is covered already, as a clipped layer does. */
function lay(onto: Sheet, from: Sheet, cols: number, opacity: number, { mix, whole }: Blend, inside = false): void {
  if (!opacity) return;
  const { cover: covered, planes } = onto;
  const { cover, planes: tops } = from;
  const each = (put: (i: number, c: number, below: number) => void) => lines(from.span, cols, (start, end) => {
    for (let i = start; i < end; i++) if (cover[i]) put(i, cover[i]! * opacity, inside ? 1 : covered[i]!);
  });
  if (whole && planes.length) {
    each((i, c, below) => {
      const top = tops.map((plane) => plane[i]!) as Rgb;
      const mixed = whole(planes.map((plane) => plane[i]!) as Rgb, top);
      planes.forEach((plane, n) => { plane[i] = joined(c, below, plane[i]!, top[n]!, mixed[n]!); });
    });
  } else {
    planes.forEach((plane, n) => {
      const top = tops[n]!;
      each(mix ? (i, c, below) => { plane[i] = joined(c, below, plane[i]!, top[i]!, mix(plane[i]!, top[i]!)); } : (i, c, below) => { plane[i] = joined(c, below, plane[i]!, top[i]!, top[i]!); });
    });
  }
  if (!inside) each((i, c, below) => { covered[i] = c + below - c * below; });
}

/** Goes part of the way from one strip to another, as a group does that lets everything through and is itself see-through. */
function fade(onto: Sheet, before: Sheet, amount: Float32Array): void {
  for (let i = 0; i < amount.length; i++) {
    const m = amount[i]!;
    if (m === 1) continue;
    const [was, now] = [before.cover[i]! * (1 - m), onto.cover[i]! * m];
    onto.planes.forEach((plane, n) => { plane[i] = was + now ? (before.planes[n]![i]! * was + plane[i]! * now) / (was + now) : 0; });
    onto.cover[i] = was + now;
  }
}

/** `step` takes every so many points only, for small pictures. */
export class Painter {
  readonly cols: number;
  readonly rows: number;
  /** Rows of a strip. */
  readonly tall: number;
  private readonly spare: Float32Array;
  private readonly unused: Sheet[] = [];
  private readonly reading = new Map<Channel, Rows>();

  constructor(private readonly psd: LayeredFile, private readonly area: Rect, private readonly step = 1, private readonly coverOnly = false) {
    this.cols = Math.ceil((area.right - area.left) / step);
    this.rows = Math.ceil((area.bottom - area.top) / step);
    this.tall = Math.min(this.rows, Math.max(1, Math.floor(STRIP / this.cols)));
    this.spare = new Float32Array(this.cols * this.tall);
  }

  /** The strips from top to bottom. Each is good until the next. */
  async *strips(what: Place | Layer[], signal?: AbortSignal): AsyncGenerator<{ sheet: Sheet; top: number; rows: number }> {
    try {
      for (let top = 0; top < this.rows; top += this.tall) {
        signal?.throwIfAborted();
        const rows = Math.min(this.tall, this.rows - top);
        const sheet = Array.isArray(what) ? await this.together(what, top) : await this.alone(what, top);
        yield { sheet, top, rows };
        this.unused.push(sheet);
        await breathe();
      }
    } finally {
      for (const rows of this.reading.values()) rows.close();
    }
  }

  private async together(layers: Layer[], top: number): Promise<Sheet> {
    const sheet = this.empty();
    await this.stack(layers, sheet, top);
    return sheet;
  }

  /** A layer as it looks in its place. */
  private async alone({ layer, within, masks }: Place, top: number): Promise<Sheet> {
    const sheet = await this.own(layer, top);
    for (const base of within) {
      const under = await this.own(base, top);
      this.keep(sheet, under);
      this.unused.push(under);
    }
    for (const mask of masks) await this.hide(sheet, mask, top);
    return sheet;
  }

  /** Where another strip is not, this one is not either. */
  private keep(sheet: Sheet, under: Sheet): void {
    const { cover, span } = under;
    lines(sheet.span, this.cols, (start, end) => {
      const y = Math.floor(start / this.cols);
      const [from, to] = y < span.y0 || y >= span.y1 ? [end, end] : [y * this.cols + span.x0, y * this.cols + span.x1];
      for (let i = start; i < end; i++) sheet.cover[i]! *= i < from || i >= to ? 0 : cover[i]!;
    });
  }

  private empty(): Sheet {
    const sheet = this.unused.pop() ?? new Sheet(this.spare.length, this.coverOnly ? 0 : 3);
    for (const plane of [...sheet.planes, sheet.cover]) plane.fill(0);
    sheet.span = { x0: 0, x1: this.cols, y0: 0, y1: this.tall };
    return sheet;
  }

  private async stack(layers: readonly Layer[], onto: Sheet, top: number): Promise<void> {
    for (let at = 0; at < layers.length; ) {
      const base = layers[at++]!;
      const over: Layer[] = [];
      while (layers[at]?.clipped) over.push(layers[at++]!);
      // Whatever is clipped to a layer goes with it.
      if (!base.shown || base.kind === 'adjustment') continue;
      if (base.layers && !base.board && base.blend === THROUGH && !over.length) {
        await this.through(base, onto, top);
        continue;
      }
      const sheet = await this.own(base, top);
      for (const layer of over) {
        if (!layer.shown || layer.kind === 'adjustment') continue;
        const upper = await this.own(layer, top);
        lay(sheet, upper, this.cols, layer.opacity, layer.blend, true);
        this.unused.push(upper);
      }
      lay(onto, sheet, this.cols, base.opacity, base.blend);
      this.unused.push(sheet);
    }
  }

  /** The layers of a group that lets everything through mix with what is below the group. */
  private async through(group: Layer, onto: Sheet, top: number): Promise<void> {
    if (group.opacity === 1 && !group.mask) return this.stack(group.layers!, onto, top);
    const before = this.empty();
    onto.planes.forEach((plane, n) => before.planes[n]!.set(plane));
    before.cover.set(onto.cover);
    await this.stack(group.layers!, onto, top);
    const amount = this.empty();
    amount.cover.fill(group.opacity);
    if (group.mask) await this.hide(amount, group.mask, top);
    fade(onto, before, amount.cover);
    this.unused.push(before, amount);
  }

  /** A layer by itself with its own mask. How strong it is and how it mixes is up to whoever lays it down. */
  private async own(layer: Layer, top: number): Promise<Sheet> {
    const sheet = this.empty();
    if (layer.layers) {
      await this.stack(layer.layers, sheet, top);
      if (layer.board) this.trim(sheet, this.span(layer.board, top));
    } else if (layer.colour) {
      sheet.planes.forEach((plane, n) => plane.fill(layer.colour![n]!));
      sheet.cover.fill(1);
    } else {
      sheet.span = this.span(layer.rect, top);
      if (!this.coverOnly) await this.colour(layer, sheet, top);
      const clear = layer.channels.get(-1);
      if (clear) await this.read(clear, layer.rect, sheet.cover, sheet.span, top);
      else lines(sheet.span, this.cols, (start, end) => sheet.cover.fill(1, start, end));
    }
    if (layer.mask) await this.hide(sheet, layer.mask, top);
    return sheet;
  }

  /** Leaves nothing outside of a part of the strip. */
  private trim({ cover }: Sheet, { x0, x1, y0, y1 }: Span): void {
    for (let y = 0; y < this.tall; y++) {
      const [start, end] = [y * this.cols, (y + 1) * this.cols];
      if (y < y0 || y >= y1) cover.fill(0, start, end);
      else cover.fill(0, start, start + x0).fill(0, start + x1, end);
    }
  }

  private async colour({ channels, rect }: Layer, { planes, span }: Sheet, top: number): Promise<void> {
    const { colours } = this.psd;
    for (const [n, plane] of planes.entries()) {
      const channel = channels.get(colours === 'grey' ? 0 : n);
      if (colours === 'grey' && n) plane.set(planes[0]!);
      else if (channel) await this.read(channel, rect, plane, span, top);
    }
    const black = colours === 'cmyk' && channels.get(3);
    if (!black) return;
    // Ink is stored the other way round: 1 is none of it. What the paper sends back is then just a product.
    await this.read(black, rect, this.spare, span, top);
    lines(span, this.cols, (start, end) => {
      for (const plane of planes) for (let i = start; i < end; i++) plane[i]! *= this.spare[i]!;
    });
  }

  private async hide(sheet: Sheet, { rect, channel, outside, density, inverted }: Mask, top: number): Promise<void> {
    lines(sheet.span, this.cols, (start, end) => this.spare.fill(outside, start, end));
    const [a, b] = [sheet.span, this.span(rect, top)];
    const both = { x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), y0: Math.max(a.y0, b.y0), y1: Math.min(a.y1, b.y1) };
    await this.read(channel, rect, this.spare, both, top);
    lines(sheet.span, this.cols, (start, end) => {
      for (let i = start; i < end; i++) sheet.cover[i]! *= 1 - density * (inverted ? this.spare[i]! : 1 - this.spare[i]!);
    });
  }

  /** The columns and rows of the strip from `top` on that a rectangle of the design reaches. */
  private span(rect: Rect, top: number): Span {
    const cell = (at: number, zero: number, most: number) => Math.min(most, Math.max(0, Math.ceil((at - zero) / this.step)));
    return {
      x0: cell(rect.left, this.area.left, this.cols), x1: cell(rect.right, this.area.left, this.cols),
      y0: Math.max(0, cell(rect.top, this.area.top, this.rows) - top), y1: Math.min(this.tall, this.rows - top, cell(rect.bottom, this.area.top, this.rows) - top),
    };
  }

  private async read(channel: Channel, rect: Rect, plane: Float32Array, { x0, x1, y0, y1 }: Span, top: number): Promise<void> {
    if (isEmpty(rect) || x1 <= x0 || y1 <= y0) return;
    const { file, bytes, large } = this.psd;
    let rows = this.reading.get(channel);
    if (!rows) this.reading.set(channel, (rows = await openRows(file, channel, { width: rect.right - rect.left, height: rect.bottom - rect.top, bytes, large })));
    const from = (this.area.left + x0 * this.step - rect.left) * bytes;
    const by = this.step * bytes;
    for (let y = y0; y < y1; y++) {
      const row = await rows.row(this.area.top + (top + y) * this.step - rect.top);
      const [start, end] = [y * this.cols + x0, y * this.cols + x1];
      if (bytes === 1) for (let i = start, x = from; i < end; i++, x += by) plane[i] = row[x]! / 255;
      else for (let i = start, x = from; i < end; i++, x += by) plane[i] = ((row[x]! << 8) | row[x + 1]!) / 65535;
    }
  }
}

/** The part of a frame that a layer can reach, without looking at its picture. */
export function reach(layer: Layer, frame: Rect): Rect {
  if (layer.colour) return frame;
  const own = layer.board ? cut(layer.board, frame) : frame;
  const parts = layer.layers ? layer.layers.filter((l) => l.shown).map((l) => reach(l, own)).filter((r) => !isEmpty(r)) : [cut(layer.rect, own)];
  const edge = (key: keyof Rect, pick: (...n: number[]) => number) => pick(...parts.map((r) => r[key]));
  return parts.length ? { left: edge('left', Math.min), top: edge('top', Math.min), right: edge('right', Math.max), bottom: edge('bottom', Math.max) } : { left: 0, top: 0, right: 0, bottom: 0 };
}

/** The smallest part of the design with everything that can be seen of a layer, or null when there is nothing to see. */
async function visible(psd: LayeredFile, place: Place, signal?: AbortSignal): Promise<Rect | null> {
  const area = reach(place.layer, place.frame);
  if (isEmpty(area)) return null;
  const painter = new Painter(psd, area, 1, true);
  const found = { left: Infinity, top: Infinity, right: -1, bottom: -1 };
  for await (const { sheet, top, rows } of painter.strips(place, signal)) {
    for (let y = 0; y < rows; y++) {
      const row = sheet.cover.subarray(y * painter.cols, (y + 1) * painter.cols);
      const first = row.findIndex(seen);
      if (first < 0) continue;
      found.left = Math.min(found.left, first);
      found.right = Math.max(found.right, row.findLastIndex(seen) + 1);
      found.top = Math.min(found.top, top + y);
      found.bottom = top + y + 1;
    }
  }
  return found.right < 0 ? null : { left: area.left + found.left, top: area.top + found.top, right: area.left + found.right, bottom: area.top + found.bottom };
}

/** Enough to be more than nothing in a picture with 256 steps. */
const seen = (cover: number): boolean => cover >= 0.5 / 255;

/** Red, green, blue and cover for each point as whole numbers. */
function toBytes({ planes, cover }: Pick<Sheet, 'planes' | 'cover'>, points: number): Buffer {
  const out = Buffer.alloc(points * 4);
  const [r, g, b] = planes as [Float32Array, Float32Array, Float32Array];
  for (let i = 0; i < points; i++) {
    if (!seen(cover[i]!)) continue;
    out[i * 4] = r[i]! * 255 + 0.5;
    out[i * 4 + 1] = g[i]! * 255 + 0.5;
    out[i * 4 + 2] = b[i]! * 255 + 0.5;
    out[i * 4 + 3] = cover[i]! * 255 + 0.5;
  }
  return out;
}

const NOTHING = Buffer.alloc(0);
function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length);
  head.write(type, 4, 'latin1');
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc32(body, crc32(head.subarray(4))));
  return Buffer.concat([head, body, sum]);
}

/** Every value as its distance to what its neighbours on the left and above let expect, which packs far smaller. PNG calls this filter 4. */
async function* expected(strips: AsyncIterable<Buffer>, line: number): AsyncGenerator<Buffer> {
  let above: Uint8Array = new Uint8Array(line);
  for await (const strip of strips) {
    const rows = strip.length / line;
    const out = Buffer.alloc(strip.length + rows);
    for (let y = 0; y < rows; y++) {
      const row = strip.subarray(y * line, (y + 1) * line);
      let to = y * (line + 1);
      out[to++] = 4;
      for (let i = 0; i < line; i++) {
        const left = i < 4 ? 0 : row[i - 4]!;
        const over = above[i]!;
        const corner = i < 4 ? 0 : above[i - 4]!;
        const byLeft = Math.abs(over - corner);
        const byOver = Math.abs(left - corner);
        const byCorner = Math.abs(left + over - 2 * corner);
        out[to++] = row[i]! - (byLeft <= byOver && byLeft <= byCorner ? left : byOver <= byCorner ? over : corner);
      }
      above = row;
    }
    yield out;
  }
}

/** A PNG with transparency, piece by piece. */
export async function* png(width: number, height: number, strips: AsyncIterable<Buffer>, profile?: Buffer): AsyncGenerator<Buffer> {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width);
  head.writeUInt32BE(height, 4);
  head.set([8, 6], 8);
  yield Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), ...(profile ? [chunk('iCCP', Buffer.concat([Buffer.from('Photoshop\0\0', 'latin1'), deflateSync(profile)]))] : [])]);
  // What goes wrong before it is noticed here.
  const packed = pipeline(expected(strips, width * 4), createDeflate(), () => undefined);
  for await (const part of packed as AsyncIterable<Buffer>) yield chunk('IDAT', part);
  yield chunk('IEND', NOTHING);
}

async function writeOut(psd: LayeredFile, what: Place | Layer[], area: Rect, path: string, signal?: AbortSignal): Promise<void> {
  const painter = new Painter(psd, area);
  const strips = async function* () {
    for await (const { sheet, rows } of painter.strips(what, signal)) yield toBytes(sheet, rows * painter.cols);
  };
  await finished(png(painter.cols, painter.rows, strips(), psd.colours === 'rgb' ? psd.profile : undefined), createWriteStream(path), { signal });
}

/** Writes a layer or a group as a PNG that is cut to what can be seen of it, and says where that is. Null when there is nothing to see. */
export async function writeLayer(psd: LayeredFile, place: Place, path: string, signal?: AbortSignal): Promise<Rect | null> {
  const area = await visible(psd, place, signal);
  if (area) await writeOut(psd, place, area, path, signal);
  return area;
}

/** The whole design as one PNG, as well as its layers alone can show it. */
export const writeWhole = (psd: LayeredFile, path: string, signal?: AbortSignal): Promise<void> => writeOut(psd, psd.layers, whole(psd), path, signal);

/**
 * Photoshop can be told to leave out the picture of the whole, and puts a page that says so in its place. Other programs write one that ffmpeg cannot
 * read. Then one is drawn from the layers for as long as `work` needs it. Every other file is passed on as it is.
 */
export async function withWhole<T>(path: string, signal: AbortSignal, readable: () => Promise<boolean>, work: (path: string) => Promise<T>): Promise<T> {
  const psd = await openLayers(path).catch(() => null);
  const folder = psd?.layers.length && !(psd.whole && (await readable())) ? await mkdtemp(join(tmpdir(), 'cutroom-design-')) : null;
  try {
    const drawing = folder && join(folder, 'whole.png');
    const drawn = drawing && (await writeWhole(psd!, drawing, signal).then(() => true, (error: unknown) => {
      signal.throwIfAborted();
      // There is no other way to a picture of the large kind.
      if (psd!.large) throw error;
    }));
    return await work(drawn ? drawing : path);
  } finally {
    await psd?.close();
    if (folder) await rm(folder, { recursive: true, force: true });
  }
}

/** A small picture of a layer for a list, or null when the design shows nothing of it. */
export async function smallLayer(psd: LayeredFile, place: Place, side: number, signal?: AbortSignal): Promise<Buffer | null> {
  const area = reach(place.layer, place.frame);
  if (isEmpty(area)) return null;
  const long = Math.max(area.right - area.left, area.bottom - area.top);
  // Three points for each one of the small picture are enough to look smooth.
  const painter = new Painter(psd, area, Math.max(1, Math.floor(long / side / 3)));
  const scale = Math.min(1, side / Math.max(painter.cols, painter.rows));
  const [width, height] = [Math.max(1, Math.round(painter.cols * scale)), Math.max(1, Math.round(painter.rows * scale))];
  const sums = new Sheet(width * height);
  const counts = new Float32Array(width * height);
  for await (const { sheet, top, rows } of painter.strips(place, signal)) {
    for (let y = 0; y < rows; y++) {
      const line = Math.min(height - 1, Math.floor(((top + y) * height) / painter.rows)) * width;
      for (let x = 0, i = y * painter.cols; x < painter.cols; x++, i++) {
        const to = line + Math.min(width - 1, Math.floor((x * width) / painter.cols));
        const cover = sheet.cover[i]!;
        for (let n = 0; n < 3; n++) sums.planes[n]![to]! += sheet.planes[n]![i]! * cover;
        sums.cover[to]! += cover;
        counts[to]!++;
      }
    }
  }
  for (let i = 0; i < counts.length; i++) {
    for (const plane of sums.planes) plane[i]! /= sums.cover[i] || 1;
    sums.cover[i]! /= counts[i] || 1;
  }
  const parts: Buffer[] = [];
  for await (const part of png(width, height, (async function* () { yield toBytes(sums, counts.length); })())) parts.push(part);
  return Buffer.concat(parts);
}

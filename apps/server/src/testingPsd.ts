/** Writes Photoshop files with layers for the tests. It shares nothing with the reader, so a mistake in one shows in the other. */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

type Box = [left: number, top: number, width: number, height: number];
/** The values of a point, 0 to 1, counted from the corner of what is painted. */
type Paint = (x: number, y: number) => number[];

export interface Drawn {
  name: string;
  /** Left out, it covers the whole design. */
  at?: Box;
  /** One value for each colour of the file, and one more for how much is covered if that is not everything. */
  paint?: Paint;
  /** 0 as it is, 1 PackBits, 2 ZIP, 3 ZIP with distances. */
  pack?: 0 | 1 | 2 | 3;
  /** Stands in for the values of every channel, for files that lie. */
  raw?: Buffer;
  opacity?: number;
  blend?: string;
  hidden?: boolean;
  clipped?: boolean;
  mask?: { at: Box; paint: Paint; outside?: 0 | 255; flags?: number; more?: Buffer };
  blocks?: [key: string, data: Buffer][];
  /** Makes it a group. From the bottom up, like everything here. */
  layers?: Drawn[];
}

export interface Design {
  width: number;
  height: number;
  depth?: 8 | 16;
  /** 1 grey, 3 RGB, 4 CMYK. */
  mode?: number;
  large?: boolean;
  layers: Drawn[];
  /** The picture of the whole that other programs read. Without one the file says so, like those of Photoshop. */
  whole?: Paint;
  /** Ends each of its rows with the byte that says "nothing", which is allowed and which ffmpeg does not know. */
  idle?: boolean;
  /** Notes about the file by their number. */
  notes?: [id: number, data: Buffer][];
}

const bytes = (size: 1 | 2 | 4 | 8, ...values: number[]): Buffer => Buffer.concat(values.map((v) => {
  const one = Buffer.alloc(8);
  one.writeBigInt64BE(BigInt(v));
  return one.subarray(8 - size);
}));
const u8 = (...v: number[]) => bytes(1, ...v);
const u16 = (...v: number[]) => bytes(2, ...v);
const u32 = (...v: number[]) => bytes(4, ...v);
const real = (v: number) => { const b = Buffer.alloc(8); b.writeDoubleBE(v); return b; };
const ascii = (text: string) => Buffer.from(text, 'latin1');
const letters = (text: string) => Buffer.concat([u32(text.length), u16(...text.split('').map((c) => c.charCodeAt(0)))]);

/** Runs of three and more as one value, everything else as it is. */
export function packBits(row: Buffer): Buffer {
  const out: number[] = [];
  for (let at = 0; at < row.length; ) {
    let run = 1;
    while (run < 128 && row[at + run] === row[at]) run++;
    if (run > 2) out.push(257 - run, row[at]!);
    else {
      run = 0;
      while (run < 128 && at + run < row.length && !(row[at + run] === row[at + run + 1] && row[at + run] === row[at + run + 2])) run++;
      out.push(run - 1, ...row.subarray(at, at + run));
    }
    at += run;
  }
  return Buffer.from(out);
}

function plane(width: number, height: number, depth: 8 | 16, value: (x: number, y: number) => number): Buffer[] {
  return Array.from({ length: height }, (_, y) => {
    const row = Array.from({ length: width }, (_, x) => value(x, y));
    return depth === 8 ? Buffer.from(row.map((v) => Math.round(v * 255))) : u16(...row.map((v) => Math.round(v * 65535)));
  });
}

function distances(row: Buffer, depth: 8 | 16): Buffer {
  const out = Buffer.from(row);
  if (depth === 8) for (let i = row.length - 1; i > 0; i--) out[i] = row[i]! - row[i - 1]!;
  else for (let i = row.length - 2; i > 0; i -= 2) out.writeUInt16BE((row.readUInt16BE(i) - row.readUInt16BE(i - 2)) & 0xffff, i);
  return out;
}

export function packed(rows: Buffer[], depth: 8 | 16, large: boolean, pack: 0 | 1 | 2 | 3, idle = false): Buffer {
  if (pack === 1) {
    const all = rows.map((row) => Buffer.concat([packBits(row), ...(idle ? [u8(0x80)] : [])]));
    return Buffer.concat([u16(1), bytes(large ? 4 : 2, ...all.map((r) => r.length)), ...all]);
  }
  if (pack === 0) return Buffer.concat([u16(0), ...rows]);
  return Buffer.concat([u16(pack), deflateSync(Buffer.concat(pack === 3 ? rows.map((r) => distances(r, depth)) : rows))]);
}

const block = (key: string, data: Buffer) => Buffer.concat([ascii('8BIM'), ascii(key), u32(data.length), data, Buffer.alloc(data.length % 2)]);
const corners = ([left, top, width, height]: Box) => u32(top, left, top + height, left + width);

/** Named values the way Photoshop writes them. Numbers with a unit are given as [unit, number], and the empty name is for what kind of thing it is. */
export type Named = { [key: string]: boolean | number | string | [unit: string, value: number] | Named | Named[] };
export function named({ '': kind = 'null', ...values }: Named): Buffer {
  const word = (text: string) => (text.length === 4 ? Buffer.concat([u32(0), ascii(text)]) : Buffer.concat([u32(text.length), ascii(text)]));
  const one = (v: Named[string]): Buffer => {
    if (typeof v === 'boolean') return Buffer.concat([ascii('bool'), u8(Number(v))]);
    if (typeof v === 'number') return Buffer.concat([ascii('doub'), real(v)]);
    if (typeof v === 'string') return Buffer.concat([ascii('TEXT'), letters(v)]);
    if (Array.isArray(v) && typeof v[0] === 'string') return Buffer.concat([ascii('UntF'), ascii(v[0]), real(v[1] as number)]);
    if (Array.isArray(v)) return Buffer.concat([ascii('VlLs'), u32(v.length), ...(v as Named[]).map(one)]);
    return Buffer.concat([ascii('Objc'), named(v)]);
  };
  const entries = Object.entries(values);
  return Buffer.concat([letters(''), word(String(kind)), u32(entries.length), ...entries.flatMap(([key, v]) => [word(key), one(v)])]);
}

export function layered(path: string, { width, height, depth = 8, mode = 3, large = false, layers, whole, idle, notes = [] }: Design): string {
  const colours = mode === 4 ? 4 : mode === 1 ? 1 : 3;
  const counted = large ? 8 : 4;
  const records: Buffer[] = [];
  const pictures: Buffer[] = [];

  const add = (layer: Drawn, fence = 0) => {
    const { name, paint, pack = 1, opacity = 255, blend = 'norm', mask } = layer;
    const at = layer.at ?? [0, 0, width, height];
    const channels: [id: number, data: Buffer][] = [];
    // What has no picture still names its channels, each with nothing but the two bytes for how it is packed.
    if (!paint) for (let id = -1; id < colours; id++) channels.push([id, u16(0)]);
    else {
      const clear = paint(0, 0).length > colours;
      for (const id of [...(clear ? [-1] : []), ...Array.from({ length: colours }, (_, i) => i)]) {
        channels.push([id, layer.raw ?? packed(plane(at[2], at[3], depth, (x, y) => paint(x, y)[id < 0 ? colours : id]!), depth, large, pack)]);
      }
    }
    if (mask) channels.push([-2, mask.at[2] ? packed(plane(mask.at[2], mask.at[3], depth, (x, y) => mask.paint(x, y)[0]!), depth, large, pack) : u16(0)]);
    const outline = mask ? Buffer.concat([corners(mask.at), u8(mask.outside ?? 0, mask.flags ?? 0), mask.more ?? u16(0)]) : Buffer.alloc(0);
    const short = ascii(name.replace(/[^ -~]/g, '?').slice(0, 31));
    const extra = Buffer.concat([
      u32(outline.length), outline, u32(8 * (colours + 1)), ...Array.from({ length: 2 * (colours + 1) }, () => u32(0xffff)),
      u8(short.length), short, Buffer.alloc((4 - ((short.length + 1) % 4)) % 4),
      block('luni', letters(name)), ...(fence ? [block(fence === 3 ? 'lsdk' : 'lsct', Buffer.concat([u32(fence), ascii('8BIM'), ascii(blend)]))] : []),
      ...(layer.blocks ?? []).map(([key, data]) => block(key, data)),
    ]);
    records.push(Buffer.concat([
      paint ? corners(at) : u32(0, 0, 0, 0), u16(channels.length), ...channels.map(([id, data]) => Buffer.concat([u16(id), bytes(counted, data.length)])),
      ascii('8BIM'), ascii(fence ? 'norm' : blend), u8(opacity, layer.clipped ? 1 : 0, layer.hidden ? 2 : 0, 0), u32(extra.length), extra,
    ]));
    pictures.push(...channels.map(([, data]) => data));
  };
  const all = (list: Drawn[]) => {
    for (const layer of list) {
      if (!layer.layers) { add(layer); continue; }
      add({ name: '</Layer group>' }, 3);
      all(layer.layers);
      add(layer, 1);
    }
  };
  all(layers);

  const body = Buffer.concat([u16(records.length), ...records, ...pictures]);
  const info = depth === 8 ? Buffer.concat([body, Buffer.alloc(body.length % 2)]) : Buffer.alloc(0);
  const deep = depth === 8 ? Buffer.alloc(0) : Buffer.concat([ascii('8BIMLr16'), bytes(counted, body.length), body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
  const section = Buffer.concat([bytes(counted, info.length), info, u32(0), deep]);
  const picture = whole ?? (() => new Array<number>(colours).fill(1));
  const planes = Array.from({ length: picture(0, 0).length }, (_, i) => plane(width, height, depth, (x, y) => picture(x, y)[i]!)).flat();
  const version: [number, Buffer] = [1057, Buffer.concat([u32(1), u8(whole ? 1 : 0), letters('Cutroom'), letters('Cutroom'), u32(1)])];
  const about = [...notes, version].map(([id, data]) => Buffer.concat([ascii('8BIM'), u16(id, 0), u32(data.length), data, Buffer.alloc(data.length % 2)]));
  writeFileSync(path, Buffer.concat([
    ascii('8BPS'), u16(large ? 2 : 1), Buffer.alloc(6), u16(picture(0, 0).length), u32(height, width), u16(depth, mode),
    u32(0), u32(about.reduce((n, b) => n + b.length, 0)), ...about, bytes(counted, section.length), section, packed(planes, depth, large, 1, idle),
  ]));
  return path;
}

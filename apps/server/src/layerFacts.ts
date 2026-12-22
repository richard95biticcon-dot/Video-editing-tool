/** What Photoshop writes about a layer as named values: its effects, the colour of a fill, the filters of a smart object. */
import { ServerError } from './contracts';
import { damaged } from './layerRows';

/** Numbers and words one after the other, from a part of the file that is in memory. */
export class Piece {
  at = 0;
  constructor(readonly bytes: Buffer) {}

  get left(): number {
    return this.bytes.length - this.at;
  }

  take(length: number): Buffer {
    if (!(length <= this.left)) throw damaged();
    return this.bytes.subarray(this.at, (this.at += length));
  }

  number(length: 1 | 2 | 4 | 8): number {
    const bytes = this.take(length);
    return length === 8 ? Number(bytes.readBigUInt64BE(0)) : bytes.readUIntBE(0, length);
  }

  signed(length: 2 | 4): number {
    return this.take(length).readIntBE(0, length);
  }

  text(length: number): string {
    return this.take(length).toString('latin1');
  }

  /** Text with two bytes for a letter, after how many there are. */
  letters(): string {
    return Buffer.from(this.take(this.number(4) * 2)).swap16().toString('utf16le').replace(/\0+$/, '');
  }
}

type Value = number | string | boolean | Value[] | Facts;
type Facts = Map<string, Value>;

/** Deeper than Photoshop ever nests them, and not deep enough to do harm. */
const DEEPEST = 30;

/** A name is either four letters after a zero, or as long as the number in front says. */
const word = (p: Piece): string => p.text(p.number(4) || 4);

function value(p: Piece, type: string, depth: number): Value | undefined {
  if (type === 'Objc' || type === 'GlbO') return named(p, new Map(), depth + 1);
  if (type === 'VlLs') {
    const list: Value[] = [];
    for (let n = p.number(4); n > 0; n--) {
      const one = value(p, p.text(4), depth + 1);
      if (one === undefined) return undefined;
      list.push(one);
    }
    return list;
  }
  if (type === 'doub') return p.take(8).readDoubleBE(0);
  if (type === 'UntF') return p.take(12).readDoubleBE(4);
  if (type === 'long') return p.signed(4);
  if (type === 'comp') return p.number(8);
  if (type === 'bool') return p.number(1) === 1;
  if (type === 'TEXT') return p.letters();
  if (type === 'enum') return word(p) && word(p);
  if (type === 'type' || type === 'GlbC') return p.letters() + word(p);
  if (type === 'tdta' || type === 'alis' || type === 'Pth ') return p.take(p.number(4)).length;
  return undefined;
}

/** Fills `facts` as far as it can be read. A kind of value that is not known has no length, so nothing after it can be read either. */
function named(p: Piece, facts: Facts, depth = 0): Facts | undefined {
  if (depth > DEEPEST) throw damaged();
  p.letters();
  facts.set('', word(p));
  for (let n = p.number(4); n > 0; n--) {
    const key = word(p);
    const one = value(p, p.text(4), depth);
    if (one === undefined) return undefined;
    facts.set(key, one);
  }
  return facts;
}

/** Marks a list that could only be read in part. */
const PART = '?';

/**
 * `head` is what stands before the values: numbers for versions, which have not changed since 2002. A list that a newer Photoshop writes in a way that is
 * not known here says less about the layer. It is no reason to refuse the file.
 */
export function factsOf(p: Piece, head: number): Facts {
  const facts: Facts = new Map();
  try {
    p.take(head);
    if (named(p, facts)) return facts;
  } catch (error) {
    if (!(error instanceof ServerError)) throw error;
  }
  return facts.set(PART, true);
}

const EFFECTS: [key: string, name: string][] = [
  ['DrSh', 'drop shadow'], ['dropShadowMulti', 'drop shadow'], ['IrSh', 'inner shadow'], ['innerShadowMulti', 'inner shadow'], ['OrGl', 'outer glow'], ['IrGl', 'inner glow'],
  ['ebbl', 'bevel and emboss'], ['ChFX', 'satin'], ['SoFi', 'color overlay'], ['solidFillMulti', 'color overlay'], ['GrFl', 'gradient overlay'], ['gradientFillMulti', 'gradient overlay'],
  ['patternFill', 'pattern overlay'], ['FrFX', 'stroke'], ['frameFXMulti', 'stroke'],
];

const isOn = (one: Value | undefined): boolean => (Array.isArray(one) ? one.some(isOn) : one instanceof Map && one.get('enab') !== false);

/** The effects of a layer that are switched on. */
export function effectsIn(facts: Facts): string[] {
  if (facts.get('masterFXSwitch') === false) return [];
  return [...new Set(EFFECTS.filter(([key]) => isOn(facts.get(key))).map(([, name]) => name)), ...(facts.has(PART) ? ['effects that cannot be read here'] : [])];
}

/** The filters on a smart object that are switched on, by the names Photoshop shows. */
export function filtersIn(facts: Facts): string[] {
  const all = facts.get('filterFX');
  if (!(all instanceof Map) || all.get('enab') === false) return [];
  const list = all.get('filterFXList');
  const names = (Array.isArray(list) ? list : []).filter(isOn).map((f) => (f instanceof Map ? f.get('Nm  ') : ''));
  return names.map((name) => String(name || 'filter').replace(/(\.{3}|…)$/, ''));
}

export type Rgb = [red: number, green: number, blue: number];

/** The colour of a fill, 0 to 1, or null when it is given in a way that cannot be turned into red, green and blue. */
export function colourIn(facts: Facts): Rgb | null {
  const colour = facts.get('Clr ');
  if (!(colour instanceof Map)) return null;
  const parts = (scale: number, ...keys: string[]): number[] | null => {
    const found = keys.map((key) => colour.get(key));
    return found.every((v) => typeof v === 'number') ? found.map((v) => Math.min(1, Math.max(0, v / scale))) : null;
  };
  const rgb = parts(255, 'Rd  ', 'Grn ', 'Bl  ') ?? parts(1, 'redFloat', 'greenFloat', 'blueFloat');
  if (rgb) return rgb as Rgb;
  const ink = parts(100, 'Cyn ', 'Mgnt', 'Ylw ', 'Blck');
  if (ink) return [0, 1, 2].map((i) => (1 - ink[i]!) * (1 - ink[3]!)) as Rgb;
  const grey = parts(100, 'Gry ');
  if (grey) return [1 - grey[0]!, 1 - grey[0]!, 1 - grey[0]!];
  const [turn] = parts(360, 'H   ') ?? [];
  const [strength, brightness] = parts(100, 'Strt', 'Brgh') ?? [];
  if (turn === undefined || strength === undefined || brightness === undefined) return null;
  return [5, 3, 1].map((n) => {
    const k = (n + turn * 6) % 6;
    return brightness * (1 - strength * Math.max(0, Math.min(k, 4 - k, 1)));
  }) as Rgb;
}

/** An artboard: its rectangle from the top left of the design, and what colour is behind everything on it. */
export function boardIn(facts: Facts): { left: number; top: number; right: number; bottom: number; colour: Rgb | null } | null {
  const rect = facts.get('artboardRect');
  if (!(rect instanceof Map)) return null;
  const [left, top, right, bottom] = ['Left', 'Top ', 'Rght', 'Btom'].map((key) => Math.round(Number(rect.get(key))));
  if (![left, top, right, bottom].every(Number.isSafeInteger) || right! <= left! || bottom! <= top!) return null;
  const kind = facts.get('artboardBackgroundType');
  const colour: Rgb | null = kind === 3 ? null : kind === 2 ? [0, 0, 0] : kind === 4 ? colourIn(facts) : [1, 1, 1];
  return { left: left!, top: top!, right: right!, bottom: bottom!, colour };
}

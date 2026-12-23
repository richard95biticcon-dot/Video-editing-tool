/** The words of a PDF without a library, page by page, in the order in which they were set. A page that is only a picture has none. */
import { ApiFailure } from './api';

const damaged = () => new ApiFailure('unsupported', 'This PDF cannot be read.', 'Open it, print it into a new PDF, and take that one.', 0);

/** Letters in one part of the file, unpacked. */
const MOST = 40_000_000;

// ---------------------------------------------------------------------------------------------------------------------
// What the file is written in. One letter stands for one byte.

/** Words of the document, as opposed to names, which are strings that begin with a slash. */
class Text { constructor(readonly bytes: string) {} }
class Ref { constructor(readonly number: number) {} }
/** Tells what to do with the values before it. */
class Order { constructor(readonly word: string) {} }
type Dict = Map<string, Value>;
type Value = null | boolean | number | string | Text | Ref | Order | Dict | Value[];

const SPACE = /[\0\t\n\f\r ]*(?:%[^\r\n]*[\0\t\n\f\r ]*)*/y;
const WORD = /[^\0\t\n\f\r ()<>[\]{}/%]+/y;
const REF = /[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+R(?![\w.])/y;
const OCTAL = /[0-7]{1,3}/y;
const ESCAPED: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '\n': '', '\r': '' };

class Reader {
  constructor(readonly s: string, public at = 0, private readonly refs = true) {}

  private take(pattern: RegExp): string | undefined {
    pattern.lastIndex = this.at;
    const found = pattern.exec(this.s)?.[0];
    this.at += found?.length ?? 0;
    return found;
  }

  space(): void {
    this.take(SPACE);
  }

  next(): Value | undefined {
    this.space();
    const c = this.s[this.at];
    if (c === undefined) return undefined;
    if (c === '(') return this.text();
    if (c === '<') return this.s[this.at + 1] === '<' ? this.dict() : this.hex();
    if (c === '[') return this.list(1, ']');
    if (c === '/') {
      this.at++;
      return `/${(this.take(WORD) ?? '').replace(/#([0-9a-f]{2})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))}`;
    }
    const word = this.take(WORD);
    if (word === undefined) return new Order(this.s[this.at++]!);
    if (/^[-+.\d]/.test(word)) {
      const number = Number.parseFloat(word);
      if (this.refs && Number.isInteger(number) && this.take(REF)) return new Ref(number);
      if (!Number.isNaN(number)) return number;
    }
    return word === 'true' ? true : word === 'false' ? false : word === 'null' ? null : new Order(word);
  }

  private list(open: number, end: string): Value[] {
    const out: Value[] = [];
    for (this.at += open; ;) {
      this.space();
      if (this.s.startsWith(end, this.at)) this.at += end.length;
      else {
        const value = this.next();
        if (value !== undefined) {
          out.push(value);
          continue;
        }
      }
      return out;
    }
  }

  private dict(): Dict {
    const all = this.list(2, '>>');
    const out: Dict = new Map();
    for (let i = 0; i + 1 < all.length; i += 2) if (typeof all[i] === 'string') out.set((all[i] as string).slice(1), all[i + 1]!);
    return out;
  }

  private text(): Text {
    let out = '';
    let depth = 0;
    for (this.at++; this.at < this.s.length; this.at++) {
      const c = this.s[this.at]!;
      if (c === ')' && !depth--) {
        this.at++;
        break;
      }
      if (c === '(') depth++;
      if (c !== '\\') {
        out += c;
        continue;
      }
      this.at++;
      const code = this.take(OCTAL);
      if (code) {
        out += String.fromCharCode(parseInt(code, 8) & 255);
        this.at--;
      } else {
        const next = this.s[this.at] ?? '';
        out += ESCAPED[next] ?? next;
        if (next === '\r' && this.s[this.at + 1] === '\n') this.at++;
      }
    }
    return new Text(out);
  }

  private hex(): Text {
    const end = this.s.indexOf('>', this.at);
    const digits = this.s.slice(this.at + 1, end < 0 ? undefined : end).replace(/[^0-9a-f]/gi, '');
    this.at = end < 0 ? this.s.length : end + 1;
    return new Text((digits.match(/..?/g) ?? []).map((two) => String.fromCharCode(parseInt(two.padEnd(2, '0'), 16))).join(''));
  }
}

const lettersOf = (bytes: Uint8Array): string => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
};
const bytesOf = (letters: string): Uint8Array<ArrayBuffer> => Uint8Array.from(letters, (c) => c.charCodeAt(0));

async function inflated(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  let out = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      out += lettersOf(value);
      if (out.length > MOST) await reader.cancel();
    }
  } catch {
    // Some programs write a few bytes too many, or too few. What came before them is right.
  }
  return out;
}

/** Five letters for four bytes. */
function from85(text: string): string {
  let out = '';
  for (const [five] of text.replace(/\s|~>?.*$/gs, '').replaceAll('z', '!!!!!').matchAll(/.{1,5}/g)) {
    const value = [...five.padEnd(5, 'u')].reduce((sum, c) => sum * 85 + c.charCodeAt(0) - 33, 0);
    out += [24, 16, 8, 0].slice(0, five.length - 1).map((shift) => String.fromCharCode(Math.floor(value / 2 ** shift) & 255)).join('');
  }
  return out;
}

/** Four inks in place of three colours. Screens show such a photo in the wrong ones. */
function isForPrint(jpeg: Uint8Array): boolean {
  for (let at = 2; at + 9 < jpeg.length && jpeg[at] === 0xff;) {
    const mark = jpeg[at + 1]!;
    if (mark >= 0xc0 && mark <= 0xc2) return jpeg[at + 9] === 4;
    at += 2 + jpeg[at + 2]! * 256 + jpeg[at + 3]!;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------------------------------
// The things in the file

const isDict = (value: Value | undefined): value is Dict => value instanceof Map;

class Pdf {
  readonly s: string;
  /** Where each thing begins, or itself when it was packed together with others. */
  private readonly places = new Map<number, number | { value: Value }>();
  private readonly known = new Map<number, Value>();
  private readonly fonts = new Map<Dict, Promise<Font>>();

  constructor(private readonly bytes: Uint8Array<ArrayBuffer>) {
    this.s = lettersOf(bytes);
  }

  /** Looks for the things themselves and not into the table of where they are, which is what is broken in broken files. A later one replaces an older one. */
  async open(): Promise<this> {
    for (const match of this.s.matchAll(/(?<!\d)(\d{1,9})[\0\t\n\f\r ]+\d{1,5}[\0\t\n\f\r ]+obj(?!\w)/g)) {
      const at = match.index + match[0].length;
      this.places.set(Number(match[1]), at);
      if (!/\/ObjStm/.test(this.s.slice(at, at + 400))) continue;
      const packed = this.read(at);
      if (!isDict(packed) || packed.get('Type') !== '/ObjStm') continue;
      const inside = await this.unpacked(at);
      const head = new Reader(inside);
      const first = Number(packed.get('First'));
      const list = Array.from({ length: Math.min(100_000, Number(packed.get('N')) || 0) }, () => [head.next(), head.next()] as [number, number]);
      for (const [number, place] of list) this.places.set(number, { value: new Reader(inside, first + place).next() ?? null });
    }
    this.known.clear();
    if (/\/Encrypt[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+R/.test(this.s)) throw new ApiFailure('unsupported', 'This PDF is protected, so its words cannot be taken out.', 'Open it, print it into a new PDF, and take that one.', 0);
    return this;
  }

  private read(at: number): Value {
    return new Reader(this.s, at).next() ?? null;
  }

  get(value: Value | undefined): Value {
    for (let steps = 0; value instanceof Ref && steps < 20; steps++) {
      const { number } = value;
      const place = this.places.get(number);
      value = this.known.get(number) ?? (place === undefined ? null : typeof place === 'number' ? this.read(place) : place.value);
      this.known.set(number, value);
    }
    return value ?? null;
  }

  dict(value: Value | undefined): Dict {
    const found = this.get(value);
    return isDict(found) ? found : new Map();
  }

  list(value: Value | undefined): Value[] {
    const found = this.get(value);
    return Array.isArray(found) ? found : [];
  }

  /** Photos lie in it as they were, as JPEG. Drawings and anything else that would have to be put together first are left out. */
  async photos(): Promise<Uint8Array<ArrayBuffer>[]> {
    const out: Uint8Array<ArrayBuffer>[] = [];
    for (const number of this.places.keys()) {
      const dict = this.dict(new Ref(number));
      const [last] = [this.get(dict.get('Filter'))].flat().map((f) => this.get(f)).slice(-1);
      const small = Math.min(Number(this.get(dict.get('Width'))), Number(this.get(dict.get('Height')))) < 200;
      if (dict.get('Subtype') !== '/Image' || (last !== '/DCTDecode' && last !== '/DCT') || small || this.get(dict.get('ColorSpace')) === '/DeviceCMYK') continue;
      const photo = bytesOf(await this.unpacked(new Ref(number), true));
      if (photo[0] === 0xff && photo[1] === 0xd8 && !isForPrint(photo)) out.push(photo);
    }
    return out;
  }

  /** What a stream holds, by reference or by where it begins. Empty for pictures and for ways of packing that no words come in, unless a photo is wanted. */
  async unpacked(source: Value | undefined, photo = false): Promise<string> {
    const at = source instanceof Ref ? this.places.get(source.number) : source;
    if (typeof at !== 'number') return '';
    const reader = new Reader(this.s, at);
    const dict = reader.next();
    reader.space();
    if (!isDict(dict) || !this.s.startsWith('stream', reader.at)) return '';
    const start = reader.at + 6 + (this.s.startsWith('\r\n', reader.at + 6) ? 2 : 1);
    const told = start + Number(this.get(dict.get('Length')));
    const end = /^\s*endstream/.test(this.s.slice(told, told + 20)) ? told : this.s.indexOf('endstream', start);
    const filters = [this.get(dict.get('Filter'))].flat().map((f) => this.get(f));
    let out = this.s.slice(start, end < 0 ? undefined : end);
    for (const [i, filter] of filters.entries()) {
      if (filter === null) continue;
      if (filter === '/FlateDecode' || filter === '/Fl') out = await inflated(i ? bytesOf(out) : this.bytes.subarray(start, end < 0 ? undefined : end));
      else if (filter === '/ASCII85Decode' || filter === '/A85') out = from85(out);
      else if (filter === '/ASCIIHexDecode' || filter === '/AHx') out = (new Reader(`<${out}>`).next() as Text).bytes;
      else return photo && i === filters.length - 1 ? out : '';
    }
    return out;
  }

  /** The pages in their order, each with what it can use. */
  pages(): { page: Dict; resources: Dict }[] {
    const seen = new Set<Value>();
    const under = (node: Value, inherited: Dict): { page: Dict; resources: Dict }[] => {
      const key = node instanceof Ref ? node.number : node;
      if (seen.has(key)) return [];
      seen.add(key);
      const page = this.dict(node);
      const resources = page.has('Resources') ? this.dict(page.get('Resources')) : inherited;
      return page.has('Kids') ? this.list(page.get('Kids')).flatMap((kid) => under(kid, resources)) : page.size ? [{ page, resources }] : [];
    };
    const all = [...this.places.keys()].map((number) => this.dict(new Ref(number)));
    const catalogue = all.findLast((d) => d.get('Type') === '/Catalog' && d.has('Pages'));
    const found = catalogue ? under(catalogue.get('Pages')!, new Map()) : [];
    return found.length ? found : all.flatMap((page) => (page.get('Type') === '/Page' ? [{ page, resources: this.dict(page.get('Resources')) }] : []));
  }

  font(dict: Dict): Promise<Font> {
    let font = this.fonts.get(dict);
    if (!font) this.fonts.set(dict, (font = fontOf(this, dict)));
    return font;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Which letters the codes stand for

interface Font {
  /** Two bytes for a letter instead of one. */
  double: boolean;
  letter: (code: number) => string | undefined;
  /** Of its size. */
  width: (code: number) => number;
}

const codeIn = (bytes: string): number => [...bytes].reduce((sum, c) => sum * 256 + c.charCodeAt(0), 0);
const utf16 = (bytes: string): string => (bytes.match(/[^]{2}/g) ?? []).map((two) => String.fromCharCode(codeIn(two))).join('');

/** The table that programs write into a PDF so that words can be copied out of it. */
function tableOf(text: string): { letters: Map<number, string>; bytes: number } {
  const letters = new Map<number, string>();
  const reader = new Reader(text, 0, false);
  let given: Value[] = [];
  let bytes = 0;
  for (let value = reader.next(); value !== undefined; value = reader.next()) {
    if (!(value instanceof Order)) {
      given.push(value);
      continue;
    }
    if (value.word === 'endcodespacerange') bytes = Math.max(bytes, ...given.map((g) => (g instanceof Text ? g.bytes.length : 0)));
    else if (value.word === 'endbfchar') {
      for (let i = 0; i + 1 < given.length; i += 2) {
        const [code, to] = [given[i], given[i + 1]];
        if (code instanceof Text && to instanceof Text) letters.set(codeIn(code.bytes), utf16(to.bytes));
      }
    } else if (value.word === 'endbfrange') {
      for (let i = 0; i + 2 < given.length; i += 3) {
        const [from, last, to] = [given[i], given[i + 1], given[i + 2]];
        if (!(from instanceof Text) || !(last instanceof Text)) continue;
        const start = codeIn(from.bytes);
        for (let n = 0; n <= Math.min(65_535, codeIn(last.bytes) - start); n++) {
          const letter = Array.isArray(to) ? to[n] : to;
          if (!(letter instanceof Text)) break;
          const whole = utf16(letter.bytes);
          letters.set(start + n, Array.isArray(to) ? whole : whole.slice(0, -1) + String.fromCharCode(whole.charCodeAt(whole.length - 1) + n));
        }
      }
    }
    given = [];
  }
  return { letters, bytes };
}

const NAMES = new Map('space  |exclam !|quotedbl "|numbersign #|dollar $|percent %|ampersand &|quotesingle \'|parenleft (|parenright )|asterisk *|plus +|comma ,|hyphen -|minus -|period .|slash /|zero 0|one 1|two 2|three 3|four 4|five 5|six 6|seven 7|eight 8|nine 9|colon :|semicolon ;|less <|equal =|greater >|question ?|at @|bracketleft [|backslash \\|bracketright ]|underscore _|braceleft {|bar \u00a6|braceright }|asciitilde ~|asciicircum ^|quoteleft ‘|quoteright ’|quotedblleft “|quotedblright ”|quotesinglbase ‚|quotedblbase „|endash –|emdash —|bullet •|ellipsis …|fi fi|fl fl|ff ff|ffi ffi|ffl ffl|germandbls ß|ae æ|AE Æ|oe œ|OE Œ|oslash ø|Oslash Ø|dotlessi ı|lslash ł|Lslash Ł|eth ð|Eth Ð|thorn þ|Thorn Þ|Euro €|sterling £|yen ¥|cent ¢|copyright ©|registered ®|trademark ™|degree °|section §|paragraph ¶|guillemotleft «|guillemotright »|guilsinglleft ‹|guilsinglright ›|multiply ×|divide ÷|plusminus ±|onehalf ½|onequarter ¼|threequarters ¾|periodcentered ·|exclamdown ¡|questiondown ¿|nbspace  |fraction ⁄'.split('|').map((entry) => { const at = entry.indexOf(' '); return [entry.slice(0, at), entry.slice(at + 1)]; }));
const ACCENTS: Record<string, string> = { grave: '\u0300', acute: '\u0301', circumflex: '\u0302', tilde: '\u0303', macron: '\u0304', breve: '\u0306', dotaccent: '\u0307', dieresis: '\u0308', ring: '\u030a', hungarumlaut: '\u030b', caron: '\u030c', cedilla: '\u0327', commaaccent: '\u0327', ogonek: '\u0328' };

/** "eacute" is é, "uni00E9" too, and "f_i.alt" is "fi". */
function letterNamed(name: string): string | undefined {
  const [plain = ''] = name.split('.');
  if (plain.includes('_')) return plain.split('_').map((part) => letterNamed(part) ?? '').join('');
  const known = NAMES.get(plain);
  if (known) return known === '\u00a6' ? '|' : known;
  if (/^[A-Za-z]$/.test(plain)) return plain;
  if (/^uni(?:[0-9A-F]{4})+$/.test(plain)) return utf16(bytesFromHex(plain.slice(3)));
  if (/^u[0-9A-F]{4,6}$/.test(plain)) return String.fromCodePoint(Math.min(0x10ffff, parseInt(plain.slice(1), 16)));
  const accent = /^[A-Za-z]./.test(plain) && ACCENTS[plain.slice(1)];
  return accent ? (plain[0]! + accent).normalize('NFC') : undefined;
}
const bytesFromHex = (digits: string): string => (new Reader(`<${digits}>`).next() as Text).bytes;

/** Roughly, for fonts that every program has, so that nobody writes down how wide they are. */
const usualWidth = (letter: string): number => (/[iljtfrI.,:;'!|()[\] ]/.test(letter) ? 0.29 : /[mwMW@%—]/.test(letter) ? 0.86 : /[A-Z]/.test(letter) ? 0.69 : 0.54);

async function fontOf(file: Pdf, dict: Dict): Promise<Font> {
  const encoding = file.get(dict.get('Encoding'));
  const table = tableOf(await file.unpacked(dict.get('ToUnicode')));
  if (dict.get('Subtype') === '/Type0') {
    const inner = file.dict(file.list(dict.get('DescendantFonts'))[0]);
    const usual = Number(file.get(inner.get('DW')) ?? 1000) / 1000;
    const widths = new Map<number, number>();
    const given = file.list(inner.get('W')).map((v) => file.get(v));
    for (let i = 0; i < given.length;) {
      const [from, next] = [Number(given[i]), given[i + 1]];
      if (Array.isArray(next)) {
        next.forEach((width, n) => widths.set(from + n, Number(file.get(width)) / 1000));
        i += 2;
      } else {
        for (let code = from; code <= Math.min(Number(next), from + 65_535); code++) widths.set(code, Number(given[i + 2]) / 1000);
        i += 3;
      }
    }
    // In some fonts for Chinese, Japanese and Korean the codes are the letters.
    const straight = typeof encoding === 'string' && /UCS2|UTF16/.test(encoding);
    return { double: table.bytes !== 1, letter: (code) => table.letters.get(code) ?? (straight ? String.fromCharCode(code) : undefined), width: (code) => widths.get(code) ?? usual };
  }
  const old = new Map<number, string>();
  const base = isDict(encoding) ? file.get(encoding.get('BaseEncoding')) : encoding;
  const signs = /Dingbats|Wingdings|Webdings|Symbol/i.test(String(file.get(dict.get('BaseFont')) ?? ''));
  const alphabet = new TextDecoder(base === '/MacRomanEncoding' ? 'macintosh' : 'windows-1252');
  if (isDict(encoding)) {
    let code = 0;
    for (const entry of file.list(encoding.get('Differences'))) {
      if (typeof entry === 'number') code = entry;
      else if (typeof entry === 'string') old.set(code++, letterNamed(entry.slice(1)) ?? '');
    }
  }
  const letter = (code: number): string => table.letters.get(code) ?? old.get(code) ?? (signs ? '•' : alphabet.decode(Uint8Array.of(code)));
  const first = Number(file.get(dict.get('FirstChar')) ?? 0);
  const widths = file.list(dict.get('Widths')).map((w) => Number(file.get(w)));
  const unit = dict.get('Subtype') === '/Type3' ? Number(file.get(file.list(dict.get('FontMatrix'))[0]) ?? 0.001) : 0.001;
  return { double: false, letter, width: (code) => (widths[code - first] === undefined ? usualWidth(letter(code)) : widths[code - first]! * unit) };
}

// ---------------------------------------------------------------------------------------------------------------------
// What is set on a page, and where

type Matrix = readonly [number, number, number, number, number, number];
const STILL: Matrix = [1, 0, 0, 1, 0, 0];
const times = (m: Matrix, n: Matrix): Matrix => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];

/** A few letters in a row. `along` and `across` are measured in the direction in which they run, so that turned text works too. */
interface Piece {
  text: string;
  size: number;
  way: number;
  along: number;
  end: number;
  across: number;
}

interface Page {
  pieces: Piece[];
  /** Letters that nobody can tell. With too many of them the words of a page are not worth anything. */
  unknown: number;
}

async function setPage(file: Pdf, content: string, resources: Dict, around: Matrix, out: Page, depth = 0): Promise<void> {
  const reader = new Reader(content, 0, false);
  const fonts = file.dict(resources.get('Font'));
  let state = { around, font: null as Font | null, size: 1, letters: 0, words: 0, stretch: 1, drop: 0, rise: 0 };
  const kept: (typeof state)[] = [];
  let [line, place]: [Matrix, Matrix] = [STILL, STILL];
  let given: Value[] = [];
  const number = (i: number): number => (typeof given[i] === 'number' ? given[i] as number : 0);
  const matrix = (): Matrix => [number(0), number(1), number(2), number(3), number(4), number(5)];
  const down = (x: number, y: number) => void (place = line = times([1, 0, 0, 1, x, y], line));
  const show = (value: Value | undefined): void => {
    const { font, size, stretch } = state;
    if (typeof value === 'number') place = times([1, 0, 0, 1, (-value / 1000) * size * stretch, 0], place);
    if (!(value instanceof Text)) return;
    if (!font) return void (out.unknown += value.bytes.length);
    const at = times(place, state.around);
    let [text, wide] = ['', 0];
    for (let i = 0; i < value.bytes.length; i += font.double ? 2 : 1) {
      const code = codeIn(value.bytes.slice(i, i + (font.double ? 2 : 1)));
      const letter = font.letter(code);
      if (letter === undefined) out.unknown++;
      text += letter ?? '';
      wide += (font.width(code) * size + state.letters + (code === 32 && !font.double ? state.words : 0)) * stretch;
    }
    const length = Math.hypot(at[0], at[1]) || 1;
    const [cos, sin] = [at[0] / length, at[1] / length];
    const [x, y] = [at[4] + state.rise * at[2], at[5] + state.rise * at[3]];
    const along = x * cos + y * sin;
    out.pieces.push({ text, size: Math.abs(size) * Math.hypot(at[2], at[3]), way: Math.atan2(sin, cos), along, end: along + wide * length, across: y * cos - x * sin });
    place = times([1, 0, 0, 1, wide, 0], place);
  };
  const orders: Record<string, () => void | Promise<void>> = {
    q: () => void kept.push({ ...state }),
    Q: () => void (state = kept.pop() ?? state),
    cm: () => void (state.around = times(matrix(), state.around)),
    BT: () => void (line = place = STILL),
    Tf: async () => {
      state.size = number(1);
      const font = typeof given[0] === 'string' && file.dict(fonts.get(given[0].slice(1)));
      state.font = font && font.size ? await file.font(font) : null;
    },
    Tc: () => void (state.letters = number(0)),
    Tw: () => void (state.words = number(0)),
    Tz: () => void (state.stretch = number(0) / 100),
    TL: () => void (state.drop = number(0)),
    Ts: () => void (state.rise = number(0)),
    Td: () => down(number(0), number(1)),
    TD: () => {
      state.drop = -number(1);
      down(number(0), number(1));
    },
    Tm: () => void (place = line = matrix()),
    'T*': () => down(0, -state.drop),
    Tj: () => show(given[0]),
    TJ: () => (Array.isArray(given[0]) ? given[0].forEach(show) : undefined),
    "'": () => {
      down(0, -state.drop);
      show(given[0]);
    },
    '"': () => {
      [state.words, state.letters] = [number(0), number(1)];
      down(0, -state.drop);
      show(given[2]);
    },
    // A page can set another small page in itself.
    Do: async () => {
      const source = typeof given[0] === 'string' ? file.dict(resources.get('XObject')).get(given[0].slice(1)) : undefined;
      const form = file.dict(source);
      if (form.get('Subtype') !== '/Form' || depth > 8) return;
      const own = file.list(form.get('Matrix')).map((v) => Number(file.get(v)));
      await setPage(file, await file.unpacked(source), form.has('Resources') ? file.dict(form.get('Resources')) : resources, times(own.length === 6 ? own as unknown as Matrix : STILL, state.around), out, depth + 1);
    },
    // A small picture right in the middle of the orders. Its bytes mean nothing here.
    ID: () => {
      const end = /[\0\t\n\f\r ]EI(?=[\0\t\n\f\r ]|$)/g;
      end.lastIndex = reader.at + 1;
      reader.at = end.exec(content) ? end.lastIndex : content.length;
    },
  };
  for (let value = reader.next(); value !== undefined; value = reader.next()) {
    if (value instanceof Order) {
      const order = Object.hasOwn(orders, value.word) ? orders[value.word]!() : undefined;
      if (order) await order;
      given = [];
    } else given.push(value);
  }
}

type Span = Pick<Line, 'text' | 'start' | 'end'>;
interface Cell {
  text: string;
  start: number;
  end: number;
}
interface Line extends Omit<Piece, 'along'> {
  start: number;
  /** What stands beside each other with a wide room between. */
  cells: Cell[];
  /** Where it ends, when it is a whole table. */
  low?: number;
}

/** A bullet or a number in front of an item. */
const MARK = String.raw`(?:[•◦▪●○■·*–\-\uf0b7\uf0a7]|\d{1,3}[.)])`;
const ONLY_MARK = new RegExp(`^${MARK}$`);
const ITEM = new RegExp(`^${MARK}\\s`);

/** Words and lines out of pieces. Many programs leave out the spaces and only move on. */
function linesOf(pieces: readonly Piece[]): Line[] {
  const lines: (Omit<Line, 'cells'> & { spans: Span[] })[] = [];
  let last: Piece | undefined;
  for (const piece of pieces) {
    if (!piece.text) continue;
    const line = lines.at(-1);
    const size = Math.max(last?.size ?? 0, piece.size);
    const same = last && Math.abs(piece.way - last.way) < 0.1 && Math.abs(piece.across - last.across) < size * 0.5;
    // The same words once more, a hair to the side, only make them bold.
    if (same && piece.text === last!.text && Math.abs(piece.along - last!.along) < size * 0.3 && piece.text.trim().length > 1) continue;
    const gap = same ? piece.along - last!.end : 0;
    const span = { text: piece.text, start: piece.along, end: piece.end };
    if (!line || !same || gap < -size) lines.push({ ...piece, start: piece.along, spans: [span] });
    else {
      line.end = Math.max(line.end, piece.end);
      const before = line.spans.at(-1)!;
      if (gap > size * 0.17) line.spans.push(span);
      else {
        before.text += piece.text;
        before.end = Math.max(before.end, piece.end);
      }
    }
    last = piece;
  }
  for (const line of lines) line.spans = closed(line.spans.filter(({ text }) => text.trim()));
  const rooms = lines.map(roomsIn);
  // Cells with several lines: the next one begins at the top again, to the right. Where that happens often there is a column.
  const columns = lines.flatMap((line, i) => {
    const before = lines[i - 1];
    const up = before && Math.abs(before.way - line.way) < 0.1 && line.across - before.across > line.size * 0.3 && line.start > before.start + line.size;
    return [...(up ? [line.start] : []), ...rooms[i]!.filter((r) => r.sure).map((r) => r.to)];
  });
  return lines.map(({ spans, ...line }, i) => {
    const beside = [i - 1, i + 1].filter((n) => lines[n] && Math.abs(lines[n].way - line.way) < 0.1 && Math.abs(lines[n].across - line.across) < line.size * 4).flatMap((n) => rooms[n]!);
    // A small room is one between two columns when it goes on in the row above or below.
    const parted = (n: number) => rooms[i]!.some((r) => r.after === n && (r.sure || beside.some((b) => Math.max(b.from, r.from) < Math.min(b.to, r.to)) || columns.filter((at) => Math.abs(at - r.to) < line.size * 0.2).length > 1));
    const cells: Cell[] = [];
    spans.forEach(({ text, start, end }, n) => {
      const cell = cells.at(-1);
      if (!cell || parted(n)) cells.push({ text, start, end });
      else Object.assign(cell, { text: `${cell.text} ${text}`, end: Math.max(cell.end, end) });
    });
    const said = cells.map((cell) => ({ ...cell, text: tidy(cell.text) })).filter((cell) => cell.text);
    return { ...line, cells: said, text: said.map((cell) => cell.text).join('\t') };
  }).filter((line) => line.text);
}

const middle = (all: readonly number[]): number => all.toSorted((a, b) => a - b)[Math.floor((all.length - 1) / 2)] ?? 0;
const gapsIn = (spans: readonly Span[]): number[] => spans.slice(1).map((span, i) => span.start - spans[i]!.end);

/** T I T L E S are often set like this, and are words all the same. */
function closed(spans: Span[]): Span[] {
  if (spans.length < 5 || spans.some(({ text }) => !/^\p{L}$/u.test(text.trim()))) return spans;
  const gaps = gapsIn(spans);
  const usual = middle(gaps);
  const words = [{ ...spans[0]! }];
  spans.slice(1).forEach((span, i) => {
    const word = words.at(-1)!;
    if (gaps[i]! > usual * 1.5) words.push({ ...span });
    else Object.assign(word, { text: word.text.trim() + span.text.trim(), end: span.end });
  });
  return words;
}

interface Room {
  after: number;
  from: number;
  to: number;
  sure: boolean;
}
/** Nobody leaves that much between two words, not even in a line that was stretched to the edge. */
const COLUMN = 2.5;
/** Where there is more between two words of a line than between the others. */
function roomsIn({ spans, size }: { spans: readonly Span[]; size: number }): Room[] {
  const gaps = gapsIn(spans);
  // In a line that was stretched to the edge all of them are wide. What is clearly a column does not count for that.
  const small = gaps.filter((gap) => gap < size * 1.8);
  const usual = small.length > 2 ? middle(small) : 0;
  return gaps.flatMap((gap, i) => ((gap > Math.max(size * 0.36, usual * 1.3) || gap > size * COLUMN) && !(i === 0 && ONLY_MARK.test(spans[0]!.text.trim())) ? [{ after: i + 1, from: spans[i]!.end, to: spans[i + 1]!.start, sure: gap > size * 1.8 }] : []));
}

const tidy = (text: string): string => text.replace(/[\ufb00-\ufb06]/g, (joined) => joined.normalize('NFKC')).replace(/[\u00a0\u2000-\u200a]/g, ' ').replace(/(?![\t\n])\p{Cc}/gu, '').replace(/ {2,}/g, ' ').replace(/ ?\t ?/g, '\t').trim();

// ---------------------------------------------------------------------------------------------------------------------
// Tables whose cells have several lines

interface Row {
  lines: Line[];
  /** For each cell its lines. */
  cells: Cell[][];
  top: number;
  low: number;
  /** One of its cells began at the top again: they come one after the other, and none goes on later. */
  jumped: boolean;
}

/** Begins, is centred or ends at the same place. */
const under = (a: Cell, b: Cell, size: number): boolean => Math.abs(a.start - b.start) < size || Math.abs(a.start + a.end - b.start - b.end) < size || Math.abs(a.end - b.end) < size * 0.3;

function rowsIn(lines: readonly Line[]): Row[] {
  const rows: Row[] = [];
  lines.forEach((line, i) => {
    const [row, before] = [rows.at(-1), lines[i - 1]];
    if (row && before && Math.abs(before.way - line.way) < 0.1 && Math.abs(before.size - line.size) < line.size * 0.4) {
      const step = before.across - line.across;
      const last = row.cells.at(-1)!;
      const below = line.cells.map((cell) => row.cells.findIndex((lines) => under(lines.at(-1)!, cell, line.size)));
      const next = step < -line.size * 0.3 && line.start > last[0]!.start + line.size && line.across < Math.min(row.top + line.size * 8, rows.at(-2)?.low ?? Infinity);
      const more = step > 0 && step < line.size * 1.9 && line.cells.length === 1 && under(last.at(-1)!, line.cells[0]!, line.size);
      // The other order: first the first line of every cell, then the second one of those that have one.
      const across = step > 0 && step < line.size * 1.4 && !row.jumped && below.every((n) => n > 0);
      if (next || more || across) {
        if (next) row.cells.push(...line.cells.map((cell) => [cell]));
        else line.cells.forEach((cell, n) => (more ? last : row.cells[below[n]!]!).push(cell));
        row.lines.push(line);
        Object.assign(row, { top: Math.max(row.top, line.across), low: Math.min(row.low, line.across), jumped: row.jumped || next });
        return;
      }
    }
    rows.push({ lines: [line], cells: line.cells.map((cell) => [cell]), top: line.across, low: line.across, jumped: false });
  });
  return rows;
}

const reach = (cell: readonly Cell[]): Omit<Cell, 'text'> => ({ start: Math.min(...cell.map((c) => c.start)), end: Math.max(...cell.map((c) => c.end)) });
const shared = (a: Omit<Cell, 'text'>, b: Omit<Cell, 'text'>): number => Math.min(a.end, b.end) - Math.max(a.start, b.start);

/** One line for the whole table, with a line for each of its rows in it. */
function asTable(rows: readonly Row[]): Line {
  const [first] = rows[0]!.lines;
  const all = rows.map((row) => row.cells.map(reach));
  const columns: Omit<Cell, 'text'>[] = [];
  // A cell that runs over two columns says nothing about where they are.
  for (const cell of all.flat().filter((c) => all.every((cells) => cells.filter((d) => shared(c, d) > 0).length < 2)).sort((a, b) => a.start - b.start)) {
    const last = columns.at(-1);
    if (last && shared(last, cell) > 0) last.end = Math.max(last.end, cell.end);
    else columns.push({ ...cell });
  }
  const text = rows.map((row, r) => {
    const cells = columns.map(() => '');
    row.cells.forEach((lines, c) => {
      const at = columns.map((column) => shared(column, all[r]![c]!)).reduce((best, much, i, each) => (much > each[best]! ? i : best), 0);
      // Its column is at least as wide as the longest line in it, and may go on until the next one begins.
      const { start, end } = columns[at] ?? all[r]![c]!;
      const most = (columns[at + 1]?.start ?? Infinity) - first!.size * 1.1 - start;
      const said = lines.reduce((sum, line, i) => {
        const before = lines[i - 1];
        const needs = before ? before.end - before.start + first!.size * 0.25 + firstWord(line) : 0;
        // The next word would have had room: somebody has begun a new line here.
        const own = before && (ITEM.test(line.text) || needs <= end - start || (needs <= most && (/[.!?:"”)]$/.test(before.text) || /^[\p{L} /-]{2,20}:/u.test(line.text))));
        return !before ? line.text : own ? `${sum}\v${line.text}` : /[\u00ad\u2010]$/.test(sum) ? sum.slice(0, -1) + line.text : `${sum}${sum.endsWith('-') ? '' : ' '}${line.text}`;
      }, '');
      cells[at] = [cells[at], said].filter(Boolean).join(' ');
    });
    return cells.join('\t');
  });
  return { ...first!, ...reach(rows.flatMap((row) => row.cells.flat())), text: text.join('\n'), across: rows[0]!.top, low: rows.at(-1)!.low };
}

/** Rows below each other with the same columns become a table. Everything else stays as it is. */
function withTables(lines: readonly Line[]): Line[] {
  const rows = rowsIn(lines);
  const reaches = rows.map((row) => row.cells.map(reach));
  const goesOn = (i: number) => {
    const [above, row] = [rows[i - 1], rows[i]];
    if (!above || !row || above.cells.length < 2 || row.cells.length < 2 || Math.abs(above.lines[0]!.way - row.lines[0]!.way) > 0.1) return false;
    const step = above.low - row.top;
    return step > 0 && step < row.lines[0]!.size * 5 && reaches[i]!.filter((cell) => reaches[i - 1]!.some((other) => shared(cell, other) > 0)).length > 1;
  };
  const out: Line[] = [];
  for (let from = 0, to = 1; from < rows.length; from = to++) {
    while (goesOn(to)) to++;
    out.push(...(to - from > 1 ? [asTable(rows.slice(from, to))] : rows[from]!.lines));
  }
  return out;
}

const alike = (a: Line, b: Line): boolean => Math.abs(a.way - b.way) < 0.1 && Math.abs(a.size - b.size) < b.size * 0.05;
const firstWord = ({ text, start, end }: Cell): number => (/^\S+/.exec(text)![0].length / text.length) * (end - start);

/** Which lines go on in the same paragraph as the line before: that one was broken off because their first word had no room in it any more. */
function goingOn(lines: readonly Line[]): boolean[] {
  const out = lines.map(() => false);
  const near = (a: Line, b: Line) => alike(a, b) && a.across - b.across > 0 && a.across - b.across < b.size * 1.9 && Math.abs(a.start - b.start) < b.size * 3 && !ITEM.test(b.text) && !`${a.text}${b.text}`.includes('\t');
  for (let from = 0, to = 1; from < lines.length; from = to++) {
    while (to < lines.length && near(lines[to - 1]!, lines[to]!)) to++;
    const block = lines.slice(from, to);
    const [top] = block;
    const full = (edge: number, i: number) => block[i - 1]!.end + firstWord(block[i]!) > edge;
    // How far the text around it goes. A narrow column has only itself to compare with, and there a list of sentences looks much the same.
    const wide = Math.max(...lines.filter((l) => alike(l, top!) && l.start < top!.start + top!.size && l.start > top!.start - top!.size * 4).map((l) => l.end));
    const own = Math.max(...block.map((l) => l.end));
    const rest = block.slice(0, -1);
    const column = rest.length > 1 && rest.every((_, i) => full(own, i + 1)) && rest.filter((l) => !/[.!?…:;”"']$/.test(l.text)).length > rest.length / 2;
    rest.forEach((line, i) => (out[from + i + 1] = column || (line.text.length > 40 && full(wide, i + 1))));
  }
  return out;
}

/** The size in which most of a document is set. */
function usualSize(lines: readonly Line[]): number {
  const letters = new Map<number, number>();
  for (const { size, text } of lines) letters.set(Math.round(size * 2) / 2, (letters.get(Math.round(size * 2) / 2) ?? 0) + text.length);
  return [...letters].reduce((most, one) => (one[1] > most[1] ? one : most), [0, 0])[0];
}

const rows = (a: Line, b: Line): boolean => a.text.includes('\t') && b.text.includes('\t');

function flowing(lines: readonly Line[], usual: number): string {
  const heading = ({ size, text }: Line) => size > usual * 1.15 && text.length < 120 && /\p{L}/u.test(text) && !text.includes('\t') && !ITEM.test(text);
  const joins = goingOn(lines);
  let out = '';
  lines.forEach((line, i) => {
    const before = lines[i - 1];
    const step = before ? (before.low ?? before.across) - line.across : 0;
    // These two hyphens are only there because the line ends.
    if (joins[i] && /[\u00ad\u2010]$/.test(out)) out = out.slice(0, -1);
    else if (joins[i]) out += out.endsWith('-') ? '' : ' ';
    else if (before) out += step > line.size * (rows(before, line) ? 5 : 1.9) || step < -line.size || !alike(before, line) ? '\n\n' : '\n';
    out += (heading(line) && !joins[i] ? '# ' : '') + line.text;
  });
  return out.replaceAll('\u00ad', '');
}

/** They run from right to left, and most files hold them the wrong way round. */
const BACKWARDS = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/g;

export const photosInPdf = async (bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>[]> => (await new Pdf(bytes).open()).photos();

/** One text for each page, in order. Empty for a page that is a picture, or whose letters nobody can tell. */
export async function wordsOfPdf(bytes: Uint8Array<ArrayBuffer>): Promise<string[]> {
  try {
    const file = await new Pdf(bytes).open();
    const pages: { lines: Line[]; unknown: number }[] = [];
    for (const { page, resources } of file.pages()) {
      const parts = page.get('Contents');
      const all = Array.isArray(file.get(parts)) ? file.list(parts) : [parts];
      const content: string[] = [];
      for (const part of all) content.push(await file.unpacked(part));
      const set: Page = { pieces: [], unknown: 0 };
      await setPage(file, content.join('\n'), resources, STILL, set);
      pages.push({ lines: withTables(linesOf(set.pieces)), unknown: set.unknown });
    }
    if (!pages.length) throw damaged();
    const usual = usualSize(pages.flatMap((p) => p.lines));
    return pages.map(({ lines, unknown }) => {
      const text = flowing(lines, usual);
      return unknown + (text.match(BACKWARDS)?.length ?? 0) > text.length / 3 ? '' : text;
    });
  } catch (error) {
    throw error instanceof ApiFailure ? error : damaged();
  }
}

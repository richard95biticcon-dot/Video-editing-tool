/**
 * Decides where every word of a title or caption goes. Works in reference pixels and measures at one fixed size, so
 * lines break in the same places in a small preview and in a 4K export.
 */
import type { TextStyle } from '@cutroom/core';
import { cssFont } from './fonts';

/** Part of a word in one colour. */
export interface Piece {
  text: string;
  accent: boolean;
  /** From the left edge of the word. */
  x: number;
}

export interface Word {
  pieces: Piece[];
  /** Left edge, from the left edge of the block. */
  x: number;
  width: number;
  line: number;
  /** Which token it came from. A token too wide for a line becomes several words. */
  token: number;
}

export interface Line {
  /** Left edge, from the left edge of the block. */
  x: number;
  width: number;
  /** Middle of the capital letters, from the top of the block. */
  middle: number;
  baseline: number;
  /** Indexes into words, end exclusive. */
  from: number;
  to: number;
}

export interface Layout {
  words: Word[];
  lines: Line[];
  /** Size of the text itself, without padding, outline or shadow. */
  width: number;
  height: number;
  /** Height of a capital letter. */
  capital: number;
  size: number;
}

/** A word before it has a place: `gap` is the space that separates it from the word before on the same line. */
export interface Token {
  pieces: { text: string; accent: boolean }[];
  gap: boolean;
  /** Starts a new line. */
  breaks: boolean;
}

const MEASURE = 200;
let ruler: OffscreenCanvasRenderingContext2D | null = null;

export function prepare(ctx: OffscreenCanvasRenderingContext2D, style: TextStyle, pixels: number): void {
  ctx.font = cssFont(style, pixels);
  ctx.letterSpacing = `${(style.tracking / 1000) * pixels}px`;
  ctx.fontKerning = 'normal';
  // Without this, small sizes are rounded to whole pixels and the preview spaces letters differently from the export.
  ctx.textRendering = 'geometricPrecision';
  ctx.textBaseline = 'alphabetic';
}

const segments = (text: string, by: 'grapheme' | 'word'): string[] => [...new Intl.Segmenter(undefined, { granularity: by }).segment(text)].map((s) => s.segment);
export const letters = (text: string): string[] => segments(text, 'grapheme');

/** Scripts written without spaces between words. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}]/u;
const RIGHT_TO_LEFT = /[\p{Script=Hebrew}\p{Script=Arabic}]/u;

/** Whether two words that follow each other are set with a space between them. */
export const spaced = (before: string, after: string): boolean => !(UNSPACED.test(before.slice(-1)) && UNSPACED.test(after.slice(0, 1)));

/** *Stars* around words mark the accent. A star on its own, as in "5* hotel" or "*Terms apply", is just a star. */
export function tokenize(text: string, uppercase: boolean): Token[] {
  const tokens: Token[] = [];
  let accent = false;
  let open: Token | null = null;
  let breaks = false;
  let gap = false;
  const add = (chunk: string) => {
    if (!open) tokens.push((open = { pieces: [], gap, breaks }));
    open.pieces.push({ text: chunk, accent });
    gap = breaks = false;
  };
  const source = (uppercase ? text.toUpperCase() : text).replace(/\r\n?/g, '\n');
  const marked = source.replace(/\*(?=\S)([^*]*[^*\s])\*/g, '\u0001$1\u0002');
  for (const part of marked.split(/(\u0001|\u0002|\n|[^\S\n\u00a0\u202f]+)/)) {
    if (!part) continue;
    if (part === '\u0001' || part === '\u0002') accent = part === '\u0001';
    else if (part === '\n') {
      // An empty line still takes up a line.
      if (breaks || !tokens.length) add('');
      open = null;
      breaks = true;
      gap = false;
    } else if (!part.trim() && !part.includes('\u00a0') && !part.includes('\u202f')) {
      open = null;
      gap = true;
    } else if (UNSPACED.test(part)) {
      for (const word of segments(part, 'word')) {
        // Closing punctuation must not start a line.
        if (/[\p{L}\p{N}]/u.test(word)) open = null;
        add(word);
      }
    } else add(part);
  }
  return tokens;
}

/** Never leave these at the end of a line when there is a choice. */
const WEAK = /^(a|an|the|to|of|in|on|at|for|and|or|but|is|my|your|our|i|i'm|with|that)$/i;

/**
 * Breaks words into as few lines as fit, then picks the breaks that make those lines most even. Costs steer it away from
 * a short word alone on the last line and from lines that end on "the" or "to".
 */
export function breakLines(widths: readonly number[], texts: readonly string[], gaps: readonly number[], max: number): number[] {
  const count = widths.length;
  const sums = [0];
  for (let i = 0; i < count; i++) sums.push(sums[i]! + widths[i]! + gaps[i]!);
  const width = (from: number, to: number) => sums[to]! - sums[from]! - gaps[from]!;
  const starts: number[] = [0];
  for (let i = 1; i < count; i++) if (width(starts[starts.length - 1]!, i + 1) > max + 0.01) starts.push(i);
  const lines = starts.length;
  if (lines === 1) return starts;
  const ideal = Math.min(max, width(0, count) / lines);
  const cost = (from: number, to: number): number => {
    const w = width(from, to);
    if (w > max + 0.01 && to - from > 1) return Infinity;
    const last = to === count;
    let c = ((w - ideal) / max) ** 2;
    if (!last && WEAK.test(texts[to - 1]!)) c += 0.02;
    if (!last && /[,.;:!?…]["”’)]*$/.test(texts[to - 1]!)) c -= 0.015;
    if (last && to - from === 1 && w < ideal * 0.5) c += 0.08;
    return c;
  };
  // best[k][i]: cheapest way to set the first i words in k lines.
  let best: { cost: number; breaks: number[] }[] = Array.from({ length: count + 1 }, (_, i) => ({ cost: i ? Infinity : 0, breaks: [] }));
  for (let k = 0; k < lines; k++) {
    best = best.map((_, to) => {
      let winner = { cost: Infinity, breaks: [] as number[] };
      for (let from = 0; from < to; from++) {
        const before = best[from]!;
        if (before.cost === Infinity) continue;
        const total = before.cost + cost(from, to);
        if (total < winner.cost) winner = { cost: total, breaks: [...before.breaks, from] };
      }
      return winner;
    });
  }
  const winner = best[count]!;
  return winner.cost === Infinity ? starts : winner.breaks;
}

/** Splits a word that is wider than a whole line. */
function chop(token: Token, max: number, measure: (text: string) => number): Token[] {
  const out: Token[] = [{ ...token, pieces: [] }];
  let width = 0;
  for (const piece of token.pieces) {
    for (const letter of letters(piece.text)) {
      const w = measure(letter);
      if (width + w > max && width > 0) {
        out.push({ pieces: [], gap: false, breaks: false });
        width = 0;
      }
      width += w;
      const { pieces } = out[out.length - 1]!;
      const last = pieces[pieces.length - 1];
      if (last?.accent === piece.accent) last.text += letter;
      else pieces.push({ text: letter, accent: piece.accent });
    }
  }
  return out;
}

/** Measures in reference pixels. The tracking after the last letter counts, as it does in the browser. */
function measuring(style: TextStyle): { ctx: OffscreenCanvasRenderingContext2D; measure: (text: string) => number } {
  const ctx = (ruler ??= new OffscreenCanvas(1, 1).getContext('2d')!);
  prepare(ctx, style, MEASURE);
  return { ctx, measure: (text) => (text ? (ctx.measureText(text).width * style.size) / MEASURE : 0) };
}

/** Width of the widest word. */
export function widestWord(tokens: Token[], style: TextStyle): number {
  const { measure } = measuring(style);
  return Math.max(0, ...tokens.map((t) => t.pieces.reduce((sum, p) => sum + measure(p.text), 0)));
}

/** `max` is the wrap width in reference pixels, `spread` extra room between words. */
export function layoutText(tokens: Token[], style: TextStyle, max: number, spread = 0): Layout {
  const { ctx, measure } = measuring(style);
  const space = measure(' ') + spread;
  const tracking = (style.tracking / 1000) * style.size;
  const capital = (ctx.measureText('H').actualBoundingBoxAscent * style.size) / MEASURE;

  const words: Word[] = [];
  const paragraphs: (Token & { index: number })[][] = [];
  tokens.forEach((token, index) => {
    if (token.breaks || !paragraphs.length) paragraphs.push([]);
    const whole = token.pieces.reduce((sum, p) => sum + measure(p.text), 0) - tracking;
    const parts = whole > max ? chop(token, max, measure) : [token];
    paragraphs[paragraphs.length - 1]!.push(...parts.map((part) => ({ ...part, index })));
  });
  const lines: Line[] = [];
  const pitch = style.size * style.lineHeight;
  for (const paragraph of paragraphs) {
    const texts = paragraph.map((t) => t.pieces.map((p) => p.text).join(''));
    // The last letter's tracking hangs over the edge, so it does not count against the wrap width.
    const widths = paragraph.map((t) => t.pieces.reduce((sum, p) => sum + measure(p.text), 0));
    const gaps = paragraph.map((t) => (t.gap ? space : 0));
    const starts = breakLines(widths, texts, gaps, max + tracking);
    starts.forEach((from, n) => {
      const to = starts[n + 1] ?? paragraph.length;
      const line: Line = { x: 0, width: 0, middle: (lines.length + 0.5) * pitch, baseline: 0, from: words.length, to: words.length + to - from };
      line.baseline = line.middle + capital / 2;
      let x = 0;
      for (let i = from; i < to; i++) {
        if (i > from) x += gaps[i]!;
        let at = 0;
        const pieces = paragraph[i]!.pieces.map((p) => {
          const piece = { ...p, x: at };
          at += measure(p.text);
          return piece;
        });
        words.push({ pieces, x, width: widths[i]! - tracking, line: lines.length, token: paragraph[i]!.index });
        x += widths[i]!;
      }
      line.width = Math.max(0, x - tracking);
      if (RIGHT_TO_LEFT.test(texts.slice(from, to).join(' '))) for (const word of words.slice(line.from)) word.x = line.width - word.x - word.width;
      lines.push(line);
    });
  }
  const width = Math.max(0, ...lines.map((l) => l.width));
  for (const line of lines) {
    line.x = style.align === 'left' ? 0 : (width - line.width) * (style.align === 'right' ? 1 : 0.5);
    for (let i = line.from; i < line.to; i++) words[i]!.x += line.x;
  }
  return { words, lines, width, height: lines.length * pitch, capital, size: style.size };
}

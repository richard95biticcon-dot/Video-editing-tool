/**
 * Lays out captions and paints their words as separate tiles, so words can light up, pop and slide without being
 * painted again on every frame.
 */
import { displayWord, displayWords, spaced, type CaptionStyle, type CaptionWord } from '@cutroom/core';
import { layoutText, widestWord, type Layout, type Token, type Word } from './layout';
import { drawWords, sheet, type Ink } from './text';

/** Words shown together. */
export interface Page {
  words: CaptionWord[];
  layout: Layout;
  /** The caption's style, set smaller when the words would not fit otherwise. */
  style: CaptionStyle;
}

const SMALLER = [1, 0.94, 0.88, 0.82, 0.76];

/** Room between words so that the box around the spoken one does not touch its neighbours. */
export const boxPadding = (style: CaptionStyle): number => Math.min(style.box.padX, style.size * 0.3) * 0.95;

function setPage(together: CaptionWord[], style: CaptionStyle, wrap: number, factor: number): Page {
  const texts = displayWords(together.map((w) => w.text), style.uppercase);
  const words = together.map((w, i) => ({ ...w, text: texts[i]! }));
  const tokens = words.map((w, i): Token => ({ pieces: [{ text: w.text, accent: Boolean(w.emphasis) }], gap: i > 0 && spaced(words[i - 1]!.text, w.text), breaks: false }));
  // Breaking a word in two reads worse than setting the phrase a little smaller.
  const fit = Math.min(factor, Math.max(0.4, wrap / Math.max(1, widestWord(tokens, style))));
  const boxed = style.animation === 'box';
  const own = { ...style, size: style.size * fit, stroke: { ...style.stroke, width: style.stroke.width * fit }, lineHeight: boxed ? Math.max(style.lineHeight, 1.3) : style.lineHeight };
  // A word that grows or gets a box needs more air around it than running text has.
  const spread = boxed ? boxPadding(own) * 0.85 : own.animation === 'pop' ? own.size * 0.09 : 0;
  return { words, style: own, layout: layoutText(tokens, own, wrap, spread) };
}

/** Cuts words into `count` runs of about the same length. */
function runs(words: CaptionWord[], count: number): CaptionWord[][] {
  const total = words.reduce((n, w) => n + w.text.length + 1, 0);
  const out: CaptionWord[][] = [[]];
  let at = 0;
  for (const word of words) {
    if (at >= (total * out.length) / count && out.length < count) out.push([]);
    out[out.length - 1]!.push(word);
    at += word.text.length + 1;
  }
  return out;
}

/** Keeps a caption within its number of lines: first by setting it smaller, then by showing it in parts. */
export function pagesOf(all: readonly CaptionWord[], style: CaptionStyle, wrap: number): Page[] {
  const words = all.filter((w) => displayWord(w.text, false));
  if (!words.length) return [];
  if (style.animation === 'single') return words.map((w) => setPage([w], style, wrap, 1));
  const most = Math.max(1, Math.round(style.maxLines));
  for (let parts = 1; ; parts++) {
    const groups = runs(words, parts);
    // Splitting beats setting a phrase much smaller, so parts after the first keep close to full size.
    for (const factor of parts === 1 ? SMALLER : SMALLER.slice(0, 3)) {
      const pages = groups.map((group) => setPage(group, style, wrap, factor));
      if (pages.every((p) => p.layout.lines.length <= most) || (parts >= words.length && factor === 0.88)) return pages;
    }
  }
}

/** A painted word in the sheet, and where its top-left corner lies in the caption's picture when nothing moves. */
export interface Tile {
  x: number;
  y: number;
  width: number;
  height: number;
  left: number;
  top: number;
}

export interface WordTiles {
  /** Null when the style has no outline. */
  outline: Tile | null;
  fill: Tile;
  /** In the colour of the spoken word. Painted at the size it pops to, so it is sharp once it rests there. */
  active: Tile;
  activeOutline: Tile | null;
}

const SHEET_WIDTH = 2048;

/**
 * Paints every word on its own. `x` and `y` are where the text block's top-left corner lies in the caption's picture,
 * `pops` how much larger each word is while it is spoken.
 */
export function paintWords({ layout, style }: Page, scale: number, x: number, y: number, pops: readonly number[]): { canvas: OffscreenCanvas; info: WordTiles[] } {
  const margin = Math.ceil((style.stroke.width + style.size * 0.35) * scale);
  const jobs: { tile: Tile; draw: (ctx: OffscreenCanvasRenderingContext2D) => void }[] = [];
  let [rowLeft, rowTop, rowHeight, widest] = [0, 0, 0, 0];
  const add = (index: number, size: number, part: 'outline' | 'fill', ink: Ink): Tile => {
    const word = layout.words[index]!;
    const line = layout.lines[word.line]!;
    const [middleX, middleY] = [x + (word.x + word.width / 2) * scale, y + line.middle * scale];
    const [halfX, halfY] = [(word.width / 2) * scale * size + margin * size, style.size * 0.75 * scale * size + margin * size];
    const [left, top] = [Math.floor(middleX - halfX), Math.floor(middleY - halfY)];
    const [width, height] = [Math.ceil(middleX + halfX) - left, Math.ceil(middleY + halfY) - top];
    if (rowLeft && rowLeft + width > SHEET_WIDTH) [rowLeft, rowTop, rowHeight] = [0, rowTop + rowHeight + 2, 0];
    const tile = { x: rowLeft, y: rowTop, width, height, left, top };
    rowLeft += width + 2;
    rowHeight = Math.max(rowHeight, height);
    widest = Math.max(widest, rowLeft);
    const [blockX, blockY] = [middleX - left - (word.x + word.width / 2) * scale * size, middleY - top - line.middle * scale * size];
    jobs.push({ tile, draw: (ctx) => drawWords(ctx, layout, style, scale * size, tile.x + blockX, tile.y + blockY, part, ink, index, index + 1) });
    return tile;
  };
  const outlined = style.stroke.width > 0;
  /** A word that is picked out keeps its colour while it is said. In the box only the colour that was made for the box can be read. */
  const keeps = style.animation !== 'box' && style.accent !== style.fill;
  const spoken = ({ pieces }: Word): Ink => (keeps && pieces.some((p) => p.accent) ? {} : { color: style.activeColor });
  const info = layout.words.map((word, i): WordTiles => ({
    outline: outlined ? add(i, 1, 'outline', {}) : null,
    fill: add(i, 1, 'fill', {}),
    active: add(i, pops[i]!, 'fill', spoken(word)),
    activeOutline: outlined ? add(i, pops[i]!, 'outline', {}) : null,
  }));
  const ctx = sheet(widest, rowTop + rowHeight);
  for (const { draw } of jobs) draw(ctx);
  return { canvas: ctx.canvas, info };
}

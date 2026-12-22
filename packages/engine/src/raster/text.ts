/** Paints laid-out text with Canvas2D: outline behind fill, label boxes, soft shadow. */
import type { TextStyle } from '@cutroom/core';
import { letters, prepare, type Layout } from './layout';

/** A painted picture and where the clip's own box lies in it. The picture is larger: shadows and outlines reach out of the box. */
export interface Painted {
  canvas: OffscreenCanvas;
  info: BoxInPicture;
}

export interface BoxInPicture {
  /** Top-left corner of the box in the picture, in picture pixels. */
  left: number;
  top: number;
  /** Size of the box in reference pixels. */
  width: number;
  height: number;
  /** Picture pixels per reference pixel. */
  scale: number;
}

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Context = OffscreenCanvasRenderingContext2D;

/** Bigger pictures than this are painted smaller and scaled up. Rounded up to steps of 64 they still fit on every graphics card. */
const MAX_SIDE = 4030;

/** Painted in software: these are small, drawn once, and must come out the same on every graphics card. */
export function sheet(width: number, height: number): Context {
  return new OffscreenCanvas(Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height))).getContext('2d', { willReadFrequently: true })!;
}

export const limitScale = (scale: number, width: number, height: number): number => Math.min(scale, MAX_SIDE / Math.max(1, width), MAX_SIDE / Math.max(1, height));

/** How far a style draws outside its letters, in reference pixels. */
export function overhang(style: TextStyle): number {
  const shadow = style.shadow.enabled ? style.shadow.blur * 1.5 + Math.max(Math.abs(style.shadow.x), Math.abs(style.shadow.y)) : 0;
  return Math.ceil(style.stroke.width + shadow + style.size * 0.35);
}

const alphaOf = (color: string): number => (color.length === 9 ? parseInt(color.slice(7), 16) / 255 : 1);

export interface Ink {
  /** Letters to draw of each word. Default: all of them. */
  visible?: (word: number) => number;
  /** Replaces the fill of every word. */
  color?: string;
  accent?: (word: number) => boolean;
}

/** Letters only. `x` and `y` are where the block's top-left corner goes, in picture pixels. */
export function drawWords(ctx: Context, layout: Layout, style: TextStyle, scale: number, x: number, y: number, part: 'outline' | 'fill' | 'both', ink: Ink = {}, from = 0, to = layout.words.length): void {
  prepare(ctx, style, style.size * scale);
  const each = (draw: (text: string, x: number, y: number, accent: boolean) => void) => {
    for (let i = from; i < to; i++) {
      const word = layout.words[i]!;
      const line = layout.lines[word.line]!;
      let left = ink.visible?.(i) ?? Infinity;
      for (const piece of word.pieces) {
        if (left <= 0) break;
        const all = left === Infinity ? null : letters(piece.text);
        const text = all && all.length > left ? all.slice(0, left).join('') : piece.text;
        left -= all?.length ?? 0;
        // Baselines sit on whole pixels, which keeps the flat bottoms of the letters sharp.
        if (text) draw(text, x + (word.x + piece.x) * scale, Math.round(y + line.baseline * scale), ink.accent?.(i) ?? piece.accent);
      }
    }
  };
  const colorOf = (accent: boolean) => ink.color ?? (accent ? style.accent : style.fill);
  if (part !== 'fill' && style.stroke.width > 0) {
    ctx.strokeStyle = style.stroke.color;
    ctx.lineWidth = style.stroke.width * 2 * scale;
    ctx.lineJoin = ctx.lineCap = 'round';
    each((text, at, base) => ctx.strokeText(text, at, base));
    // A see-through fill would otherwise show the inner half of the outline.
    if (part === 'both' && alphaOf(style.fill) < 1) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      each((text, at, base) => ctx.fillText(text, at, base));
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  if (part === 'outline') return;
  each((text, at, base, accent) => {
    if (style.fillTo && !accent && !ink.color) {
      const top = base - layout.capital * scale;
      const shade = ctx.createLinearGradient(0, top, 0, base + layout.size * 0.06 * scale);
      shade.addColorStop(0, style.fill);
      shade.addColorStop(1, style.fillTo);
      ctx.fillStyle = shade;
    } else ctx.fillStyle = colorOf(accent);
    ctx.fillText(text, at, base);
  });
}

/** Outline of one rounded shape hugging lines of different lengths, with the inner corners rounded too. */
function hug(ctx: Context, lines: { left: number; right: number; top: number; bottom: number }[], radius: number): void {
  // Two nearly equal lines get the same edge: a step too small for its corners looks like a mistake.
  for (let pass = 0; pass < lines.length; pass++) {
    for (let i = 1; i < lines.length; i++) {
      const [a, b] = [lines[i - 1]!, lines[i]!];
      if (Math.abs(a.right - b.right) < radius * 1.2) a.right = b.right = Math.max(a.right, b.right);
      if (Math.abs(a.left - b.left) < radius * 1.2) a.left = b.left = Math.min(a.left, b.left);
    }
  }
  const right: [number, number][] = [[lines[0]!.right, lines[0]!.top]];
  const left: [number, number][] = [[lines[0]!.left, lines[0]!.top]];
  for (let i = 1; i < lines.length; i++) {
    const [a, b] = [lines[i - 1]!, lines[i]!];
    if (a.right !== b.right) {
      const y = a.right > b.right ? a.bottom : b.top;
      right.push([a.right, y], [b.right, y]);
    }
    if (a.left !== b.left) {
      const y = a.left < b.left ? a.bottom : b.top;
      left.push([a.left, y], [b.left, y]);
    }
  }
  const last = lines[lines.length - 1]!;
  right.push([last.right, last.bottom]);
  left.push([last.left, last.bottom]);
  const points = [...right, ...left.reverse()];
  const distance = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const end = points[points.length - 1]!;
  ctx.moveTo((end[0] + points[0]![0]) / 2, (end[1] + points[0]![1]) / 2);
  points.forEach((p, i) => {
    const before = points[(i + points.length - 1) % points.length]!;
    const after = points[(i + 1) % points.length]!;
    ctx.arcTo(p[0], p[1], after[0], after[1], Math.min(radius, distance(before, p) / 2, distance(p, after) / 2));
  });
  ctx.closePath();
}

/** The label behind the text, in block coordinates, and the box it makes for the clip. */
export function labelOf(layout: Layout, style: TextStyle, shown: (line: number) => { from: number; to: number } | null = (i) => layout.lines[i] ?? null): { box: Area; lines: { left: number; right: number; top: number; bottom: number }[] } {
  const { mode, padX, padY } = style.box;
  if (mode === 'none') return { box: { x: 0, y: 0, width: layout.width, height: layout.height }, lines: [] };
  if (mode === 'block') {
    const box = { x: -padX, y: -padY, width: layout.width + padX * 2, height: layout.height + padY * 2 };
    return { box, lines: [{ left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height }] };
  }
  const half = style.size * 0.6 + padY;
  const lines = layout.lines.flatMap((line, i) => {
    const range = shown(i);
    if (!range || range.to <= range.from || !line.width) return [];
    const words = layout.words.slice(range.from, range.to);
    return [{ left: Math.min(...words.map((w) => w.x)) - padX, right: Math.max(...words.map((w) => w.x + w.width)) + padX, top: line.middle - half, bottom: line.middle + half }];
  });
  const first = layout.lines[0];
  const last = layout.lines[layout.lines.length - 1];
  return { box: { x: -padX, y: (first?.middle ?? 0) - half, width: layout.width + padX * 2, height: (last?.middle ?? 0) - (first?.middle ?? 0) + half * 2 }, lines };
}

export function drawLabel(ctx: Context, style: TextStyle, lines: { left: number; right: number; top: number; bottom: number }[], scale: number, x: number, y: number): void {
  if (!lines.length) return;
  const placed = lines.map((l) => ({ left: x + l.left * scale, right: x + l.right * scale, top: y + l.top * scale, bottom: y + l.bottom * scale }));
  ctx.beginPath();
  // Lines set far apart are separate labels.
  for (let from = 0, i = 1; i <= placed.length; i++) {
    if (i < placed.length && placed[i]!.top <= placed[i - 1]!.bottom) continue;
    const group = placed.slice(from, i);
    hug(ctx, group, Math.min(style.box.radius * scale, ...group.map((l) => (l.bottom - l.top) / 2)));
    from = i;
  }
  ctx.fillStyle = style.box.color;
  ctx.fill();
}

/** Puts a finished drawing on a new sheet with its shadow under it. Drawing them together keeps overlapping parts from casting twice. */
export function withShadow(ctx: Context, style: Pick<TextStyle, 'shadow'>, scale: number): Context {
  const { shadow } = style;
  if (!shadow.enabled || alphaOf(shadow.color) === 0) return ctx;
  const out = sheet(ctx.canvas.width, ctx.canvas.height);
  out.shadowColor = shadow.color;
  out.shadowBlur = shadow.blur * scale;
  out.shadowOffsetX = shadow.x * scale;
  out.shadowOffsetY = shadow.y * scale;
  out.drawImage(ctx.canvas, 0, 0);
  return out;
}

/** Everything a title shows, in one picture. */
export function paintText(layout: Layout, style: TextStyle, wantedScale: number, ink: Ink = {}): Painted {
  const { box, lines } = labelOf(layout, style);
  const margin = overhang(style);
  const scale = limitScale(wantedScale, box.width + margin * 2, box.height + margin * 2);
  const edge = Math.ceil(margin * scale);
  const ctx = sheet(box.width * scale + edge * 2, box.height * scale + edge * 2);
  const x = edge - box.x * scale;
  const y = edge - box.y * scale;
  drawLabel(ctx, style, lines, scale, x, y);
  if (style.box.mode === 'none') drawWords(ctx, layout, style, scale, x, y, 'both', ink);
  else {
    // The outline is cut out of its own sheet, or a see-through fill would open a hole in the label.
    const text = sheet(ctx.canvas.width, ctx.canvas.height);
    drawWords(text, layout, style, scale, x, y, 'both', ink);
    ctx.drawImage(text.canvas, 0, 0);
  }
  return { canvas: withShadow(ctx, style, scale).canvas, info: { left: edge, top: edge, width: box.width, height: box.height, scale } };
}

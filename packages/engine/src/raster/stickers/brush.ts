/**
 * What stickers are drawn with. A sticker is drawn twice: first all of it a little larger in one colour, which is the
 * edge it was cut out with, then itself. The light always comes from the upper left, so that they look like one set.
 */
import { DEFAULT_TEXT_STYLE, type TextStyle } from '@cutroom/core';
import { mix } from '../cards/kit';
import { layoutText, letters, prepare, tokenize, type Layout } from '../layout';
import { drawWords, sheet } from '../text';

type Context = OffscreenCanvasRenderingContext2D;
export type Point = [x: number, y: number];
/** A filled shape, or with a width a line that thick, in dashes when there are any. */
export type Part = Path2D | { line: Path2D; width: number; dash?: number[] };

export const INK = '#17181c';
export const PAPER = '#ffffff';

/** A darker tone of a colour, or with a negative share a lighter one. */
export const tone = (color: string, by: number): string => mix(color.slice(0, 7), by > 0 ? '#000000' : '#ffffff', Math.abs(by));

// ---------------------------------------------------------------------------------------------------------------------
// Paths

const drawn = new Map<string, Path2D>();
/** A path in the way SVG writes them. */
export function svg(d: string): Path2D {
  let path = drawn.get(d);
  if (!path) drawn.set(d, (path = new Path2D(d)));
  return path;
}

export function circle(x: number, y: number, radius: number): Path2D {
  const path = new Path2D();
  path.arc(x, y, Math.max(0, radius), 0, Math.PI * 2);
  return path;
}

export function oval(x: number, y: number, wide: number, tall: number): Path2D {
  const path = new Path2D();
  path.ellipse(x, y, Math.max(0, wide), Math.max(0, tall), 0, 0, Math.PI * 2);
  return path;
}

export function box(x: number, y: number, width: number, height: number, radius: number | number[] = 0): Path2D {
  const path = new Path2D();
  path.roundRect(x, y, width, height, radius);
  return path;
}

/** Corners joined by straight lines and rounded off, as far as the sides are long enough for it. */
export function rounded(points: Point[], radius: number): Path2D {
  const path = new Path2D();
  const at = (i: number): Point => points[(i + points.length) % points.length]!;
  path.moveTo((at(-1)[0] + at(0)[0]) / 2, (at(-1)[1] + at(0)[1]) / 2);
  points.forEach((p, i) => {
    const [a, b] = [at(i - 1), at(i + 1)];
    const [before, after] = [Math.hypot(a[0] - p[0], a[1] - p[1]), Math.hypot(b[0] - p[0], b[1] - p[1])];
    const cos = ((a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1])) / Math.max(1e-6, before * after);
    path.arcTo(...p, ...b, Math.min(radius, (Math.min(before, after) / 2) * Math.tan(Math.acos(Math.min(1, Math.max(-1, cos))) / 2)));
  });
  path.closePath();
  return path;
}

/** One soft closed line through all the points. */
export function smooth(points: Point[], closed = true): Path2D {
  const path = new Path2D();
  const at = (i: number): Point => points[closed ? (i + points.length) % points.length : Math.min(points.length - 1, Math.max(0, i))]!;
  path.moveTo(...at(0));
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    path.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, ...c);
  }
  if (closed) path.closePath();
  return path;
}

/** Points on a ring whose distance from the middle goes back and forth. */
export const spikes = (x: number, y: number, count: number, reach: (i: number) => number, turn = 0, flat = 1): Point[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = turn + (i / count) * Math.PI * 2 - Math.PI / 2;
    return [x + Math.cos(angle) * reach(i), y + Math.sin(angle) * reach(i) * flat];
  });

export const star = (x: number, y: number, tips: number, outer: number, inner: number, radius: number, turn = 0): Path2D => rounded(spikes(x, y, tips * 2, (i) => (i % 2 ? inner : outer), turn), radius);

/** A star with four hollow sides, like a glint. */
export function glint(x: number, y: number, reach: number): Path2D {
  const [path, k] = [new Path2D(), reach * 0.13];
  path.moveTo(x, y - reach);
  path.quadraticCurveTo(x + k, y - k, x + reach, y);
  path.quadraticCurveTo(x + k, y + k, x, y + reach);
  path.quadraticCurveTo(x - k, y + k, x - reach, y);
  path.quadraticCurveTo(x - k, y - k, x, y - reach);
  path.closePath();
  return path;
}

export function heart(x: number, y: number, size: number): Path2D {
  const path = new Path2D();
  path.addPath(svg('M0 48C-34 22-52 3-52-18C-52-37-38-48-25-48C-13-48-5-41 0-31C5-41 13-48 25-48C38-48 52-37 52-18C52 3 34 22 0 48Z'), new DOMMatrix([size / 104, 0, 0, size / 104, x, y]));
  return path;
}

type Line = Exclude<Part, Path2D>;
export const line = (width: number, ...points: Point[]): Line => {
  const path = new Path2D();
  points.forEach((p, i) => (i ? path.lineTo(...p) : path.moveTo(...p)));
  return { line: path, width };
};
export const dashed = (width: number, dash: number[], ...points: Point[]): Line => ({ ...line(width, ...points), dash });
export const curve = (width: number, d: string): Line => ({ line: svg(d), width });
export const ring = (x: number, y: number, radius: number, width: number): Line => ({ line: circle(x, y, radius), width });

/** The first part of a line through points, measured along it. */
export function stretch(points: Point[], share: number): Point[] {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]));
  let left = lengths.reduce((a, b) => a + b, 0) * Math.min(1, Math.max(0, share));
  const out: Point[] = [points[0]!];
  lengths.forEach((length, i) => {
    if (left <= 0) return;
    const [a, b, part] = [points[i]!, points[i + 1]!, Math.min(1, left / length)];
    out.push([a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]);
    left -= length;
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Words

export interface Words {
  layout: Layout;
  style: TextStyle;
  width: number;
  /** From the top of the capitals of the first line to the foot of the last one: what the eye sees as its height. */
  height: number;
  top: number;
}

interface Fit {
  font: string;
  /** Size of the letters at the most, and at the least. After that they take what room they need. */
  size: number;
  least?: number;
  width?: number;
  height?: number;
  lines?: number;
  weight?: number;
  lineHeight?: number;
}

export function set(text: string, { font, size, least = size * 0.4, width = Infinity, height = Infinity, lines = 1, weight = 800, lineHeight = 1.04 }: Fit): Words {
  const tokens = tokenize(text, false);
  for (let now = size; ; now *= 0.95) {
    const style: TextStyle = { ...DEFAULT_TEXT_STYLE, font, weight, size: Math.round(now * 10) / 10, lineHeight, align: 'center', tracking: now > 60 ? -15 : 0, shadow: { ...DEFAULT_TEXT_STYLE.shadow, enabled: false } };
    const layout = layoutText(tokens, style, Math.min(width, 4000));
    const [first, last] = [layout.lines[0], layout.lines.at(-1)];
    const top = first ? first.baseline - layout.capital : 0;
    const words = { layout, style, width: layout.width, height: last ? last.baseline - top : 0, top };
    // More words than were written means that one was broken in two.
    if (now * 0.95 < least || (layout.lines.length <= lines && layout.words.length <= tokens.length && words.height <= height)) return words;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The brush

/** The dark line of an inked sticker, and how far its colour lies beside it. */
const [LINE, OFF] = [7, 5];
/** How far the lit side reaches in from the lower right of a clean one. */
const SIDE = 9;

function trace(ctx: Context, part: Part, color: string, grow = 0): void {
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.fillStyle = ctx.strokeStyle = color;
  if (!(part instanceof Path2D)) {
    ctx.lineWidth = part.width + grow;
    ctx.setLineDash(part.dash ?? []);
    ctx.stroke(part.line);
    ctx.setLineDash([]);
    return;
  }
  ctx.fill(part);
  if (!grow) return;
  ctx.lineWidth = grow;
  ctx.stroke(part);
}

export class Brush {
  private spare: Context | null = null;
  /** Picture pixels per unit. */
  private readonly unit: number;

  constructor(
    private readonly ctx: Context,
    private readonly inked: boolean,
    /** Set while the edge is drawn. */
    private readonly edge: { width: number; color: string } | null,
  ) {
    this.unit = ctx.getTransform().a;
  }

  /** A width that is the same all over the sticker, for something that is drawn larger or smaller right now. */
  private even(width: number): number {
    const { a, b, c, d } = this.ctx.getTransform();
    return (width * this.unit) / Math.max(1e-6, Math.sqrt(Math.abs(a * d - b * c)));
  }

  /** The same place, moved on the finished sticker, however much of it is turned around right now: the light stays where it is. */
  private shifted(ctx: Context, by: number, down: number): void {
    const { a, b, c, d, e, f } = ctx.getTransform();
    ctx.setTransform(a, b, c, d, e + by * this.unit, f + down * this.unit);
  }

  /** Draws on a sheet of its own and lays that over the rest, so that what is erased there leaves the rest alone. */
  private apart(draw: (ctx: Context) => void): void {
    const { canvas } = this.ctx;
    const spare = (this.spare ??= sheet(canvas.width, canvas.height));
    spare.save();
    spare.setTransform(1, 0, 0, 1, 0, 0);
    spare.clearRect(0, 0, canvas.width, canvas.height);
    spare.setTransform(this.ctx.getTransform());
    draw(spare);
    spare.restore();
    this.ctx.save();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.drawImage(spare.canvas, 0, 0);
    this.ctx.restore();
  }

  /** A piece of the sticker, which the edge runs around. Several parts melt into one. */
  body(parts: Part | Part[], color: string, side = SIDE): void {
    const all = [parts].flat();
    const { ctx, edge, inked } = this;
    if (edge) return all.forEach((p) => trace(ctx, p, edge.color, this.even(edge.width * 2 + (inked ? LINE * 2 : 0))));
    if (!inked) return this.apart((on) => {
      all.forEach((p) => trace(on, p, side ? tone(color, 0.17) : color));
      if (!side) return;
      on.globalCompositeOperation = 'source-atop';
      this.shifted(on, -side, -side);
      all.forEach((p) => trace(on, p, color));
    });
    all.forEach((p) => trace(ctx, p, PAPER));
    this.within((on) => this.shifted(on, -OFF, OFF), () => all.forEach((p) => trace(ctx, p, color)));
    this.apart((on) => {
      all.forEach((p) => trace(on, p, INK, this.even(LINE * 2)));
      on.globalCompositeOperation = 'destination-out';
      all.forEach((p) => trace(on, p, INK));
    });
  }

  /** Closes a hole in the edge, behind something that is not filled itself. */
  behind(part: Part): void {
    if (this.edge) trace(this.ctx, part, this.edge.color, this.even(this.edge.width * 2));
  }

  /** Something drawn on a piece that is there already: it changes nothing about the edge. */
  mark(parts: Part | Part[], color: string): void {
    if (!this.edge) [parts].flat().forEach((p) => trace(this.ctx, p, color));
  }

  /** A fold or a gap between two fingers: a darker line on a clean sticker, the pen's on an inked one. */
  crease(parts: Part | Part[], color: string): void {
    this.mark(parts, this.inked ? INK : tone(color, 0.3));
  }

  /** A glint of light. An inked one has the white beside its colour instead. */
  shine(parts: Part | Part[], strength = 0.6): void {
    if (!this.inked) this.faded(strength, () => this.mark(parts, PAPER));
  }

  /** Words around a point. */
  words({ layout, style, width, height, top }: Words, x: number, y: number, color: string): void {
    if (!this.edge) drawWords(this.ctx, layout, style, 1, x - width / 2, y - height / 2 - top, 'fill', { color });
  }

  /** Words that stand on the picture itself, with the edge around their letters. */
  label({ layout, style, width, height, top }: Words, x: number, y: number, color: string): void {
    const [left, up] = [x - width / 2, y - height / 2 - top];
    if (this.edge) drawWords(this.ctx, layout, { ...style, stroke: { color: this.edge.color, width: this.edge.width * 0.9 } }, 1, left, up, 'both', { color: this.edge.color });
    else drawWords(this.ctx, layout, style, 1, left, up, 'fill', { color });
  }

  /** Words that run around a point, over and over until the ring is full, with a glint between them. */
  ring(text: string, font: string, [x, y]: Point, radius: number, size: number, color: string): void {
    if (this.edge || !text) return;
    const { ctx } = this;
    const all = letters(text);
    this.within(() => prepare(ctx, { ...DEFAULT_TEXT_STYLE, font, weight: 800, tracking: 0 }, size), () => {
      const wide = all.map((letter) => ctx.measureText(letter).width);
      const [length, round] = [wide.reduce((a, b) => a + b, 0), Math.PI * 2 * radius];
      const times = Math.max(1, Math.floor(round / (length + size * 1.1)));
      // More words than fit once around are set closer.
      const squeeze = Math.min(1, (round - size) / length);
      const gap = round / times - length * squeeze;
      let at = 0;
      const place = (advance: number, draw: () => void) => {
        this.turned((((at + advance / 2) / radius) * 180) / Math.PI, [x, y], draw);
        at += advance;
      };
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      for (let n = 0; n < times; n++) {
        all.forEach((letter, i) => place(wide[i]! * squeeze, () => ctx.fillText(letter, x, y - radius)));
        place(gap, () => ctx.fill(glint(x, y - radius - size * 0.36, size * 0.3)));
      }
    });
  }

  private within(change: (ctx: Context) => void, draw: () => void): void {
    this.ctx.save();
    change(this.ctx);
    draw();
    this.ctx.restore();
  }

  moved(x: number, y: number, draw: () => void): void {
    this.within((ctx) => ctx.translate(x, y), draw);
  }

  /** Degrees clockwise around a point. */
  turned(degrees: number, [x, y]: Point, draw: () => void): void {
    this.within((ctx) => {
      ctx.translate(x, y);
      ctx.rotate((degrees * Math.PI) / 180);
      ctx.translate(-x, -y);
    }, draw);
  }

  grown(by: number | Point, [x, y]: Point, draw: () => void): void {
    const [wide, tall] = typeof by === 'number' ? [by, by] : by;
    if (Math.abs(wide) < 0.001 || Math.abs(tall) < 0.001) return;
    this.within((ctx) => {
      ctx.translate(x, y);
      ctx.scale(wide, tall);
      ctx.translate(-x, -y);
    }, draw);
  }

  faded(opacity: number, draw: () => void): void {
    if (opacity > 0.004) this.within((ctx) => (ctx.globalAlpha *= Math.min(1, opacity)), draw);
  }

  /** Everything drawn inside is only seen within a shape. */
  inside(path: Path2D, draw: () => void): void {
    if (this.edge) return;
    this.within((ctx) => ctx.clip(path), draw);
  }

  /** Takes away what is there, for a worn print. Asked for last. */
  erase(parts: Part[]): void {
    if (!this.edge) this.within((ctx) => (ctx.globalCompositeOperation = 'destination-out'), () => parts.forEach((p) => trace(this.ctx, p, INK)));
  }
}

/**
 * What the ready-made graphics are drawn with. All measures are reference pixels, so that a card breaks its lines in the
 * same places in a small preview and in a 4K export, and is sharp in both.
 */
import { apart, DEFAULT_TEXT_STYLE, ease, inkOn, type CardFields, type Size, type TextStyle } from '@cutroom/core';
import { layoutText, tokenize, type Layout } from '../layout';
import { drawWords, limitScale, sheet, type Painted } from '../text';

type Context = OffscreenCanvasRenderingContext2D;
export type Point = [x: number, y: number];

/** The sound around the moment a card shows: the level at each number of seconds from now. */
export type Hear = (what: 'voice' | 'all', offsets: readonly number[], span: number) => number[];

/** A card with every line broken and every part in its place. What still moves is worked out for a moment and drawn. */
export interface Plan<M = unknown> extends Size {
  /** Drawn this much smaller than it measures. */
  shrink?: number;
  /** How far it draws outside its box. */
  reach?: number;
  at(t: number, hear: Hear): M;
  draw(pen: Pen, moment: M): void;
}

export interface Palette {
  background: string;
  ink: string;
  accent: string;
  /** Text on the accent. */
  onAccent: string;
  /** Text that matters less. */
  quiet: string;
  /** Tiles, tracks and lines on the background. */
  faint: string;
  /** The accent where it can be seen on the background, else the text colour. */
  marked: string;
  font: string;
}

export function mix(from: string, to: string, share: number): string {
  const part = (color: string, i: number) => parseInt(color.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(part(from, i) + (part(to, i) - part(from, i)) * share).toString(16).padStart(2, '0')).join('')}`;
}

export function paletteOf(card: CardFields): Palette {
  const [background, ink, accent] = [card.text('background'), card.text('ink') || '#ffffff', card.text('accent')] as const;
  return { background, ink, accent, onAccent: inkOn(accent), quiet: mix(ink, background, 0.35), faint: mix(background, ink, 0.1), marked: apart(accent, background) > 0.25 ? accent : ink, font: card.text('font') };
}

/** Text in its lines, ready to be drawn anywhere. */
export interface Block extends Size {
  layout: Layout;
  style: TextStyle;
}

interface Look {
  size: number;
  /** Smallest size it may shrink to, to stay within `lines`. After that it takes more lines: nothing is ever cut off. */
  min?: number;
  lines?: number;
  weight?: number;
  lineHeight?: number;
  align?: TextStyle['align'];
  color?: string;
}

export function write(text: string, { font, ink, marked }: Palette, width: number, { size, min = size * 0.7, lines = Infinity, weight = 600, lineHeight = 1.25, align = 'left', color = ink }: Look): Block {
  const tokens = tokenize(text, false);
  for (let now = size; ; now *= 0.94) {
    const style: TextStyle = { ...DEFAULT_TEXT_STYLE, font, weight, size: Math.round(now * 10) / 10, lineHeight, align, tracking: 0, fill: color, accent: marked, shadow: { ...DEFAULT_TEXT_STYLE.shadow, enabled: false } };
    const layout = layoutText(tokens, style, width);
    // More words than were written means that one was broken in two.
    if (now * 0.94 < min || (layout.lines.length <= lines && layout.words.length <= tokens.length)) return { layout, style, width: layout.width, height: layout.height };
  }
}

/** From the top of a block to the line its first words stand on. */
export const baseline = ({ layout }: Block): number => layout.lines[0]?.baseline ?? 0;

/** By the id of the media. The key says which pixels they are. */
export type Images = ReadonlyMap<string, { key: string; source: CanvasImageSource } & Size>;

export class Pen {
  constructor(
    private readonly ctx: Context,
    /** Picture pixels per reference pixel. */
    private readonly scale: number,
    private readonly edge: number,
    private readonly images: Images,
  ) {}

  /** Draws with the plain canvas, in reference pixels from the top left corner of the card. */
  freely(draw: (ctx: Context) => void): void {
    const { ctx, scale, edge } = this;
    ctx.save();
    ctx.translate(edge, edge);
    ctx.scale(scale, scale);
    ctx.beginPath();
    draw(ctx);
    ctx.restore();
  }

  /** With four radii, they go clockwise from the top left. */
  box(x: number, y: number, width: number, height: number, radius: number | number[], color: string): void {
    if (width <= 0 || height <= 0) return;
    this.freely((ctx) => {
      ctx.roundRect(x, y, width, height, radius);
      ctx.fillStyle = color;
      ctx.fill();
    });
  }

  circle(x: number, y: number, radius: number, color: string): void {
    this.box(x - radius, y - radius, radius * 2, radius * 2, radius, color);
  }

  /** A line through points, or as much of it as `share` says, measured along its length. */
  line(points: Point[], width: number, color: string, share = 1): void {
    if (share <= 0) return;
    this.freely((ctx) => {
      const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]));
      let left = lengths.reduce((a, b) => a + b, 0) * share;
      ctx.moveTo(...points[0]!);
      lengths.forEach((length, i) => {
        if (left <= 0) return;
        const [a, b, part] = [points[i]!, points[i + 1]!, Math.min(1, left / length)];
        ctx.lineTo(a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part);
        left -= length;
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.stroke();
    });
  }

  words({ layout, style }: Block, x: number, y: number, more: { color?: string; letters?: number } = {}): void {
    const { scale, edge } = this;
    let left = more.letters ?? Infinity;
    // Known before anything is drawn, because words are asked for once for each pass over them.
    const visible = layout.words.map((word) => {
      const shown = Math.max(0, left);
      left -= word.pieces.reduce((n, p) => n + [...p.text].length, 0) + (more.letters === undefined ? 0 : 1);
      return shown;
    });
    drawWords(this.ctx, layout, style, scale, edge + x * scale, edge + y * scale, 'fill', { visible: (i) => visible[i]!, ...(more.color ? { color: more.color } : {}) });
  }

  /** Everything drawn inside is grown from a point, or fades in, or stays within a rounded box. */
  within({ grow = 1, from = [0, 0], opacity = 1, box }: { grow?: number; from?: Point; opacity?: number; box?: [x: number, y: number, width: number, height: number, radius: number] }, draw: () => void): void {
    const { ctx, scale, edge } = this;
    if (opacity <= 0 || grow <= 0) return;
    ctx.save();
    ctx.globalAlpha *= opacity;
    const [x, y] = [edge + from[0] * scale, edge + from[1] * scale];
    ctx.translate(x, y);
    ctx.scale(grow, grow);
    ctx.translate(-x, -y);
    if (box) {
      ctx.beginPath();
      ctx.roundRect(edge + box[0] * scale, edge + box[1] * scale, box[2] * scale, box[3] * scale, box[4] * scale);
      ctx.clip();
    }
    draw();
    ctx.restore();
  }

  /** Something that arrives with a small overshoot. `p` is how far it is. */
  pop(p: number, from: Point, draw: () => void): void {
    this.within({ opacity: Math.min(1, p * 2), grow: 0.7 + 0.3 * ease('back', p), from }, draw);
  }

  /** Fills a rounded box with a picture. False when there is none, so that something else can stand there. */
  picture(id: string, x: number, y: number, width: number, height: number, radius: number, fit: 'cover' | 'contain' = 'cover'): boolean {
    const image = this.images.get(id);
    if (!image) return false;
    const size = (fit === 'cover' ? Math.max : Math.min)(width / image.width, height / image.height);
    const [w, h] = [image.width * size, image.height * size];
    this.within({ box: [x, y, width, height, radius] }, () => this.freely((ctx) => {
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image.source, x + (width - w) / 2, y + (height - h) / 2, w, h);
    }));
    return true;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Signs. Neutral ones: none of them belongs to an app.

  star(x: number, y: number, size: number, color: string): void {
    this.freely((ctx) => {
      for (let i = 0; i < 10; i++) {
        const reach = (size / 2) * (i % 2 ? 0.46 : 1.04);
        ctx.lineTo(x + size / 2 + Math.sin((i / 5) * Math.PI) * reach, y + size * 0.54 - Math.cos((i / 5) * Math.PI) * reach);
      }
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.08;
      ctx.stroke();
      ctx.fill();
    });
  }

  tick(x: number, y: number, size: number, color: string, share = 1): void {
    this.line([[x + size * 0.26, y + size * 0.53], [x + size * 0.44, y + size * 0.7], [x + size * 0.75, y + size * 0.34]], size * 0.11, color, share);
  }

  magnifier(x: number, y: number, size: number, color: string): void {
    this.freely((ctx) => {
      ctx.arc(x + size * 0.42, y + size * 0.42, size * 0.31, 0, Math.PI * 2);
      ctx.moveTo(x + size * 0.65, y + size * 0.65);
      ctx.lineTo(x + size * 0.9, y + size * 0.9);
      ctx.strokeStyle = color;
      ctx.lineWidth = size * 0.11;
      ctx.lineCap = 'round';
      ctx.stroke();
    });
  }

  bell(x: number, y: number, size: number, color: string): void {
    this.freely((ctx) => {
      ctx.translate(x, y);
      ctx.scale(size, size);
      ctx.moveTo(0.2, 0.7);
      ctx.bezierCurveTo(0.3, 0.6, 0.27, 0.5, 0.27, 0.42);
      ctx.bezierCurveTo(0.27, 0.27, 0.37, 0.19, 0.5, 0.19);
      ctx.bezierCurveTo(0.63, 0.19, 0.73, 0.27, 0.73, 0.42);
      ctx.bezierCurveTo(0.73, 0.5, 0.7, 0.6, 0.8, 0.7);
      ctx.closePath();
      ctx.moveTo(0.6, 0.76);
      ctx.arc(0.5, 0.76, 0.1, 0, Math.PI);
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.05;
      ctx.stroke();
      ctx.fill();
    });
  }

  /** Whose words these are: their picture, else their initials, else the outline of a person. */
  avatar({ picture, name }: { picture: string; name: string }, x: number, y: number, size: number, { accent, onAccent, font, ink, marked }: Pick<Palette, 'accent' | 'onAccent' | 'font' | 'ink' | 'marked'>): void {
    if (this.picture(picture, x, y, size, size, size / 2)) return;
    this.circle(x + size / 2, y + size / 2, size / 2, accent);
    const letters = /^\s*(\[|$)/.test(name) ? '' : (name.match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 2).map((w) => [...w][0]!.toUpperCase()).join('');
    if (letters) {
      const block = write(letters, { font, ink, marked } as Palette, size, { size: size * 0.42, weight: 700, color: onAccent, lineHeight: 1 });
      this.words(block, x + (size - block.width) / 2, y + (size - block.height) / 2);
      return;
    }
    this.within({ box: [x, y, size, size, size / 2] }, () => {
      this.circle(x + size / 2, y + size * 0.4, size * 0.17, onAccent);
      this.circle(x + size / 2, y + size * 0.96, size * 0.33, onAccent);
    });
  }
}

/** Room around the card for things that overshoot. */
const EDGE = 16;

export function paintPlan(plan: Plan, moment: unknown, wanted: number, images: Images): Painted {
  const { width, height, shrink = 1, reach = EDGE } = plan;
  const scale = limitScale(wanted * shrink, width + reach * 2, height + reach * 2);
  const edge = Math.ceil(reach * scale);
  const ctx = sheet(width * scale + edge * 2, height * scale + edge * 2);
  plan.draw(new Pen(ctx, scale, edge, images), moment);
  return { canvas: ctx.canvas, info: { left: edge, top: edge, width: width * shrink, height: height * shrink, scale: scale / shrink } };
}

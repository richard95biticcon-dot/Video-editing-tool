/** Small building blocks for the compositor suites: projects made of a few clips, synthetic pictures, pixel reading. */
import '@fontsource-variable/inter';
import '@fontsource/anton';
import '@fontsource/archivo-black';
import '@fontsource/bangers';
import '@fontsource/caveat/700.css';
import '@fontsource/dm-serif-display';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/800.css';
import '@fontsource/montserrat/900.css';
import '@fontsource/oswald/700.css';
import '@fontsource/permanent-marker';
import '@fontsource/playfair-display/600-italic.css';
import '@fontsource/poppins/700.css';
import '@fontsource/poppins/800.css';
import '@fontsource/roboto/700.css';
import '@fontsource/space-grotesk/700.css';
import { DEFAULT_TEXT_STYLE, makeAsset, makeClip, makeProject, makeSequence, makeTrack, type Asset, type Clip, type ClipKind, type Project, type Sequence, type TextStyle, type Track } from '@cutroom/core';
import type { Compositor, Lut, Picture, PictureSource, RenderOptions } from '../src/contract';
import { createCompositor } from '../src/gl';

export type Ctx = OffscreenCanvasRenderingContext2D;

export function drawing(width: number, height: number, draw: (ctx: Ctx) => void): OffscreenCanvas {
  const canvas = new OffscreenCanvas(width, height);
  draw(canvas.getContext('2d', { willReadFrequently: true })!);
  return canvas;
}

/** Media that exists only in this page, handed to the compositor the way the decoder would. */
export class Library implements PictureSource {
  readonly assets: Record<string, Asset> = {};
  private made = new Map<string, Picture | null>();
  private luts = new Map<string, Lut>();

  add(id: string, source: Picture['source'] | null, fields: Partial<Asset> = {}, picture: Partial<Picture> = {}): string {
    const width = source instanceof VideoFrame ? source.displayWidth : (source?.width ?? 1);
    const height = source instanceof VideoFrame ? source.displayHeight : (source?.height ?? 1);
    this.assets[id] = makeAsset({ id, kind: 'image', name: id, width, height, ...fields });
    this.made.set(id, source && { key: id, source, width, height, rotation: 0, premultiplied: true, ...picture });
    return id;
  }

  addLut(id: string, lut: Lut): string {
    this.assets[id] = makeAsset({ id, kind: 'lut', name: id });
    this.luts.set(id, lut);
    return id;
  }

  /** Hands out a new picture under a new key, as a playing video does. */
  replace(id: string, source: Picture['source'], key: string): void {
    this.made.set(id, { ...this.made.get(id)!, source, key });
  }

  picture = (asset: Asset): Picture | null => this.made.get(asset.id) ?? null;
  lut = (asset: Asset): Lut | null => this.luts.get(asset.id) ?? null;
}

export interface Scene {
  project: Project;
  seq: Sequence;
}

let ids = 0;

export const clip = (kind: ClipKind, fields: Partial<Clip> = {}): Clip => makeClip(kind, { id: `clip${++ids}`, start: 0, duration: 60, ...fields });

export const title = (text: string, fields: Partial<Clip> = {}, style: Partial<TextStyle> = {}): Clip => clip('text', { text: { text, width: 0.86, style: { ...DEFAULT_TEXT_STYLE, ...style } }, ...fields });

/** One track per entry, first at the bottom. */
export function scene(tracks: (Clip | Clip[] | Track)[], assets: Record<string, Asset> = {}, fields: Partial<Sequence> = {}): Scene {
  const seq = makeSequence({ id: 'seq', background: '#000000', ...fields, tracks: tracks.map((t) => ('clips' in t ? t : makeTrack('video', { clips: Array.isArray(t) ? t : [t] }))) });
  return { seq, project: makeProject('test', 'edit', { assets, sequences: { [seq.id]: seq } }) };
}

export class Pixels {
  constructor(
    readonly data: Uint8Array | Uint8ClampedArray,
    readonly width: number,
    readonly height: number,
  ) {}

  at(x: number, y: number): [number, number, number, number] {
    const i = (Math.floor(y) * this.width + Math.floor(x)) * 4;
    return [this.data[i]!, this.data[i + 1]!, this.data[i + 2]!, this.data[i + 3]!];
  }

  /** Mean absolute difference per channel, 0..255. */
  difference(other: Pixels): number {
    let sum = 0;
    for (let i = 0; i < this.data.length; i++) sum += Math.abs(this.data[i]! - other.data[i]!);
    return sum / this.data.length;
  }

  largest(other: Pixels): number {
    let most = 0;
    for (let i = 0; i < this.data.length; i++) most = Math.max(most, Math.abs(this.data[i]! - other.data[i]!));
    return most;
  }

  canvas(): OffscreenCanvas {
    return drawing(this.width, this.height, (ctx) => ctx.putImageData(new ImageData(Uint8ClampedArray.from(this.data), this.width, this.height), 0, 0));
  }

  /** Averages down by whole-number steps, the fairest way to compare two sizes. */
  shrink(by: number): Pixels {
    const [w, h] = [Math.floor(this.width / by), Math.floor(this.height / by)];
    const out = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let c = 0; c < 4; c++) {
          let sum = 0;
          for (let j = 0; j < by; j++) for (let i = 0; i < by; i++) sum += this.data[((y * by + j) * this.width + x * by + i) * 4 + c]!;
          out[(y * w + x) * 4 + c] = sum / (by * by);
        }
      }
    }
    return new Pixels(out, w, h);
  }
}

/** Sizes share one compositor each: starting a graphics context for every test would be slow. */
const open = new Map<string, Compositor>();

export function compositor(width: number, height: number): Compositor {
  const key = `${width}x${height}`;
  let c = open.get(key);
  if (!c) open.set(key, (c = createCompositor(new OffscreenCanvas(width, height))));
  return c;
}

export async function draw(s: Scene, library: PictureSource, width: number, height: number, frame = 0, options?: RenderOptions): Promise<Pixels> {
  const c = compositor(width, height);
  c.render(s.project, s.seq.id, frame, library, options);
  return new Pixels(await c.readRgba(), width, height);
}

/** Stands in for footage: a face, a product, sky, foliage, fine detail and strong colours. `variant` 1 is another shot. */
export function photo(width: number, height: number, variant = 0): OffscreenCanvas {
  return drawing(width, height, (ctx) => {
    const u = Math.min(width, height) / 100;
    const [w, h] = [width / u, height / u];
    ctx.scale(u, u);
    const fill = (style: string | CanvasGradient, path: () => void) => {
      ctx.fillStyle = style;
      ctx.beginPath();
      path();
      ctx.fill();
    };
    const shade = (x0: number, y0: number, x1: number, y1: number, ...stops: string[]) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
      return g;
    };
    const night = variant === 1;
    fill(night ? shade(0, 0, 0, h, '#1b1440', '#5b2a6e', '#d8586a', '#f2a65a') : shade(0, 0, 0, h * 0.7, '#3f86c9', '#a9d4ee', '#fbe9cf'), () => ctx.rect(0, 0, w, h));
    const sun = ctx.createRadialGradient(w * 0.74, h * 0.2, 0, w * 0.74, h * 0.2, 34);
    sun.addColorStop(0, '#fffdf2');
    sun.addColorStop(0.22, night ? '#fff3d9' : '#fff6cf');
    sun.addColorStop(0.24, night ? '#fff3d955' : '#fff1b688');
    sun.addColorStop(1, '#ffffff00');
    fill(sun, () => ctx.rect(0, 0, w, h));
    for (let layer = 0; layer < 3; layer++) {
      fill(night ? ['#472a5e', '#2c1c47', '#170f2c'][layer]! : ['#7fa88b', '#4f8258', '#2d5b38'][layer]!, () => {
        ctx.moveTo(0, h);
        for (let x = 0; x < w + 2; x += 2) ctx.lineTo(x, h * (0.56 + layer * 0.09) + Math.sin(x * 0.07 * (layer + 1) + layer * 2 + variant) * 5 + Math.sin(x * 0.31 + layer) * 1.2);
        ctx.lineTo(w, h);
      });
    }
    const [x, y] = [w * (night ? 0.62 : 0.4), h * 0.52];
    fill(shade(x - 30, y + 24, x + 30, y + 60, night ? '#e4b23a' : '#c8344f', night ? '#a8721f' : '#7d1a34'), () => ctx.ellipse(x, y + 62, 31, 38, 0, 0, Math.PI * 2));
    fill('#c98d6d', () => ctx.rect(x - 7, y + 12, 14, 18));
    fill(night ? '#2a1712' : '#4a2c1c', () => ctx.ellipse(x, y - 5, 21, 25, 0, 0, Math.PI * 2));
    fill(shade(x - 16, y - 10, x + 18, y + 14, '#f0c3a2', '#dc9f7c', '#b97a5b'), () => ctx.ellipse(x, y, 16.5, 21, 0, 0, Math.PI * 2));
    for (const side of [-1, 1]) {
      fill('#ffffff', () => ctx.ellipse(x + side * 6.4, y - 3, 3, 1.9, 0, 0, Math.PI * 2));
      fill('#31536b', () => ctx.arc(x + side * 6.4, y - 3, 1.6, 0, Math.PI * 2));
      fill('#101010', () => ctx.arc(x + side * 6.4, y - 3, 0.8, 0, Math.PI * 2));
    }
    fill('#b23a48', () => ctx.ellipse(x, y + 10, 5.4, 1.9, 0, 0, Math.PI * 2));
    const [px, py] = [w * (night ? 0.16 : 0.78), h * 0.66];
    fill(shade(px - 8, 0, px + 8, 0, '#0d5c63', '#3fc1c9', '#0b4a50'), () => ctx.roundRect(px - 8, py, 16, 36, 3));
    fill('#f4f1de', () => ctx.roundRect(px - 8, py + 12, 16, 14, 0.5));
    fill('#e07a5f', () => ctx.roundRect(px - 4, py - 8, 8, 9, 1.4));
    ctx.fillStyle = '#1d1d1d';
    ctx.font = '700 4.4px "Inter Variable"';
    ctx.textAlign = 'center';
    ctx.fillText('GLOW', px, py + 18);
    ctx.font = '500 2px "Inter Variable"';
    ctx.fillText('serum 30 ml', px, py + 22);
    ['#ff2d2d', '#ff9f1c', '#ffe600', '#2ec4b6', '#2f6bff', '#b5179e', '#ffffff', '#7f7f7f', '#000000'].forEach((c, i) => fill(c, () => ctx.rect(4 + i * 5, h - 9, 5, 5)));
    for (let i = 0; i < 14; i++) fill(i % 2 ? '#ffffff' : '#000000', () => ctx.rect(w - 24 + i * 1.4, h - 9, 0.7 + i * 0.05, 5));
  });
}

/** Pictures with captions under them, in rows. */
export function contactSheet(cells: { name: string; image: CanvasImageSource & { width: number; height: number } }[], columns: number, width: number): OffscreenCanvas {
  const first = cells[0]!.image;
  const height = Math.round((width * first.height) / first.width);
  const label = 22;
  const rows = Math.ceil(cells.length / columns);
  return drawing(columns * (width + 8) + 8, rows * (height + label + 8) + 8, (ctx) => {
    ctx.fillStyle = '#1b1b1f';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.font = '14px Inter Variable, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.imageSmoothingQuality = 'high';
    cells.forEach(({ name, image }, i) => {
      const x = 8 + (i % columns) * (width + 8);
      const y = 8 + Math.floor(i / columns) * (height + label + 8);
      ctx.drawImage(image, x, y, width, height);
      ctx.fillText(name, x + 2, y + height + 16, width);
    });
  });
}

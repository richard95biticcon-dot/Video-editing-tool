/** Turns what a clip holds into one picture and the place it goes, whatever kind of clip it is. */
import { clipSize, croppedBox, drawsItself, invertMap, layerBox, pictureInBox, refScale, STILL, takeAt, type Asset, type Box, type Clip, type Layer, type Row, type Size } from '@cutroom/core';
import type { PictureSource } from '../contract';
import { layoutCard, paintPlan, type Hear, type Images } from '../raster/cards';
import { fontVersion } from '../raster/fonts';
import { layoutText, letters, tokenize } from '../raster/layout';
import { paintShape } from '../raster/shapes';
import { paintText, type BoxInPicture } from '../raster/text';
import { parseColor, premultiplied } from './color';
import type { Gpu, Rect, Texture } from './gpu';
import type { Affine, Subject } from './layer';
import type { Pictures, PictureTexture, Rasters } from './textures';

export interface Placed {
  layer: Layer;
  subject: Subject;
  /** Of the whole clip, before cropping. */
  box: Box;
  /** Canvas pixels per reference pixel, times the clip's own scale: what blur, corners and shadows are measured in. */
  unit: number;
  /** Where handles belong, when that is not simply the box. */
  handle?: Box;
}

/** What one picture is drawn onto. */
export interface Surroundings {
  canvas: Size;
  fps: number;
  /** Output pixels per sequence pixel. */
  pixelScale: number;
  /** Tells clips of nested copies of the same sequence apart. */
  path: string;
}

type Turn = 0 | 90 | 180 | 270;

const flat = (texture: Texture): PictureTexture => ({ ...texture, mips: false });

/** Maps the clip's whole box onto the part of a texture given by left, top, width and height (fractions). */
function mapping({ clip, sourceTime }: Layer, box: Size, turn: Turn, part: readonly [number, number, number, number]): { u: Affine; v: Affine } {
  const shown = invertMap(pictureInBox(clip, sourceTime));
  const fromBox = ([a, b, c]: Row): Affine => [a / box.width, b / box.height, c + (a + b) / 2];
  const [s, t] = [fromBox(shown.x), fromBox(shown.y)];
  const back = (a: Affine): Affine => [-a[0], -a[1], 1 - a[2]];
  const [u, v] = turn === 90 ? [t, back(s)] : turn === 180 ? [back(s), back(t)] : turn === 270 ? [back(t), s] : [s, t];
  const fit = (a: Affine, start: number, length: number): Affine => [a[0] * length, a[1] * length, start + a[2] * length];
  return { u: fit(u, part[0], part[2]), v: fit(v, part[1], part[3]) };
}

function croppedRect(box: Size, crop: Clip['crop']): Rect {
  return {
    x: box.width * (crop.left - 0.5),
    y: box.height * (crop.top - 0.5),
    width: box.width * Math.max(0, 1 - crop.left - crop.right),
    height: box.height * Math.max(0, 1 - crop.top - crop.bottom),
  };
}

/** Clips that grow from nothing, or are cropped away, have moments without a size. */
const isSeen = ({ width, height }: Size): boolean => width > 0.01 && height > 0.01;

const MOVING = ['transform.scale', 'transform.scaleX', 'transform.scaleY'];
const PLACING = [...MOVING, 'transform.x', 'transform.y', 'transform.rotation', 'text.style.size', 'text.style.tracking', 'shape.width', 'shape.height'];

/** How large to paint text and shapes, in picture pixels per reference pixel. */
export function paintScale(clip: Clip, ref: number): number {
  const { scale, scaleX, scaleY } = clip.transform;
  const own = Math.min(8, Math.max(0.05, scale * Math.max(scaleX, scaleY)));
  // An animated scale would mean painting on every frame. Half-octave steps repaint now and then and are only ever drawn smaller.
  return ref * (MOVING.some((path) => clip.keyframes[path]?.length) ? 2 ** (Math.ceil(Math.log2(own) * 2) / 2) : own);
}

/** Moves resting text by less than a pixel so its painted pixels land exactly on canvas pixels and stay sharp. */
function settle(placed: Box, layer: Layer, size: Size, canvas: Size): Box {
  const { clip } = layer;
  if (clip.transform.rotation || PLACING.some((path) => clip.keyframes[path]?.length)) return placed;
  const rest = layerBox({ clip, motion: STILL }, size, canvas);
  const [left, top] = [rest.cx - rest.width / 2, rest.cy - rest.height / 2];
  return { ...placed, cx: placed.cx + Math.round(left) - left, cy: placed.cy + Math.round(top) - top };
}

function unitOf(layer: Layer, canvas: Size): number {
  const { scale, scaleX, scaleY } = layer.clip.transform;
  return refScale(canvas) * scale * layer.motion.scale * Math.sqrt(scaleX * scaleY);
}

export const pictureBox = (layer: Layer, natural: Size | null, canvas: Size, pixelScale: number): Box => layerBox(layer, clipSize(layer.clip, natural, canvas, pixelScale), canvas);

/** How large to draw a nested sequence, in whole pixels, so it is neither blurred nor drawn larger than it is shown. */
export function nestedSize({ clip }: Layer, seq: Size, { canvas, pixelScale }: Surroundings, maxSize: number): Size {
  const size = clipSize(clip, seq, canvas, pixelScale);
  const wanted = paintScale(clip, 1);
  const limit = Math.sqrt((canvas.width * canvas.height * 4) / Math.max(1, size.width * size.height));
  const scale = Math.min(wanted, limit, maxSize / Math.max(size.width, size.height, 1));
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

/** For pictures: anything whose texture is exactly its box. */
export function placePicture(layer: Layer, texture: PictureTexture, natural: Size | null, canvas: Size, pixelScale: number, turn: Turn, cutout: boolean): Placed | null {
  const { clip } = layer;
  const box = pictureBox(layer, natural, canvas, pixelScale);
  const rect = croppedRect(box, clip.crop);
  if (!isSeen(rect)) return null;
  return { layer, box, unit: unitOf(layer, canvas), subject: { texture, ...mapping(layer, box, turn, [0, 0, 1, 1]), content: rect, box: rect, cutout } };
}

/** For painted text and shapes, whose picture reaches outside their box. */
export function placePainted(layer: Layer, texture: PictureTexture, info: BoxInPicture, canvas: Size, offsetY = 0): Placed | null {
  const { clip } = layer;
  const ref = refScale(canvas);
  const size = { width: info.width * ref, height: info.height * ref };
  const moved = offsetY ? { ...layer, clip: { ...clip, transform: { ...clip.transform, y: clip.transform.y + offsetY } } } : layer;
  const box = settle(layerBox(moved, size, canvas), moved, size, canvas);
  if (!isSeen(box)) return null;
  const part = [info.left / texture.width, info.top / texture.height, (info.width * info.scale) / texture.width, (info.height * info.scale) / texture.height] as const;
  const { u, v } = mapping(layer, box, 0, part);
  const xs = [-u[2] / u[0], (1 - u[2]) / u[0]].sort((a, b) => a - b) as [number, number];
  const ys = [-v[2] / v[1], (1 - v[2]) / v[1]].sort((a, b) => a - b) as [number, number];
  const rect = croppedRect(box, clip.crop);
  const { crop } = clip;
  if (crop.left > 0) xs[0] = rect.x;
  if (crop.right > 0) xs[1] = rect.x + rect.width;
  if (crop.top > 0) ys[0] = rect.y;
  if (crop.bottom > 0) ys[1] = rect.y + rect.height;
  const content = { x: xs[0], y: ys[0], width: xs[1] - xs[0], height: ys[1] - ys[0] };
  if (!isSeen(content)) return null;
  return { layer, box, unit: unitOf(layer, canvas), subject: { texture, u, v, content, box: rect, cutout: true } };
}

/** The clip's box as handles and hit areas should show it. */
export const visibleBox = ({ box, handle, layer }: Placed): Box => croppedBox(handle ?? box, layer.clip.crop);

export class Subjects {
  constructor(
    private readonly gpu: Gpu,
    private readonly pictures: Pictures,
    private readonly rasters: Rasters,
  ) {}

  solid(layer: Layer, color: string | undefined, canvas: Size): Placed | null {
    const rgba = parseColor(color);
    const { gl } = this.gpu;
    const texture = this.rasters.color(color ?? '', () => this.gpu.texture(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, Uint8Array.from(premultiplied(rgba), (v) => Math.round(v * 255))));
    return placePicture(layer, flat(texture), null, canvas, 1, 0, rgba[3] < 1);
  }

  /** Undefined when the picture is not there yet; null when it is, but the clip has no size right now. */
  media(layer: Layer, asset: Asset, source: PictureSource, around: Surroundings): Placed | null | undefined {
    const picture = source.picture(asset, layer.clip, layer.sourceTime);
    const texture = picture && this.pictures.get(picture, asset, `${around.path}/${layer.clip.id}`);
    if (!picture || !texture) return undefined;
    const natural = asset.width && asset.height ? asset : picture;
    const cutout = asset.hasAlpha || Boolean(picture.matte) || layer.clip.key.enabled;
    return placePicture(layer, texture, natural, around.canvas, around.pixelScale, picture.rotation, cutout);
  }

  text(layer: Layer, canvas: Size): Placed | null {
    const { clip, motion } = layer;
    if (!clip.text?.text.trim()) return null;
    const { text, width, style } = clip.text;
    const ref = refScale(canvas);
    const scale = paintScale(clip, ref);
    const wrap = Math.round((width * canvas.width) / ref);
    const shape = JSON.stringify([text, wrap, style, scale, fontVersion()]);
    const layout = this.rasters.memo(shape, () => {
      const result = layoutText(tokenize(text, style.uppercase), style, wrap);
      const lengths = result.words.map((w) => w.pieces.reduce((n, p) => n + letters(p.text).length, 0));
      return { result, lengths, total: lengths.reduce((a, b) => a + b, 0) };
    });
    const { result, lengths, total } = layout;
    if (!result.width) return null;
    const words = motion.words < 1 ? Math.ceil(motion.words * lengths.length - 1e-6) : lengths.length;
    let left = motion.chars < 1 ? Math.ceil(motion.chars * total - 1e-6) : total;
    const visible = lengths.map((n, i) => {
      const shown = i < words ? Math.min(n, left) : 0;
      left -= n;
      return shown >= n ? Infinity : Math.max(0, shown);
    });
    const whole = visible.every((n) => n === Infinity);
    const { texture, info } = this.rasters.get(whole ? shape : `${shape}${visible.join()}`, () => paintText(result, style, scale, whole ? {} : { visible: (i) => visible[i]! }));
    return placePainted(layer, flat(texture), info, canvas);
  }

  shape(layer: Layer, canvas: Size): Placed | null {
    const { shape } = layer.clip;
    if (!shape) return null;
    const ref = refScale(canvas);
    const scale = paintScale(layer.clip, ref);
    const width = (shape.width * canvas.width) / ref;
    const height = (shape.height * canvas.height) / ref;
    if (!(width > 0.01 && height > 0.01)) return null;
    const drawing = drawsItself(shape.shape) ? { drawn: Math.min(shape.drawn ?? 1, layer.motion.drawn), take: shape.alive ? takeAt(layer.time) : 0 } : undefined;
    const { texture, info } = this.rasters.get(JSON.stringify([shape, width, height, scale, drawing]), () => paintShape(shape, width, height, scale, drawing));
    const placed = placePainted(layer, flat(texture), info, canvas);
    if (placed && shape.shape === 'progress') {
      const done = Math.min(1, Math.max(0, (layer.frame + 1) / layer.clip.duration));
      placed.subject.filledTo = placed.subject.box.x + placed.subject.box.width * done;
    }
    return placed;
  }

  /** `images` are the pictures on the card, `hear` the sound around the moment it shows. */
  card(layer: Layer, images: Images, hear: Hear, canvas: Size): Placed | null {
    const { card } = layer.clip;
    if (!card) return null;
    const ref = refScale(canvas);
    const scale = paintScale(layer.clip, ref);
    const [wrap, tall] = [Math.round((card.width * canvas.width) / ref), Math.round(canvas.height / ref)];
    const content = JSON.stringify([card.template, card.fields, wrap, tall, fontVersion()]);
    const plan = this.rasters.memo(content, () => layoutCard(card, wrap, tall));
    if (!plan) return null;
    const moment = plan.at(layer.sourceTime, hear);
    const { texture, info } = this.rasters.get(JSON.stringify([content, scale, moment, [...images.values()].map((i) => i.key)]), () => paintPlan(plan, moment, scale, images));
    return placePainted(layer, flat(texture), info, canvas);
  }
}

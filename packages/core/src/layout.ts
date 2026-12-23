/** Where a clip lands on the canvas. The renderer draws with this and the on-canvas handles sit on it, so they cannot drift apart. */
import type { Layer } from './evaluate';
import type { Clip, Fit } from './types';

export interface Size {
  width: number;
  height: number;
}

/** A rotated rectangle in canvas pixels. */
export interface Box extends Size {
  /** Centre. */
  cx: number;
  cy: number;
  /** Degrees clockwise. */
  rotation: number;
}

/** Style sizes (type, strokes, blur) are written for a 1080px short side. Multiply by this to get canvas pixels. */
export const refScale = (canvas: Size): number => Math.min(canvas.width, canvas.height) / 1080;

export function fitSize(fit: Fit, natural: Size, canvas: Size, pixelScale = 1): Size {
  if (fit === 'stretch' || !natural.width || !natural.height) return { width: canvas.width, height: canvas.height };
  if (fit === 'none') return { width: natural.width * pixelScale, height: natural.height * pixelScale };
  const ratio = (fit === 'cover' ? Math.max : Math.min)(canvas.width / natural.width, canvas.height / natural.height);
  return { width: natural.width * ratio, height: natural.height * ratio };
}

/**
 * Size of a clip's own box before its transform. `natural` is the source size for pictures and nested sequences, and
 * the measured size in canvas pixels for text, captions and cards. Shapes, solids and adjustments need none.
 * `pixelScale` is output pixels per sequence pixel, for previews rendered smaller than the sequence.
 */
export function clipSize(clip: Clip, natural: Size | null, canvas: Size, pixelScale = 1): Size {
  switch (clip.kind) {
    case 'text':
    case 'caption':
    case 'card':
      return natural ?? { width: 0, height: 0 };
    case 'shape':
      return { width: (clip.shape?.width ?? 0) * canvas.width, height: (clip.shape?.height ?? 0) * canvas.height };
    case 'solid':
    case 'adjustment':
      return { width: canvas.width, height: canvas.height };
    default:
      return fitSize(clip.fit, natural ?? canvas, canvas, pixelScale);
  }
}

const MIDDLE = [0.5, 0.5] as const;

/** The box after position, scale, rotation and motion. Scaling and rotating pivot on the clip's anchor. */
export function layerBox(layer: Pick<Layer, 'clip' | 'motion'>, size: Size, canvas: Size): Box {
  const { transform: t } = layer.clip;
  const m = layer.motion;
  const sx = t.scale * t.scaleX * m.scale;
  const sy = t.scale * t.scaleY * m.scale;
  const rotation = t.rotation + m.rotation;
  const [pinX, pinY] = layer.clip.text?.pin ?? MIDDLE;
  const cx = canvas.width * (0.5 + t.x + m.x) + (0.5 - pinX) * size.width;
  const cy = canvas.height * (0.5 + t.y + m.y) + (0.5 - pinY) * size.height;
  // Offset from the pivot to the centre, carried through scale and rotation.
  const ox = (0.5 - t.anchorX) * size.width;
  const oy = (0.5 - t.anchorY) * size.height;
  const angle = (rotation * Math.PI) / 180;
  const dx = ox * sx;
  const dy = oy * sy;
  return {
    cx: cx - ox + dx * Math.cos(angle) - dy * Math.sin(angle),
    cy: cy - oy + dx * Math.sin(angle) + dy * Math.cos(angle),
    width: size.width * sx,
    height: size.height * sy,
    rotation,
  };
}

/** The part of a box left after cropping, for handles and hit testing. */
export function croppedBox(box: Box, crop: Clip['crop']): Box {
  const dx = ((crop.left - crop.right) / 2) * box.width;
  const dy = ((crop.top - crop.bottom) / 2) * box.height;
  const angle = (box.rotation * Math.PI) / 180;
  return {
    cx: box.cx + dx * Math.cos(angle) - dy * Math.sin(angle),
    cy: box.cy + dx * Math.sin(angle) + dy * Math.cos(angle),
    width: box.width * Math.max(0, 1 - crop.left - crop.right),
    height: box.height * Math.max(0, 1 - crop.top - crop.bottom),
    rotation: box.rotation,
  };
}

export function boxContains(box: Box, x: number, y: number): boolean {
  const angle = (-box.rotation * Math.PI) / 180;
  const dx = x - box.cx;
  const dy = y - box.cy;
  return Math.abs(dx * Math.cos(angle) - dy * Math.sin(angle)) <= Math.abs(box.width) / 2 && Math.abs(dx * Math.sin(angle) + dy * Math.cos(angle)) <= Math.abs(box.height) / 2;
}

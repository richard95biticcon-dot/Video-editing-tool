/** About where things stand in the frame, worked out without drawing them. Good enough to keep them apart and to tell what is off the edge. */
import { cardSize } from './cards';
import { clipSize, croppedBox, layerBox, refScale, type Box, type Size } from './layout';
import { STILL } from './motion';
import type { Clip, Project, Sequence } from './types';

/** How wide letters are in a bold and rather wide font, as fractions of their size. */
const LETTERS: [which: RegExp, width: number][] = [[/[\sijl.,:;'’|!I]/, 0.3], [/[frt()1-]/, 0.42], [/[mwMW@%]/, 1], [/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]|\p{Extended_Pictographic}/u, 1.05], [/\p{Lu}/u, 0.75]];

/** About how wide a line of text is. */
export const lineWidth = (line: string, size: number): number => [...line].reduce((sum, letter) => sum + (LETTERS.find(([which]) => which.test(letter))?.[1] ?? 0.63), 0) * size;

/** About how much room a title takes. Only drawing it with its font tells exactly. */
export function titleSize(clip: Clip, canvas: Size): Size {
  const { text, style, width } = clip.text!;
  const wrap = width * canvas.width;
  const lines = text.replace(/\*/g, '').split('\n').map((line) => lineWidth(style.uppercase ? line.toUpperCase() : line, style.size) * refScale(canvas));
  const count = lines.reduce((n, length) => n + Math.max(1, Math.ceil(length / wrap)), 0);
  const [padX, padY] = style.box.mode === 'none' ? [0, 0] : [style.box.padX, style.box.padY];
  return { width: Math.min(wrap, Math.max(...lines)) + padX * 2 * refScale(canvas), height: (count * style.size * style.lineHeight + padY * 2) * refScale(canvas) };
}

/** About where a clip rests, in pixels of the frame, without the motion it comes and goes with. Null for one that has no size. */
export function roughBox(project: Pick<Project, 'assets' | 'sequences'>, seq: Sequence, clip: Clip): Box | null {
  const source = clip.kind === 'sequence' ? project.sequences[clip.sequenceId ?? ''] : project.assets[clip.assetId ?? ''];
  const size = clip.text ? titleSize(clip, seq) : clip.card ? cardSize(clip.card, seq) : clipSize(clip, source ? { width: source.width, height: source.height } : null, seq);
  return size.width && size.height ? croppedBox(layerBox({ clip, motion: STILL }, size, seq), clip.crop) : null;
}

/** The upright rectangle around a turned one. */
export function upright({ cx, cy, width, height, rotation }: Box): Box {
  const [cos, sin] = [Math.cos, Math.sin].map((f) => Math.abs(f((rotation * Math.PI) / 180))) as [number, number];
  const [w, h] = [Math.abs(width), Math.abs(height)];
  return { cx, cy, width: w * cos + h * sin, height: w * sin + h * cos, rotation: 0 };
}

/** How much of the smaller of two boxes the other one covers, 0 to 1. */
export function overlap(one: Box, other: Box): number {
  const [a, b] = [upright(one), upright(other)];
  const along = (of: 'width' | 'height', at: 'cx' | 'cy') => Math.min(a[at] + a[of] / 2, b[at] + b[of] / 2) - Math.max(a[at] - a[of] / 2, b[at] - b[of] / 2);
  const [w, h] = [along('width', 'cx'), along('height', 'cy')];
  return w > 0 && h > 0 ? (w * h) / Math.min(a.width * a.height, b.width * b.height) : 0;
}

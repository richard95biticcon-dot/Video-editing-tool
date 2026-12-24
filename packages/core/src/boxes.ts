/** About where things stand in the frame, worked out without drawing them. Good enough to keep them apart and to tell what is off the edge. */
import { cardGround, cardSize } from './cards';
import { drawsItself } from './drawn';
import { clipSize, croppedBox, layerBox, refScale, type Box, type Size } from './layout';
import { STILL } from './motion';
import { clipEnd } from './timeline';
import type { Clip, Project, Sequence, TextContent, TextStyle, Track } from './types';
import { UNSPACED, withoutSpaces } from './unspaced';

/** How wide letters are in a bold and rather wide font, as fractions of their size. */
const LETTERS: [which: RegExp, width: number][] = [[/\p{M}/u, 0], [/[\sijl.,:;'’|!I]/, 0.3], [/[frt()1-]/, 0.42], [/[mwMW@%]/, 1], [/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]|\p{Extended_Pictographic}/u, 1.05], [/\p{Lu}/u, 0.75]];

/** About how wide a line of text is. */
export const lineWidth = (line: string, size: number): number => [...line].reduce((sum, letter) => sum + (LETTERS.find(([which]) => which.test(letter))?.[1] ?? 0.63), 0) * size;

/** How wide the small letters and the capitals of the built-in fonts are compared with those, measured in the heavy weights that titles have. */
const FONTS: Record<string, [small: number, capitals: number]> = {
  Inter: [0.94, 0.91], Montserrat: [1.03, 0.97], Poppins: [0.98, 0.87], Roboto: [0.86, 0.85], 'Space Grotesk': [0.91, 0.81], Anton: [0.76, 0.61], 'Bebas Neue': [0.63, 0.51], 'Archivo Black': [1.04, 1.02],
  Oswald: [0.77, 0.71], Bangers: [0.68, 0.54], 'Luckiest Guy': [0.94, 0.75], 'Permanent Marker': [0.94, 0.91], Caveat: [0.66, 0.7], 'Playfair Display': [0.88, 0.92], 'DM Serif Display': [0.84, 0.8], 'JetBrains Mono': [1.06, 0.88],
};
/** Any other font. */
const OTHER: [small: number, capitals: number] = [1, 0.97];
/** Letters and signs that none of these fonts has. The computer draws them with one of its own, which is as wide in every title. */
const FOREIGN = new RegExp(`${UNSPACED.source}|[\u3000-\u303f\uac00-\ud7af\uff00-\uffef]|\\p{Extended_Pictographic}`, 'u');

/** About how much of its size a letter takes in running text, spaces counted. A little more than was measured, so that a full line hardly ever has to be set smaller. */
export function letterWidth({ font, uppercase, tracking }: Pick<TextStyle, 'font' | 'uppercase' | 'tracking'>): number {
  const [small, capitals] = FONTS[font] ?? OTHER;
  return (uppercase ? 0.7 * capitals : 0.56 * small) + tracking / 1000;
}

/** Widths are a guess here. Lines are counted as if letters were a little wider, because a line too few is worse than a little air. */
const WIDER = 1.03;

/** About how wide the lines of a title come out once its words are broken, and its widest word. In reference pixels, at this size of its letters. */
function broken({ text, style, width }: TextContent, canvas: Size, size: number): { lines: number[]; word: number; wrap: number } {
  const wrap = (width * canvas.width) / refScale(canvas);
  const [small, capitals] = FONTS[style.font] ?? OTHER;
  const wide = (part: string) => {
    const only = (which: RegExp) => lineWidth([...part].filter((letter) => which.test(letter)).join(''), size);
    return lineWidth(part, size) * small + only(/\p{Lu}/u) * (capitals - small) + only(FOREIGN) * (1 - small) + ([...part].length * style.tracking * size) / 1000;
  };
  const lines: number[] = [];
  let word = 0;
  for (const line of (style.uppercase ? text.toUpperCase() : text).replace(/\*/g, '').split('\n')) {
    lines.push(0);
    for (const part of line.split(/\s+/).filter(Boolean)) {
      let gap = wide(' ');
      for (const own of withoutSpaces(part).map(wide)) {
        word = Math.max(word, own);
        const before = lines.at(-1)!;
        if (!before) lines[lines.length - 1] = own;
        else if (before + gap + own <= wrap) lines[lines.length - 1] = before + gap + own;
        else lines.push(own);
        // One that is wider than a whole line is cut into pieces.
        for (let rest = lines.at(-1)! - wrap; rest > 0; rest -= wrap) lines.splice(-1, 1, wrap, rest);
        gap = 0;
      }
    }
  }
  return { lines, word, wrap };
}

/** The room between the letters and the edge of the label they stand on. */
const padding = ({ box }: TextStyle): [x: number, y: number] => (box.mode === 'none' ? [0, 0] : [box.padX, box.padY]);

/** About how much room a title takes. Only drawing it with its font tells exactly. */
export function titleSize(clip: Pick<Clip, 'text'>, canvas: Size): Size {
  const { style } = clip.text!;
  const { lines } = broken(clip.text!, canvas, style.size * WIDER);
  const [padX, padY] = padding(style);
  return { width: (Math.max(...lines) / WIDER + padX * 2) * refScale(canvas), height: (lines.length * style.size * style.lineHeight + padY * 2) * refScale(canvas) };
}

/** Whether every word of a title goes on a line as a whole. */
export function wordsFit(text: TextContent, canvas: Size): boolean {
  const { word, wrap } = broken(text, canvas, text.style.size * WIDER);
  return word <= wrap;
}

/** How wide a title has to be for every word of it to go on a line as a whole: as it is, or wider, up to the whole frame. */
export function widthForWords(text: TextContent, canvas: Size): number {
  const { word, wrap } = broken(text, canvas, text.style.size * WIDER);
  return word <= wrap ? text.width : Math.max(text.width, Math.min(1, (text.width * word) / wrap));
}

/** How large the letters of a title can be in the room it was given. Its own size when it was given none. */
export function sizeInRoom(text: TextContent, canvas: Size): number {
  const { room, style } = text;
  if (!room) return style.size;
  const tall = (room.height * canvas.height) / refScale(canvas) - padding(style)[1] * 2;
  const fits = (size: number) => {
    const { lines, word, wrap } = broken(text, canvas, size * WIDER);
    // A word cut in two would be worse still.
    return word * 1.08 <= wrap && lines.length * size * style.lineHeight <= tall + 0.5;
  };
  let size = room.size;
  while (size > 12 && !fits(size)) size -= Math.max(1, Math.round(size * 0.03));
  return Math.max(12, size);
}

/** About where a clip rests, in pixels of the frame, without the motion it comes and goes with. Null for one that has no size. */
export function roughBox(project: Pick<Project, 'assets' | 'sequences'>, seq: Sequence, clip: Clip): Box | null {
  const source = clip.kind === 'sequence' ? project.sequences[clip.sequenceId ?? ''] : project.assets[clip.assetId ?? ''];
  const size = clip.text ? titleSize(clip, seq) : clip.card ? cardSize(clip.card, seq) : clipSize(clip, source ? { width: source.width, height: source.height } : null, seq);
  return size.width && size.height ? croppedBox(layerBox({ clip, motion: STILL }, size, seq), clip.crop) : null;
}

/** Fills what is behind it: colour, or a picture. Lines, marks and words do not, and one can look past a cut-out. */
const isGround = ({ kind, shape, assetId }: Clip, assets: Project['assets']): boolean =>
  kind === 'solid' || kind === 'video' || kind === 'sequence' || (kind === 'image' && !assets[assetId ?? '']?.hasAlpha) || (!!shape && !drawsItself(shape.shape) && !['line', 'arrow', 'progress'].includes(shape.shape));

/** Eight digits carry how much one sees through a colour. */
export const opaque = (color: string): boolean => color.length < 9 || parseInt(color.slice(7), 16) >= 150;

/** Whether nothing that lies below it can be seen where it stands. */
export function hides(clip: Clip, assets: Project['assets']): boolean {
  if (clip.opacity < 0.9) return false;
  if (clip.text) return clip.text.style.box.mode !== 'none' && opaque(clip.text.style.box.color);
  if (clip.card) return opaque(cardGround(clip.card) || '#00000000');
  return isGround(clip, assets) && opaque(clip.shape?.fill ?? (clip.kind === 'solid' ? clip.fill : undefined) ?? '#000000');
}

/** The plain colour that words lie on, when the highest thing below that holds them is a shape or a colour card. */
export function groundUnder(project: Pick<Project, 'assets' | 'sequences'>, seq: Sequence, clip: Clip, track: Pick<Track, 'id'>): string | undefined {
  const mine = roughBox(project, seq, clip);
  if (!mine) return undefined;
  const holds = (c: Clip) => {
    const box = roughBox(project, seq, c);
    return !!box && box.width * box.height >= mine.width * mine.height && overlap(box, mine) > 0.9;
  };
  const below = seq.tracks.slice(0, seq.tracks.findIndex((t) => t.id === track.id)).filter((t) => t.kind === 'video' && !t.hidden);
  const mostly = (c: Clip) => Math.min(clipEnd(c), clipEnd(clip)) - Math.max(c.start, clip.start) >= clip.duration / 2;
  const top = below.flatMap((t) => t.clips).findLast((c) => mostly(c) && isGround(c, project.assets) && holds(c));
  const color = top?.shape?.fill ?? (top?.kind === 'solid' ? top.fill : undefined);
  return color && opaque(color) ? color : undefined;
}

/** The upright rectangle around a turned one. */
export function upright({ cx, cy, width, height, rotation }: Box): Box {
  const [cos, sin] = [Math.cos, Math.sin].map((f) => Math.abs(f((rotation * Math.PI) / 180))) as [number, number];
  const [w, h] = [Math.abs(width), Math.abs(height)];
  return { cx, cy, width: w * cos + h * sin, height: w * sin + h * cos, rotation: 0 };
}

/** What two upright boxes have in common. */
export function common(a: Box, b: Box): Box | null {
  const side = (at: 'cx' | 'cy', of: 'width' | 'height') => [Math.max(a[at] - a[of] / 2, b[at] - b[of] / 2), Math.min(a[at] + a[of] / 2, b[at] + b[of] / 2)] as const;
  const [[left, right], [top, bottom]] = [side('cx', 'width'), side('cy', 'height')];
  return right > left && bottom > top ? { cx: (left + right) / 2, cy: (top + bottom) / 2, width: right - left, height: bottom - top, rotation: 0 } : null;
}

/** How much of the smaller of two boxes the other one covers, 0 to 1. */
export function overlap(one: Box, other: Box): number {
  const [a, b] = [upright(one), upright(other)];
  const along = (of: 'width' | 'height', at: 'cx' | 'cy') => Math.min(a[at] + a[of] / 2, b[at] + b[of] / 2) - Math.max(a[at] - a[of] / 2, b[at] - b[of] / 2);
  const [w, h] = [along('width', 'cx'), along('height', 'cy')];
  return w > 0 && h > 0 ? (w * h) / Math.min(a.width * a.height, b.width * b.height) : 0;
}

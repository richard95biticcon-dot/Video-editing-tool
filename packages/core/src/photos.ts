/** Photos that fill the frame: which part of one is in sight, how the camera moves over it, and where words cover the least of what it shows. */
import { overlap, titleSize, upright, wordsFit } from './boxes';
import { refScale, type Box, type Size } from './layout';
import { STILL } from './motion';
import { applyMap, invertMap, pictureOnCanvas, spotOnCanvas } from './picture';
import { centreOn, coverOverflow, cutsHard } from './reframe';
import { detailIn } from './tones';
import type { Area, Asset, Clip, TextContent } from './types';

/** Where one looks first: at faces, at the one thing on a plain ground, or at what is sharpest. Nothing where nobody has looked at the picture yet. */
function looksOf({ kind, faces, tones }: Pick<Asset, 'kind' | 'faces' | 'tones'>): Area[] {
  const found = (kind === 'image' && faces?.samples[0]) || [];
  const thing = tones?.subject ?? tones?.main;
  return found.length ? found.map(({ x, y, w, h }) => ({ x: x - w / 2, y: y - h / 2, width: w, height: h })) : thing ? [thing] : [];
}

/** So far apart are the colours of two parts at most, on average and out of 255, when one file is only a smaller copy of the other. */
const SAME = 3;

/** Whether two files are the same photo, such as the small one from a shop's page and the large one it was made from. */
export function samePicture(one: Pick<Asset, 'width' | 'height' | 'tones'>, other: Pick<Asset, 'width' | 'height' | 'tones'>): boolean {
  const [a, b] = [one.tones?.colors, other.tones?.colors];
  if (!a || a.length !== b?.length || !(Math.abs(Math.log((one.width * other.height) / (one.height * other.width))) < 0.02)) return false;
  const most = (SAME * a.length) / 2;
  let apart = 0;
  for (let i = 0; i < a.length && apart <= most; i += 2) {
    const [x, y] = [a.slice(i, i + 2), b.slice(i, i + 2)];
    if (x !== y) apart += x === '--' || y === '--' ? 255 : Math.abs(parseInt(x, 16) - parseInt(y, 16));
  }
  return apart <= most;
}

/** Every photo once: of those that are the same, the largest, at the place where the first of them was. */
export function withoutTwins<T extends Pick<Asset, 'width' | 'height' | 'tones'>>(photos: readonly T[]): T[] {
  return photos.reduce<T[]>((kept, photo) => {
    const twin = kept.findIndex((other) => samePicture(photo, other));
    if (twin < 0) kept.push(photo);
    else if (photo.width > kept[twin]!.width) kept[twin] = photo;
    return kept;
  }, []);
}

const CAMERA = ['push-in', 'pan-right', 'pull-out', 'pan-left'];
/** Enlarged more than this, a photo from a web page looks out of focus. */
const LARGEST = 2.5;

/**
 * How a photo fills the frame: around what it mainly shows, or gliding over all of that when it is wider than the frame. Null when it has to be shown
 * whole, because nobody knows what would be cut off, or because it is too small or too tall for this shape.
 */
export function photoFit(asset: Asset, frame: Size, index: number): { x: number; y: number; motion: string } | null {
  const over = coverOverflow(asset, frame);
  const [look] = looksOf(asset);
  const hard = cutsHard(asset, frame);
  if (hard && (!look || over.y > over.x || Math.max(frame.width / asset.width, frame.height / asset.height) > LARGEST)) return null;
  const { x, y, width, height } = look ?? { x: 0, y: 0, width: 1, height: 1 };
  return {
    x: centreOn(x + width / 2, over.x), y: centreOn(y + height / 2, over.y),
    motion: hard ? (width * over.x <= 1 ? ['push-in', 'pull-out'][index % 2]! : ['pan-right', 'pan-left'][index % 2]!) : CAMERA[index % CAMERA.length]!,
  };
}

/** Moved by the whole height of the frame, words are as badly off as on a third of a face. */
const AWAY = 0.3;
/** Words go beside the thing only when that is this much better than the middle of the frame, where everybody expects them. */
const BESIDE = 0.02;
/** Between the words and the thing, in reference pixels. */
const GAP = 48;
/** More lines than this in a column are a paragraph. */
const MOST_LINES = 4;
/** The frame is tried in this many steps from top to bottom. */
const STEPS = 60;

/** Where words may be, in fractions of the frame from its top left, and the height one would like them at, from its centre. */
export interface WordRoom {
  left: number;
  right: number;
  top: number;
  bottom: number;
  wish: number;
}

/** What one looks at in a photo, in pixels of the frame and with some air around it, and how much of the photo a box hides: of its detail, and of that. */
export function lookedAt(photo: Clip, asset: Asset, frame: Size): { looks: Box[]; hides: (box: Box) => number } {
  const map = pictureOnCanvas({ clip: photo, motion: STILL, sourceTime: 0 }, asset, frame);
  const back = invertMap(map);
  const gap = GAP * refScale(frame);
  const looks = looksOf(asset).map(({ x, y, width, height }): Box => {
    const seen = upright(spotOnCanvas(map, { x: x + width / 2, y: y + height / 2, width, height, turn: 0 }));
    return { ...seen, width: seen.width + 2 * gap, height: seen.height + 2 * gap };
  });
  return {
    looks,
    hides: (box) => {
      const [[x, y], [toX, toY]] = [applyMap(back, box.cx - box.width / 2, box.cy - box.height / 2), applyMap(back, box.cx + box.width / 2, box.cy + box.height / 2)];
      const detail = asset.tones ? detailIn(asset.tones, { x: Math.min(x, toX), y: Math.min(y, toY), width: Math.abs(toX - x), height: Math.abs(toY - y) }) : 0;
      return detail + looks.reduce((sum, look) => sum + overlap(box, look), 0);
    },
  };
}

/** Where words cover the least of what a photo behind them shows: above or below it, and in a wide frame also beside it. The width is that of a text. */
export function wordsOver(photo: Clip, asset: Asset, text: TextContent, frame: Size, { left, right, top, bottom, wish }: WordRoom): { x: number; y: number; width: number } {
  const { looks, hides } = lookedAt(photo, asset, frame);
  const [from, to] = [left * frame.width, right * frame.width];
  const beside = frame.width > frame.height * 1.2 && looks.length
    ? [[from, Math.min(...looks.map((b) => b.cx - b.width / 2))], [Math.max(...looks.map((b) => b.cx + b.width / 2)), to]] as const
    : [];
  const columns = [
    { x: frame.width / 2, width: text.width, wish: 0.5 + wish, worse: 0 },
    ...beside.map(([start, end]) => ({ x: (start + end) / 2, width: Math.min(text.width, (end - start) / frame.width), wish: (top + bottom) / 2, worse: BESIDE })),
  ];
  const seats = columns.flatMap(({ x, width, wish: at, worse }) => {
    const set = { ...text, width };
    if (width < 0.1 || (width < text.width && !wordsFit(set, frame))) return [];
    const size = titleSize({ text: set }, frame);
    if (width < text.width && size.height > (MOST_LINES + 0.5) * text.style.size * text.style.lineHeight * refScale(frame)) return [];
    const half = size.height / frame.height / 2;
    const [first, last] = [top + half, Math.max(top + half, bottom - half)];
    const inside = Math.min(last, Math.max(first, at));
    return [inside, ...Array.from({ length: STEPS + 1 }, (_, i) => first + ((last - first) * i) / STEPS)].map((y) => ({
      x: x / frame.width - 0.5, y: y - 0.5, width,
      cost: hides({ cx: x, cy: y * frame.height, ...size, rotation: 0 }) + AWAY * Math.abs(y - inside) + worse,
    }));
  });
  const { cost: _, ...best } = seats.reduce((a, b) => (b.cost < a.cost - 1e-6 ? b : a));
  return best;
}

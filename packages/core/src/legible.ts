/** What lies behind words and logos, and in which colours they can be told from it. */
import { opaque, roughBox, upright } from './boxes';
import { shadeOn } from './captionLook';
import { givenBy, type Given } from './cards';
import { contrast, sameTone, whiteOf } from './contrast';
import { clipAtFrame } from './evaluate';
import { labOf, rgbOf } from './kept';
import type { Box } from './layout';
import { STILL } from './motion';
import { applyMap, invertMap, pictureOnCanvas } from './picture';
import { captionBand } from './safe';
import { clipEnd } from './timeline';
import { tonesIn } from './tones';
import type { Asset, Clip, Project, Sequence, TextStyle, Tones, Track } from './types';

type Media = Pick<Project, 'assets' | 'sequences'>;

export interface Behind {
  /** Every colour that can be seen there. */
  colors: string[];
  /** Plain letters can be read on it: no fine pattern, nothing that moves, and somebody has looked at it. */
  calm: boolean;
  /** How much of the place each colour fills, 0 to 1, once for every picture that is seen there one after the other. */
  shares: Readonly<Record<string, number>>[];
}
/** The largest part of the place, 0 to 1, that has one of these colours at any moment. */
export const mostOf = ({ shares }: Behind, is: (color: string) => boolean): number =>
  Math.max(0, ...shares.map((at) => Object.entries(at).reduce((sum, [color, share]) => sum + (is(color) ? share : 0), 0)));

/** From this part of the place on, one colour is the ground and the others are things that stand on it. */
const MOSTLY = 0.4;

/** The colours that fill most of the place, one after the other, such as those of cards with a product on them. None when a photo or a film is among them. */
function plainGrounds(shares: Behind['shares'] = []): string[] {
  const largest = shares.map((at) => Object.entries(at).reduce<readonly [string, number]>((most, one) => (one[1] > most[1] ? one : most), ['', 0]));
  return largest.every(([, share]) => share >= MOSTLY) ? [...new Set(largest.map(([color]) => color))] : [];
}

/** How busy a part of a picture may be. A soft gradient is, a printed label is not. */
const CALM = 2;
/** Less than this much of the ground makes no difference. */
const SLIVER = 0.04;
/** Pictures drift a little while they are shown. */
const DRIFT = 0.03;

interface Seen {
  /** How much of what is seen of it each colour is. */
  shares: Readonly<Record<string, number>>;
  calm: boolean;
  /** How much of the place it fills, 0 to 1. */
  share: number;
}

const UNKNOWN: Omit<Seen, 'share'> = { shares: {}, calm: false };
const only = (color: string): Seen['shares'] => ({ [color.slice(0, 7)]: 1 });

/** What one clip shows in a place of the frame. */
function shown(project: Media, seq: Sequence, clip: Clip, place: Box): Seen {
  const box = roughBox(project, seq, clip);
  if (!box) return { ...UNKNOWN, share: 0 };
  const mine = upright(box);
  const inside = (at: 'cx' | 'cy', of: 'width' | 'height') => Math.max(0, Math.min(mine[at] + mine[of] / 2, place[at] + place[of] / 2) - Math.max(mine[at] - mine[of] / 2, place[at] - place[of] / 2)) / place[of];
  const share = inside('cx', 'width') * inside('cy', 'height');
  const plain = clip.text ? (clip.text.style.box.mode === 'none' ? undefined : clip.text.style.box.color) : clip.shape?.fill ?? (clip.kind === 'solid' ? clip.fill : undefined);
  if (clip.kind !== 'image' && clip.kind !== 'video' && clip.kind !== 'sequence') return plain && opaque(plain) ? { shares: only(plain), calm: clip.opacity > 0.9, share } : { ...UNKNOWN, share: 0 };
  const asset = project.assets[clip.assetId ?? ''];
  const tones = clip.opacity > 0.9 ? asset?.tones : undefined;
  if (!asset || !tones || !share) return { ...UNKNOWN, share };
  const toPicture = invertMap(pictureOnCanvas({ clip, motion: STILL, sourceTime: 0 }, asset, seq));
  const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => applyMap(toPicture, place.cx + (sx * place.width) / 2, place.cy + (sy * place.height) / 2)));
  const span = (axis: 0 | 1) => {
    const all = corners.map((c) => c[axis]);
    const [from, to] = [Math.max(0, Math.min(...all) - DRIFT), Math.min(1, Math.max(...all) + DRIFT)];
    return [from, Math.max(0.001, to - from)] as const;
  };
  const [[x, width], [y, height]] = [span(0), span(1)];
  const { shares, busy, open } = tonesIn(tones, { x, y, width, height });
  return { shares, calm: busy <= CALM, share: share * (1 - open) };
}

/** What is around a picture that does not fill the frame. */
function around(project: Media, { backdrop, assetId }: Clip): Omit<Seen, 'share'> | null {
  if (backdrop.type === 'none') return null;
  if (backdrop.type === 'color') return { shares: only(backdrop.color), calm: true };
  const tones = project.assets[assetId ?? '']?.tones;
  if (!tones) return UNKNOWN;
  if (backdrop.type === 'edges' && tones.ground) return { shares: only(tones.ground), calm: true };
  const dimmed = (color: string) => `#${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * (1 - backdrop.dim)).toString(16).padStart(2, '0')).join('')}`;
  return { shares: sumOf(Object.entries(tonesIn(tones, { x: 0, y: 0, width: 1, height: 1 }).shares).map(([color, share]) => [dimmed(color), share])), calm: true };
}

function sumOf(parts: readonly (readonly [color: string, share: number])[]): Record<string, number> {
  const sum: Record<string, number> = {};
  for (const [color, share] of parts) sum[color] = (sum[color] ?? 0) + share;
  return sum;
}

const join = (all: readonly Behind[]): Behind => ({ colors: [...new Set(all.flatMap((b) => b.colors))], calm: all.length > 0 && all.every((b) => b.calm), shares: all.flatMap((b) => b.shares) });

/** What can be seen in a place of the frame on the tracks below, at one frame. */
export function behindAt(project: Media, seq: Sequence, place: Box, frame: number, below = seq.tracks.length): Behind {
  const found: Seen[] = [];
  const here = upright(place);
  let left = 1;
  const all = (): Behind => {
    const shares = sumOf(found.flatMap((one) => Object.entries(one.shares).map(([color, share]) => [color, share * one.share] as const)));
    return { colors: Object.keys(shares), calm: found.length > 0 && found.every((one) => one.calm), shares: [shares] };
  };
  for (const track of seq.tracks.slice(0, below).reverse()) {
    const clip = track.kind === 'video' && !track.hidden ? track.clips.find((c) => c.enabled && c.start <= frame && clipEnd(c) > frame) : undefined;
    if (!clip || clip.kind === 'adjustment' || clip.caption) continue;
    const { share, ...one } = shown(project, seq, clipAtFrame(clip, frame - clip.start), here);
    if (share * left > SLIVER) found.push({ ...one, share: share * left });
    left *= 1 - share;
    const rest = left > SLIVER ? around(project, clip) : null;
    if (rest) found.push({ ...rest, share: left });
    if (rest || left <= SLIVER) return all();
  }
  found.push({ shares: only(seq.background), calm: true, share: left });
  return all();
}

/** Where words stand, in pixels of the frame. */
function placeOf(project: Media, seq: Sequence, clip: Clip, track: Track): Box | null {
  return clip.caption ? captionBand({ ...track.captionStyle!, ...clip.caption.style }, seq) : roughBox(project, seq, clip);
}

/** What lies behind words from their first frame to their last. */
export function behindWords(project: Media, seq: Sequence, clip: Clip, track: Track): Behind {
  const place = placeOf(project, seq, clip, track);
  if (!place) return { colors: [], calm: false, shares: [] };
  const level = seq.tracks.findIndex((t) => t.id === track.id);
  const [from, to] = [clip.start, clipEnd(clip)];
  const edges = seq.tracks.slice(0, level).flatMap((t) => (t.kind === 'video' ? t.clips.flatMap((c) => [c.start, clipEnd(c)]) : [])).filter((f) => f > from && f < to);
  const moments = [...new Set([from, ...edges, to])].sort((a, b) => a - b);
  return join(moments.slice(1).map((end, i) => behindAt(project, seq, place, Math.floor((moments[i]! + end) / 2), level)));
}

// ---------------------------------------------------------------------------------------------------------------------
// Which colours

/** Letters from this size on, in reference pixels, need less to be read than small ones. */
const LARGE = 56;
export const enoughFor = (size: number): number => (size >= LARGE ? 3 : 4.5);
/** A single word in another colour is there to be seen, and between readable ones it may be a little harder to read. */
const ACCENT = 3;
/** One that misses it by so little is still the same colour when it is a little darker or lighter. */
const NEARLY = 2.2;
const accentOn = (color: string, ground: string, otherwise: string): string =>
  contrast(color, ground) >= ACCENT ? color : contrast(color, ground) >= NEARLY ? shadeOn(color, ground, ACCENT) : otherwise;
/** An outline this thick, as a fraction of the letters, holds them together on any ground. */
const OUTLINE = 0.06;
/** A dark colour that white letters stand out from like this does what black does. */
const AS_BLACK = 7;
/** Below this size an outline eats the letters, and a label reads better. */
const TOO_SMALL_FOR_OUTLINE = 40;

const labelled = ({ box }: Pick<TextStyle, 'box'>): boolean => box.mode !== 'none' && opaque(box.color);

/** What stands between the letters and the picture, when that is what they are read against. */
export function ownGround({ box, stroke, fill, size }: TextStyle): string | null {
  if (labelled({ box })) return box.color.slice(0, 7);
  return stroke.width >= size * OUTLINE && contrast(fill, stroke.color) >= 4.5 ? stroke.color.slice(0, 7) : null;
}

export type Ink = Partial<Pick<TextStyle, 'fill' | 'accent' | 'stroke'>> & { box?: Partial<TextStyle['box']>; shadow?: Partial<TextStyle['shadow']> };

/** What has to change about words so that they can be read on what is behind them. Null when they can be already. */
export function inkFor(style: TextStyle, behind: Pick<Behind, 'colors' | 'calm'> & Partial<Pick<Behind, 'shares'>>, { light, dark }: Pick<Given, 'light' | 'dark'>): Ink | null {
  if (style.fillTo) return null;
  const least = enoughFor(style.size);
  // Letters in the very colour of the card they stand on are no more than their outline.
  const hollow = (color: string) => !labelled(style) && behind.calm && behind.colors.length === 1 && sameTone(color, behind.colors[0]);
  const own = hollow(style.fill) ? null : ownGround(style);
  const colors = own ? [own] : behind.colors;
  const inks = [style.fill, light, dark, '#ffffff', '#101010'];
  const clear = (color: string, enough = least) => colors.every((c) => contrast(color, c) >= enough);
  const changed = (ink: Ink): Ink | null => (ink.fill === style.fill && ink.accent === style.accent && !ink.stroke && !ink.box ? null : ink);
  if (own || (behind.calm && colors.length)) {
    const fill = inks.find((color) => clear(color));
    // A dark shadow makes dark letters look smudged.
    if (fill) return changed({
      fill, accent: own && hollow(style.accent) ? fill : colors.length === 1 ? accentOn(style.accent, colors[0]!, fill) : clear(style.accent, ACCENT) ? style.accent : fill,
      ...(hollow(style.fill) && style.stroke.width ? { stroke: { ...style.stroke, width: 0 } } : {}), ...(own || contrast(fill, '#000000') > 4.5 ? {} : { shadow: { enabled: false } }),
    });
  }
  const label = { mode: 'line', padX: 14, padY: 7, radius: 8 } as const;
  const outline = Math.max(style.stroke.width, Math.round(style.size * 0.09));
  // The ground itself goes around the letters: nobody sees that on the ground, and it holds them together on what stands there.
  const [ground, another] = plainGrounds(behind.shares);
  const onGround = ground && !another && inks.find((color) => contrast(color, ground) >= 4.5);
  if (onGround) {
    const ink = { fill: onGround, accent: accentOn(style.accent, ground, onGround), shadow: { enabled: false } };
    return style.size < TOO_SMALL_FOR_OUTLINE ? { ...ink, box: { ...label, color: ground } } : { ...ink, stroke: { color: ground, width: outline } };
  }
  const white = whiteOf(light);
  // Over one card and then another the letters are held together by the brand's own dark colour, and over pictures by black.
  const edge = ground && contrast(white, dark) >= AS_BLACK ? dark : '#000000';
  const accent = ground ? accentOn(style.accent, edge, white) : contrast(style.accent, edge) >= 5 ? style.accent : white;
  if (style.size < TOO_SMALL_FOR_OUTLINE) return { fill: white, accent, box: { ...label, color: ground ? edge : '#000000b3' }, shadow: { enabled: false } };
  return { fill: white, accent, stroke: { color: edge, width: outline } };
}

/**
 * The same for words that somebody has only just written, without naming colours. Large ones over a film, or over a picture that nobody has
 * measured, are left as they are with their shadow, because most of the time that will do. Small print never does without its label.
 */
export function inkNew(project: Media & Pick<Project, 'brand' | 'ad'>, seq: Sequence, clip: Clip, track: Track): Ink | null {
  const behind = behindWords(project, seq, clip, track);
  const { style } = clip.text!;
  return behind.colors.length || style.size * clip.transform.scale < TOO_SMALL_FOR_OUTLINE ? inkFor(style, behind, givenBy(project)) : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Logos

/** What large shapes need to be told apart without looking twice. */
const CLEAR = 2.5;
/** How much of the outline has to be clear. A small part in another colour does not hide a logo. */
const ENOUGH = 0.8;

const partOfRim = ({ rim = [] }: Pick<Tones, 'rim'>, clear: (color: string) => boolean): number => {
  const all = rim.reduce((sum, { share }) => sum + share, 0);
  return all ? rim.reduce((sum, { color, share }) => sum + (clear(color) ? share : 0), 0) / all : 1;
};

/** How much of the outline of a see-through picture can be told from a colour, 0 to 1. */
export const showsOn = (tones: Pick<Tones, 'rim'>, ground: string): number => partOfRim(tones, (color) => contrast(color, ground) >= CLEAR);

/** So far apart are two colours in OKLab when one sees a large thing in one of them on the other, although both are as light. */
const ANOTHER = 0.2;

/** The same for a product. It is large and has a shadow, so another colour will do as well as another lightness: orange on a dark green. */
export function standsOutOn(tones: Pick<Tones, 'rim'>, ground: string): number {
  const card = labOf(rgbOf(ground));
  return partOfRim(tones, (color) => contrast(color, ground) >= CLEAR || Math.hypot(...labOf(rgbOf(color)).map((v, i) => v - card[i]!)) >= ANOTHER);
}

/** How long the sign itself is for its height, whatever margin its file has. */
const proportion = ({ width, height, tones }: Asset): number => (width * (tones?.subject?.width ?? 1)) / (height * (tones?.subject?.height ?? 1));
/** Two versions of one logo are exported at the same proportions, give or take a pixel. */
const SAME = 0.03;

/** The brand's logo and what the library has of it in other colours. Most brands have a light and a dark version, and only one of them is in the brand kit. */
export function logoVersions({ assets, brand }: Pick<Project, 'assets' | 'brand'>): Asset[] {
  const own = assets[brand.logoAssetId ?? ''];
  if (!own) return [];
  if (!own.tones || own.tones.ground) return [own];
  const version = (a: Asset): boolean => a !== own && a.kind === 'image' && a.role === 'logo' && a.status === 'ready' && Math.abs(proportion(a) / proportion(own) - 1) < SAME;
  return [own, ...Object.values(assets).filter(version)];
}

/** The brand's logo for a card of this colour. When no version can be told from the card, it is the brand's own, and the card needs another colour. */
export function logoOn(project: Pick<Project, 'assets' | 'brand'>, ground: string): Asset | undefined {
  const [own, ...others] = logoVersions(project);
  const shows = ({ tones }: Asset): boolean => !!tones && !tones.ground && showsOn(tones, ground) >= ENOUGH;
  return own && !shows(own) ? (others.find(shows) ?? own) : own;
}

/** The wanted colour if the logo shows on it, else the first of the brand's own that does, else black or white. */
export function groundFor(logo: Pick<Tones, 'ground' | 'rim'>, wanted: string, project: Pick<Project, 'brand' | 'ad'>): string {
  // Saved on a plain colour it would stand in a box on any other.
  if (logo.ground) return logo.ground;
  const { dark, light, accent } = givenBy(project);
  const grounds = [wanted, dark, light, accent, '#101010', '#ffffff'].map((color) => ({ color, clear: showsOn(logo, color) }));
  return (grounds.find((g) => g.clear >= ENOUGH) ?? grounds.toSorted((a, b) => b.clear - a.clear)[0]!).color;
}

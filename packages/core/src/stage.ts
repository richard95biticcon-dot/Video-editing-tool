/**
 * Where a product, a logo and the words stand on a plain ground, so that each can be seen: nothing lies on anything else, nothing is under the
 * buttons of the apps or on the captions, and the product is as large as that allows. Works in every shape of frame.
 */
import { hides, opaque, overlap, roughBox, titleSize, wordsFit } from './boxes';
import { cardSize, cardTemplate, cardTexts, cardWidth } from './cards';
import { sameTone } from './contrast';
import { fitSize, refScale, type Size } from './layout';
import { clearOf } from './readyScenes';
import { isLogo } from './standing';
import { clipEnd } from './timeline';
import type { Area, Asset, CardContent, Clip, Project, Sequence } from './types';

type Media = Pick<Project, 'assets' | 'brand' | 'kind' | 'ad' | 'clip'>;

/** What there is to place while one thing is shown at the bottom. */
export interface Shot {
  /** What everything stands on: a colour card, a photo or a film. */
  ground: Clip;
  product: Clip | null;
  logo: Clip | null;
  /** From the top: titles, and graphics that were put among them when the shot was made, such as the card of a review. */
  lines: Clip[];
  button: Clip | null;
}

/** Where something goes: x and y as fractions of the frame from its centre, and the size it needs there. */
export interface Seat {
  clipId: string;
  x: number;
  y: number;
  scale?: number;
  /** Of a text or a graphic. */
  width?: number;
  /** Of a text. */
  size?: number;
}

/** Between two things that stand above or beside each other. In reference pixels, as everything here. */
const GAP = 40;
/** A product needs more above it: it moves a little, and its shadow is soft. So does a block of words below its logo, and in a tall frame a little more. */
const AIR = 66;
const [MORE_AIR, MOST_AIR] = [0.2, 140];
/** Captions, and what the apps draw at the bottom, may lie on this much of the product, from below. Its name is mostly in the middle. */
const COVERED = 0.25;
/** The largest a logo gets above everything else: the side of a square of its area, and fractions of the frame. */
const LOGO = { side: 290, width: 0.46, height: 0.085 };
/** With nothing else on its card it gets so much larger, and by hand no taller than this part of the room. */
const [ALONE, TALLEST] = [1.6, 0.4];
/** Another order is only taken when it makes the product this much larger. */
const CLEARLY = 1.25;
/** Letters never get smaller than this to go beside a product. */
const SMALLEST = 38;
/** And a graphic, whose letters stay as large as they are, no narrower. */
const NARROWEST = 520;
/** The words may get this much smaller when the product would come out smaller than `LEAST`, a fraction of the frame. */
const SMALLER = [1, 0.86, 0.74, 0.62];
const LEAST = 0.05;
/** More lines than this beside a product are a column of text and no offer. */
const MOST_BESIDE = 3;
/** Beside its words a product takes up to half of the width. Less when the words need it, and more of a wide frame when that costs them nothing. */
const [HALF, LESS, MORE]: [number, number[], number[]] = [0.5, [0.42, 0.34], [0.6, 0.7]];

/** A label with round ends and large letters. */
export const isButton = ({ text }: Clip): boolean => !!text && text.style.box.mode === 'block' && text.style.box.radius >= 100 && text.style.size >= SMALLEST;
const canMove = ({ text }: Clip): boolean => !text?.pin;
/** Somebody gave its letters another size than they got when it was arranged. The others make room for them. */
export const sizeChosen = ({ text, seat }: Clip): boolean => !!text && seat?.size !== undefined && seat.size !== text.style.size;
/** The size its letters are meant to have: as somebody chose it, or as it was before they had to make room. */
export const sizeMeant = (clip: Clip): number => (sizeChosen(clip) ? clip.text!.style.size : Math.max(clip.text!.style.size, clip.seat?.full ?? 0));
/** Where something comes to rest and the largest it gets, when somebody lets it move or grow. */
function restOf({ keyframes, transform }: Clip): Pick<Clip['transform'], 'x' | 'y' | 'scale'> {
  const [x, y, scale] = [keyframes['transform.x'], keyframes['transform.y'], keyframes['transform.scale']];
  return { x: x?.at(-1)?.v ?? transform.x, y: y?.at(-1)?.v ?? transform.y, scale: scale?.length ? Math.max(...scale.map((k) => k.v)) : transform.scale };
}

/** How much larger than it came out somebody made the logo since. It stays that much larger, and the others make room for it as well. */
export const logoBy = (clip: Clip): number => (clip.seat?.scale ? restOf(clip).scale / clip.seat.scale : 1);

/** From where to where the same thing is shown without a gap. */
export function stretch(clips: readonly Clip[], clip: Clip): [from: number, to: number] {
  const same = clips.filter((c) => c.enabled && c.kind === clip.kind && c.assetId === clip.assetId && c.sequenceId === clip.sequenceId && c.fill === clip.fill);
  let [from, to] = [clip.start, clipEnd(clip)];
  for (let more = true; more; ) {
    const [before, after] = [same.find((c) => clipEnd(c) === from), same.find((c) => c.start === to)];
    [from, to, more] = [before?.start ?? from, after ? clipEnd(after) : to, !!(before ?? after)];
  }
  return [from, to];
}

/** A colour over the whole frame. Nothing below it can be seen, so what lies above stands on this. */
function fills(clip: Clip, project: Media, seq: Sequence): boolean {
  if (clip.kind !== 'solid' || !hides(clip, project.assets)) return false;
  const box = roughBox({ assets: project.assets, sequences: {} }, seq, clip);
  return !!box && box.width * box.height >= seq.width * seq.height * 0.99 && overlap(box, { cx: seq.width / 2, cy: seq.height / 2, width: seq.width, height: seq.height, rotation: 0 }) > 0.99;
}

/** What can be arranged at a frame. Null when there is nothing at the bottom, or a note about a shot that is still to be filmed. */
export function shotAt(project: Media, seq: Sequence, frame: number): Shot | null {
  const visible = seq.tracks.filter((t) => t.kind === 'video' && !t.hidden);
  const here = (c: Clip) => c.enabled && c.start <= frame && clipEnd(c) > frame && c.kind !== 'adjustment';
  const layers = visible.map((t) => t.clips.find(here));
  const card = layers.findLastIndex((c) => !!c && fills(c, project, seq));
  // A flash of a colour over everything is nothing to stand on.
  const at = layers.some((c, i) => c && i > card) && card >= 0 ? card : layers.findIndex(Boolean);
  const ground = layers[at];
  if (!ground || ground.text || ground.card || ground.caption || !opaque(ground.fill ?? '#000000')) return null;
  // A film that is too short is there several times in a row, and what lies on it goes across the cuts.
  const [from, to] = stretch(visible[at]!.clips, ground);
  const shared = (c: Clip, start: number, end: number) => Math.min(clipEnd(c), end) - Math.max(c.start, start);
  const mostly = (c: Clip) => shared(c, from, to) >= c.duration * 0.6 && shared(c, ground.start, clipEnd(ground)) >= Math.min(c.duration, ground.duration) * 0.3;
  const above = visible.slice(at + 1).flatMap((t) => t.clips.filter((c) => c.enabled && mostly(c)));
  if (above.some((c) => c.note === 'shot-needed')) return null;
  const pictures = above.filter((c) => c.kind === 'image' && project.assets[c.assetId ?? ''] && canMove(c));
  const texts = above.filter((c) => (c.text || (c.card && c.seat)) && canMove(c)).sort((a, b) => a.transform.y - b.transform.y);
  const button = texts.findLast(isButton) ?? null;
  // Over a film or a photo, other pictures are there for a reason of their own.
  return { ground, product: (ground.kind === 'solid' && pictures.find((c) => !isLogo(c, project))) || null, logo: pictures.find((c) => isLogo(c, project)) ?? null, lines: texts.filter((c) => c !== button), button };
}

const WHOLE: Area = { x: 0, y: 0, width: 1, height: 1 };
/** The part of a picture that counts: what can be seen of a cut-out, or what stands on the plain ground of a photo when that goes over into the card. */
const partOf = ({ tones, hasAlpha }: Asset, ground: Clip): Area => ((hasAlpha || (ground.kind === 'solid' && sameTone(tones?.ground, ground.fill))) && tones?.subject) || WHOLE;

interface Picture {
  clip: Clip;
  /** The whole picture at its normal size. */
  whole: Size;
  part: Area;
  /** Width by height of the part that counts. */
  shape: number;
}

function pictureOf(clip: Clip, asset: Asset, frame: Size, ground: Clip): Picture {
  const [whole, part] = [fitSize('contain', asset, frame), partOf(asset, ground)];
  return { clip, whole, part, shape: (part.width * whole.width) / (part.height * whole.height) };
}

interface Room {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
interface Placed {
  seats: Seat[];
  /** How large the product comes out. */
  area: number;
  /** What is left of the size of the words: 1 when they are as large as they were meant to be. */
  words?: number;
}

export function seatsFor(project: Media, seq: Sequence, shot: Shot): Seat[] {
  const ref = refScale(seq);
  const frame = { width: seq.width / ref, height: seq.height / ref };
  const flat = frame.width > frame.height * 1.2;
  const clear = clearOf(project, seq, shot.ground);
  const picture = (clip: Clip | null) => (clip ? pictureOf(clip, project.assets[clip.assetId!]!, frame, shot.ground) : null);
  const [product, logo] = [picture(shot.product), picture(shot.logo)];
  const seat = (clip: Clip, x: number, y: number, more: Partial<Seat> = {}): Seat => ({ clipId: clip.id, x: round(x / frame.width), y: round(y / frame.height), ...more });

  /** Puts the part of a picture that counts into the middle of a place, this tall. */
  const show = ({ clip, whole, part }: Picture, x: number, y: number, height: number): Seat => {
    const scale = height / (part.height * whole.height);
    return seat(clip, x - (part.x + part.width / 2 - 0.5) * whole.width * scale, y - (part.y + part.height / 2 - 0.5) * whole.height * scale, { scale: round(scale) });
  };
  const alone = !shot.lines.length && !shot.button && !product && shot.ground.kind === 'solid';
  const logoHeight = logo ? Math.min(
    Math.min(LOGO.height * frame.height, (LOGO.width * frame.width) / logo.shape, LOGO.side / Math.sqrt(logo.shape)) * (alone ? ALONE : 1) * logoBy(logo.clip),
    (clear.right - clear.left) / logo.shape, (clear.bottom - clear.top) * TALLEST,
  ) : 0;

  /** A graphic among the words. Where it is narrower it gets taller. */
  const graphic = (clip: Clip, card: CardContent, width: number) => {
    const { scale } = restOf(clip);
    const template = cardTemplate(card.template);
    const share = round(Math.min(template ? cardWidth(template, seq) : card.width, width / scale / frame.width));
    const size = cardSize({ ...card, width: share }, seq);
    return { clip, width: (size.width / ref) * scale, height: (size.height / ref) * scale, fits: share * frame.width >= NARROWEST, left: 1, more: { width: share } };
  };

  /** Words below each other in a column of this width: what they need, and where they stand once the column has its place. */
  const column = (width: number, clips: Clip[], smaller: number, most = Infinity) => {
    const set = clips.map((clip) => {
      if (clip.card) return graphic(clip, clip.card, width);
      const { text } = clip;
      const { style } = text!;
      const { scale } = restOf(clip);
      const [padX, padY] = style.box.mode === 'none' ? [0, 0] : [style.box.padX, style.box.padY];
      // The width of a text is that of its lines, and the edges of a label come on top.
      const share = round(Math.min(clip === shot.button ? 1 : 0.86, Math.max(0.05, (width / scale - padX * 2) / frame.width)));
      const at = (size: number) => ({ ...text!, width: share, style: { ...style, size } });
      // A button on two lines does not look like one, and no word is cut in two.
      const lines = clip === shot.button ? 1 : most;
      const holds = (size: number) => wordsFit(at(size), seq) && titleSize({ text: at(size) }, seq).height / ref < size * style.lineHeight * (lines + 0.5) + padY * 2;
      const chosen = sizeChosen(clip);
      const full = sizeMeant(clip);
      const wished = clip === shot.button || chosen ? full : Math.max(Math.min(SMALLEST, full), Math.round(full * smaller));
      let size = wished;
      while (size > SMALLEST && !holds(size)) size -= 2;
      const whole = titleSize({ text: at(size) }, seq);
      return { clip, width: (whole.width / ref) * scale, height: (whole.height / ref) * scale, fits: holds(size) && !(chosen && size < wished), left: size / wished, more: { width: share, ...(size === style.size ? {} : { size }) } };
    });
    const height = set.reduce((sum, s, i) => sum + s.height + (i ? GAP : 0), 0);
    const [fits, left] = [set.every((s) => s.fits), Math.min(1, ...set.map((s) => s.left))];
    const at = (x: number, top: number): Seat[] => {
      let y = top;
      return set.map(({ clip, height: tall, more }) => {
        y += tall + GAP;
        return seat(clip, x, y - GAP - tall / 2, more);
      });
    };
    return { width: Math.max(0, ...set.map((s) => s.width)), height, fits, left, at };
  };

  const logoWide = logo ? logoHeight * logo.shape : 0;
  /** Some apps draw their buttons down one side only. Everything stands in the middle of the frame all the same, or as near to it as the widest thing can. */
  const centred = (seats: Seat[], wide: number, { left, right }: Room): Seat[] => {
    const by = Math.min(Math.max(0, left + wide / 2), right - wide / 2) / frame.width;
    return seats.map((s) => ({ ...s, x: round(s.x + by) }));
  };

  /** How tall the product can be from `top` on when it is the last thing. */
  const reach = (top: number): number => Math.min((clear.bottom - top) / (1 - COVERED), frame.height / 2 - 30 - top);

  /** One below the other: logo, words, product, button. Or with the product at the end, where it can be larger. */
  const stacked = (room: Room, smaller: number, productLast = false): Placed => {
    const wide = room.right - room.left;
    const seats: Seat[] = [];
    let top = room.top;
    if (logo) {
      seats.push(show(logo, 0, top + logoHeight / 2, logoHeight));
      top += logoHeight + GAP;
    }
    const words = column(wide, shot.lines, smaller);
    const ask = column(wide, shot.button ? [shot.button] : [], smaller);
    const widest = Math.max(logoWide, words.width, ask.width);
    if (shot.ground.kind !== 'solid') {
      // The film shows something in the middle, so the words keep to its ends.
      return { seats: centred([...seats, ...words.at(0, top), ...ask.at(0, room.bottom - ask.height)], widest, room), area: 0 };
    }
    if (!product) {
      // Without a picture the words are the picture. They stand in the middle, as one block with the logo.
      const all = column(wide, [...shot.lines, ...(shot.button ? [shot.button] : [])], smaller);
      const free = room.bottom - room.top - logoHeight - all.height;
      const between = logo && all.height ? Math.max(GAP, Math.min(Math.max(AIR, free * MORE_AIR), MOST_AIR, free)) : 0;
      const start = room.top + Math.max(0, free - between) / 2;
      return { seats: centred([...(logo ? [show(logo, 0, start + logoHeight / 2, logoHeight)] : []), ...all.at(0, start + logoHeight + between)], widest, room), area: 0 };
    }
    seats.push(...words.at(0, top));
    if (shot.lines.length) top += words.height + GAP;
    if (shot.button && productLast) {
      seats.push(...ask.at(0, top));
      top += ask.height + GAP;
    }
    if (seats.length) top += AIR - GAP;
    const last = productLast || !shot.button;
    const height = Math.max(0, last ? reach(top) : room.bottom - ask.height - GAP - top);
    const tall = Math.min(height, (wide * 0.94) / product.shape);
    // What a flat product leaves over goes around it in equal parts.
    const y = top + (last ? Math.max(tall / 2, Math.min(height, room.bottom - top) / 2) : height / 2);
    seats.push(show(product, 0, y, tall));
    if (!last) seats.push(...ask.at(0, room.bottom - ask.height));
    return { seats: centred(seats, Math.max(widest, tall * product.shape), room), area: tall * tall * product.shape };
  };

  /** The product on the left, the words beside it, and both together in the middle. */
  const beside = (room: Room, smaller: number, most = HALF): Placed | null => {
    const texts = [...shot.lines, ...(shot.button ? [shot.button] : [])];
    if (!product || !texts.length) return null;
    const [wide, between] = [room.right - room.left, GAP * 2];
    // In a wide frame the logo goes with the words, in a tall one it stands above both.
    const inside = logo && flat;
    const top = room.top + (logo && !flat ? logoHeight + AIR : 0);
    const tall = Math.min(reach(top), (wide * most) / product.shape);
    const across = tall * product.shape;
    const words = column(wide - across - between, texts, smaller, MOST_BESIDE);
    const all = words.height + (inside ? logoHeight + GAP : 0);
    if (!words.fits || (words.left < 1 && most > HALF) || all > room.bottom - top) return null;
    const beside = Math.max(words.width, inside ? logoWide : 0);
    const both = across + between + beside;
    const left = -both / 2;
    const x = left + across + between + beside / 2;
    const start = (top + room.bottom - all) / 2;
    return {
      seats: centred([
        ...(logo ? [show(logo, inside ? x : 0, (inside ? start : room.top) + logoHeight / 2, logoHeight)] : []),
        show(product, left + across / 2, top + Math.max(tall, room.bottom - top) / 2, tall),
        ...words.at(x, inside ? start + logoHeight + GAP : start),
      ], Math.max(both, logoWide), room),
      area: tall * across,
      words: words.left,
    };
  };

  // A larger product is no gain when the offer has to be small print for it.
  const worth = ({ area, words = 1 }: Placed): number => area * words ** 3;
  // The button belongs at the end, but not at the price of a product that is hard to make out. A frame that is wide has its room at the sides.
  const best = (smaller: number): Placed => {
    const sides = (shot.button || flat ? [HALF, ...LESS] : []).flatMap((most) => beside(clear, smaller, most) ?? []).sort((a, b) => worth(b) - worth(a)).slice(0, 1);
    const others = [...(shot.button ? [stacked(clear, smaller, true)] : []), ...sides, ...(flat ? MORE.flatMap((most) => beside(clear, smaller, most) ?? []) : [])];
    return others.reduce((so, other) => (worth(other) > worth(so) * CLEARLY ? other : so), stacked(clear, smaller));
  };
  let found = best(1);
  if (!product || !shot.lines.length) return found.seats;
  for (const smaller of SMALLER.slice(1)) {
    if (found.area >= LEAST * frame.width * frame.height) break;
    const other = best(smaller);
    if (other.area > found.area) found = other;
  }
  return found.seats;
}

const round = (v: number): number => Math.round(v * 10000) / 10000;
const roundedSize = ({ width, height }: Size): string => `${Math.round(width)}x${Math.round(height)}`;

const close = (a: number, b: number): boolean => Math.abs(a - b) < 0.0005;

/** Whether something still stands where it was put when its shot was arranged, or comes to rest there. Words and the logo may have grown there: the others make room for them. */
function isSeated(clip: Clip, isLogo: boolean): boolean {
  const { seat, text, card } = clip;
  const { x, y, scale } = restOf(clip);
  return !!seat && close(seat.x, x) && close(seat.y, y) && (text ? close(seat.width ?? text.width, text.width) : (isLogo || close(seat.scale, scale)) && close(seat.width ?? 0, card?.width ?? 0));
}

export const shotParts = ({ product, logo, lines, button }: Shot): Clip[] => [product, logo, ...lines, button].filter((c) => c !== null);

/** The shots that were arranged, and whether everything in them still stands as it was put. */
export function arrangedShots(project: Media, seq: Sequence): { shot: Shot; asPut: boolean }[] {
  const seated = seq.tracks.flatMap((t) => (t.kind === 'video' && !t.hidden ? t.clips.filter((c) => c.seat && c.enabled) : []));
  const shots = new Map<string, Shot>();
  for (const clip of seated) {
    const shot = shotAt(project, seq, clip.start + Math.floor(clip.duration / 2));
    if (shot) shots.set(shotParts(shot).map((c) => c.id).join(), shot);
  }
  const all = [...shots.values()];
  const placed = new Set(all.flatMap(shotParts));
  // What was pinned to a side since is no part of a shot any more, but it still stands in it.
  const strays = seated.filter((c) => !placed.has(c));
  return all.map((shot) => ({ shot, asPut: shotParts(shot).every((c) => isSeated(c, c === shot.logo)) && !strays.some((c) => c.start < clipEnd(shot.ground) && clipEnd(c) > shot.ground.start) }));
}

/** Those that nobody has changed by hand since. */
export const seatedShots = (project: Media, seq: Sequence): Shot[] => arrangedShots(project, seq).flatMap(({ shot, asPut }) => (asPut ? [shot] : []));

/** Everything the places in a shot depend on. Colours count as far as a photo goes over into its card or ends on it. */
export function needs(project: Media, seq: Sequence, shot: Shot): string {
  const { left, right, top, bottom } = clearOf(project, seq, shot.ground);
  const sizes = shotParts(shot).map((c) => {
    if (c.text) return `${c.text.text} ${roundedSize(titleSize(c, seq))}`;
    if (c.card) return `${cardTexts(c.card).join(' ')} ${roundedSize(cardSize(c.card, seq))}`;
    const asset = project.assets[c.assetId ?? '']!;
    return `${c.assetId} ${roundedSize(asset)} ${partOf(asset, shot.ground) === WHOLE ? 'whole' : 'cut out'} ${c === shot.logo ? Math.round(logoBy(c) * 100) : ''}`;
  });
  return [left, right, top, bottom, seq.width, seq.height, ...sizes].join('|');
}

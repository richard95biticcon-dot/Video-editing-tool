/**
 * Covers: the picture that stands for a video before somebody plays it. Here is which frames are worth a look, how well each of them would do,
 * and what a chosen one looks like with words of its own. What is measured are plain pixels, so it runs in a worker as well as in a test.
 */
import { produce } from 'immer';
import { roughBox } from './boxes';
import { makeClip, makeTrack } from './defaults';
import { evaluateScene, visibleTracks } from './evaluate';
import { windowsOver } from './inside';
import { clipSize, croppedBox, layerBox, type Box, type Size } from './layout';
import { footprintOf, placesIn } from './notes';
import { exactFps } from './time';
import { clipEnd, positionOfSourceTime, sequenceDuration, sourceSpan, transitionWindows } from './timeline';
import { subtractRanges, type Range } from './transcripts';
import type { Area, Asset, Clip, ClipKind, Cover, CoverTitle, Project, Sequence } from './types';

/** How many are offered at once. */
export const COVERS = 6;

const FILMED: ReadonlySet<ClipKind> = new Set(['video', 'image', 'sequence']);
/** What is written or drawn over the picture. A cover has words of its own. */
const WRITTEN: ReadonlySet<ClipKind> = new Set(['text', 'caption', 'card', 'shape']);

type Nested = Pick<Project, 'sequences'>;

/** A video of nothing but words and graphics has no picture without them. */
export const hasFootage = (project: Nested, seq: Sequence): boolean => visibleTracks(seq).some((t) => t.clips.some((c) => c.enabled && isFilmed(project, c)));

/** A timeline inside of another one is a picture when there is one in it. A title card or a label that moves is a graphic like any other. */
function isFilmed(project: Nested, { kind, sequenceId }: Clip): boolean {
  const inner = kind === 'sequence' ? project.sequences[sequenceId ?? ''] : undefined;
  return FILMED.has(kind) && (!inner || hasFootage(project, inner));
}

/** Whether a clip only writes or draws something over the picture. */
export const isGraphic = (project: Nested, clip: Clip): boolean => WRITTEN.has(clip.kind) || (clip.kind === 'sequence' && !isFilmed(project, clip));

/** The timeline without the words and graphics on it. Letters that a picture is seen through stay, because they are its shape. */
function withoutWords(project: Nested, seq: Sequence): Sequence {
  const windows = new Set(seq.tracks.flatMap((t) => t.clips.flatMap((c) => windowsOver(seq, c, t))));
  return { ...seq, tracks: seq.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => !isGraphic(project, c) || windows.has(c)) })) };
}

/** The title of a cover as a clip. It rests: a picture has no entrance. */
export const coverClip = ({ text, x, y }: CoverTitle, at = 0): Clip => {
  const clip = makeClip('text', { id: 'cover', start: at, duration: 1, text });
  return { ...clip, transform: { ...clip.transform, x, y } };
};

/** A cover as something that can be drawn: the project with that timeline as the cover shows it, and the frame to draw. */
export function coverScene(project: Project, sequenceId: string, { at, title, words }: Cover): { project: Project; sequenceId: string; frame: number } {
  const seq = project.sequences[sequenceId]!;
  const frame = Math.max(0, Math.min(at, sequenceDuration(seq) - 1));
  const { tracks } = words ? seq : withoutWords(project, seq);
  const seen = new Set(visibleTracks(seq).map((t) => t.id));
  const picture = tracks.filter((t) => t.kind === 'video').map((t) => ({ ...t, solo: false, hidden: !seen.has(t.id) }));
  const own = title ? [makeTrack('video', { id: 'cover', clips: [coverClip(title, frame)] })] : [];
  const shown = { ...seq, tracks: [...picture, ...own, ...tracks.filter((t) => t.kind !== 'video')] };
  return { project: { ...project, sequences: { ...project.sequences, [sequenceId]: shown } }, sequenceId, frame };
}

// ---------------------------------------------------------------------------------------------------------------------
// Which frames to look at

/** Seconds beside a cut that are left alone, because a shot often starts or ends with a jolt. */
const BESIDE = 0.15;

/** The stretches, in frames, in which one shot is on screen and nothing fades, slides in or changes into something else. */
export function quietStretches(project: Pick<Project, 'assets' | 'sequences'>, seq: Sequence): Range[] {
  const { fps } = seq;
  const tracks = visibleTracks(seq);
  const all = tracks.flatMap((t) => t.clips.filter((c) => c.enabled));
  const footage = hasFootage(project, seq);
  const shown = all.filter((c) => (footage ? isFilmed(project, c) : c.kind !== 'adjustment'));
  const cuts = new Set(shown.flatMap((c) => [c.start, clipEnd(c), ...(project.assets[c.assetId ?? '']?.scenes ?? []).flatMap((s) => (s > c.sourceIn && s < c.sourceIn + sourceSpan(c, fps) ? [Math.round(positionOfSourceTime(c, s, fps))] : []))]));
  const busy = [
    ...tracks.flatMap((t) => transitionWindows(t).filter((w) => shown.some((c) => c === w.from || c === w.to)).map(({ start, end }) => ({ start, end }))),
    ...shown.flatMap((c) => [
      ...(c.motionIn ? [{ start: c.start, end: c.start + c.motionIn.duration }] : []),
      ...(c.motionOut ? [{ start: clipEnd(c) - c.motionOut.duration, end: clipEnd(c) }] : []),
      ...(c.keyframes.opacity ?? []).slice(1).flatMap((key, i) => (key.v === c.keyframes.opacity![i]!.v ? [] : [{ start: c.start + c.keyframes.opacity![i]!.t, end: c.start + key.t }])),
    ]),
  ];
  const edges = [...cuts].sort((a, b) => a - b);
  const shots = edges.slice(1).flatMap((end, i) => {
    const start = edges[i]!;
    if (!shown.some((c) => c.start <= start && clipEnd(c) >= end)) return [];
    const room = Math.min(Math.round(BESIDE * exactFps(fps)), Math.floor((end - start) / 4));
    return [{ start: start + room, end: end - room }];
  });
  // Ranges that touch would be joined by the subtraction, and two shots are not one.
  return shots.flatMap((shot) => subtractRanges([shot], busy));
}

/** Seconds between two looks at the same shot. */
const APART = 0.4;

/** Frames spread over the video: at least one in every shot, more in long ones. */
export function coverMoments(stretches: readonly Range[], fps: number, most = 36): number[] {
  const length = ({ start, end }: Range) => end - start;
  const chosen = stretches.length > most ? [...stretches].sort((a, b) => length(b) - length(a)).slice(0, most).sort((a, b) => a.start - b.start) : stretches;
  const step = Math.max(APART * exactFps(fps), chosen.reduce((sum, s) => sum + length(s), 0) / most);
  return chosen.flatMap((s) => {
    const looks = Math.max(1, Math.round(length(s) / step));
    return Array.from({ length: looks }, (_, i) => Math.floor(s.start + ((i + 0.5) * length(s)) / looks));
  });
}

/** Seconds around a good frame in which an even better one may be: with open eyes, or a hand that rests. */
const CLOSE_BY = [-0.45, -0.25, -0.1, 0.1, 0.25, 0.45];

/** Frames of the same shot, just before and after one. */
export function nearbyMoments(stretches: readonly Range[], frame: number, fps: number): number[] {
  const shot = stretches.find((s) => s.start <= frame && frame < s.end);
  if (!shot) return [];
  return [...new Set(CLOSE_BY.map((s) => Math.round(frame + s * exactFps(fps))))].filter((f) => f !== frame && f >= shot.start && f < shot.end);
}

// ---------------------------------------------------------------------------------------------------------------------
// What the pixels say

export interface Pixels extends Size {
  /** Red, green, blue and alpha, 0 to 255. */
  data: ArrayLike<number>;
}

/** Cells of the grid that says where in a picture much is going on. */
const [ACROSS, DOWN] = [16, 16];
/** Side of the tiny copy by which two frames are compared. */
const TINY = 8;

export interface Glance {
  /** How much of its detail the picture has, 0 to 1. Movement and a missed focus take it away. */
  sharp: number;
  /** Mean brightness, and how far it spreads, 0 to 1. A black frame spreads over nothing. */
  bright: number;
  contrast: number;
  /** How strong the colours are, 0 to 1. */
  colour: number;
  /** How much goes on in each cell of a grid, row by row. */
  cells: number[];
  tiny: number[];
}

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
/** From nothing at `low` to all of it at `high`. */
const rise = (v: number, low: number, high: number): number => clamp((v - low) / (high - low));

/** Energy of the steps between neighbours, across and down, per pixel. */
function steps(light: Float32Array, width: number, height: number): [across: number, down: number] {
  let [across, down] = [0, 0];
  for (let y = 0; y + 1 < height; y++) {
    for (let x = 0; x + 1 < width; x++) {
      const i = y * width + x;
      across += (light[i + 1]! - light[i]!) ** 2;
      down += (light[i + width]! - light[i]!) ** 2;
    }
  }
  const count = Math.max(1, (width - 1) * (height - 1));
  return [across / count, down / count];
}

function halved(light: Float32Array, width: number, height: number): Float32Array {
  const [w, h] = [width >> 1, height >> 1];
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = 2 * y * width + 2 * x;
      out[y * w + x] = (light[i]! + light[i + 1]! + light[i + width]! + light[i + width + 1]!) / 4;
    }
  }
  return out;
}

/**
 * Where edges are as sharp as the pixels allow, a picture has half to three quarters of the energy of the same picture at half its size. Where
 * they are smeared it is a quarter, in quiet and in busy pictures alike. That is measured at two sizes and the better one counts: footage that
 * was enlarged has no finest detail, and nobody misses it on a cover. Movement smears one direction only, so the worse one counts more.
 */
function sharpness(light: Float32Array, width: number, height: number): number {
  const half = halved(light, width, height);
  const [w, h] = [width >> 1, height >> 1];
  const sizes = [steps(light, width, height), steps(half, w, h), steps(halved(half, w, h), w >> 1, h >> 1)] as const;
  const ways = [0, 1].flatMap((way) => {
    const kept = [0, 1].flatMap((i) => (sizes[i + 1]![way]! < 0.05 ? [] : [rise(sizes[i]![way]! / sizes[i + 1]![way]!, 0.3, 0.55)]));
    return kept.length ? [Math.max(...kept)] : [];
  });
  return ways.length ? 0.85 * Math.min(...ways) + 0.15 * Math.max(...ways) : 0;
}

/** Measures a picture of a few hundred pixels a side. */
export function glanceAt({ width, height, data }: Pixels): Glance {
  const light = new Float32Array(width * height);
  const tiny = new Float32Array(TINY * TINY * 3);
  const tinyCount = new Float32Array(TINY * TINY);
  let [sum, squares, colour] = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const [r, g, b] = [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!];
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      light[i] = l;
      sum += l;
      squares += l * l;
      colour += Math.max(r, g, b) - Math.min(r, g, b);
      const cell = Math.floor((y * TINY) / height) * TINY + Math.floor((x * TINY) / width);
      tiny[cell * 3]! += r;
      tiny[cell * 3 + 1]! += g;
      tiny[cell * 3 + 2]! += b;
      tinyCount[cell]!++;
    }
  }
  const cells = new Float32Array(ACROSS * DOWN);
  const counts = new Float32Array(ACROSS * DOWN);
  for (let y = 0; y + 1 < height; y++) {
    for (let x = 0; x + 1 < width; x++) {
      const i = y * width + x;
      const cell = Math.floor((y * DOWN) / height) * ACROSS + Math.floor((x * ACROSS) / width);
      cells[cell]! += Math.abs(light[i + 1]! - light[i]!) + Math.abs(light[i + width]! - light[i]!);
      counts[cell]!++;
    }
  }
  const count = width * height;
  const mean = sum / count;
  const short = (v: number) => Math.round(v * 1e4) / 1e4;
  return {
    sharp: short(sharpness(light, width, height)), bright: short(mean / 255), contrast: short(Math.sqrt(Math.max(0, squares / count - mean * mean)) / 255), colour: short(colour / count / 255),
    cells: [...cells].map((v, i) => short(v / Math.max(1, counts[i]!) / 510)), tiny: [...tiny].map((v, i) => short(v / Math.max(1, tinyCount[Math.floor(i / 3)]!) / 255)),
  };
}

/** How different two frames look, 0 to 1. Two moments of a person who sits still are below 0.03, two shots of one scene above 0.1. */
const apart = (a: Glance, b: Glance): number => a.tiny.reduce((sum, v, i) => sum + Math.abs(v - b.tiny[i]!), 0) / a.tiny.length;

/** Where words fit: the middle of the place as fractions from the middle of the frame, y down, and how wide it is. */
export interface Room {
  x: number;
  y: number;
  width: number;
  /** 0 to 1: 1 is an empty wall. */
  calm: number;
}

/** Of an upright picture a profile page shows the middle, about three wide and four high. Words outside of it are cut off there. */
export const gridCrop = ({ width, height }: Size): number => Math.min(1, (width * 4) / 3 / height);

/** The places that are tried, by the shape of the picture: centre and size as fractions of the frame, from the top left. */
function spots(frame: Size): Area[] {
  const wide = frame.width > frame.height * 1.2;
  const [width, height] = wide ? [0.46, 0.4] : [0.84, 0.2 * Math.min(1.4, frame.width / 0.5625 / frame.height)];
  const half = gridCrop(frame) / 2 - 0.03;
  const steps = 13;
  const rows = Array.from({ length: steps }, (_, i) => 0.5 - half + ((2 * half - height) * i) / (steps - 1));
  return (wide ? [0.04, 0.27, 0.5] : [0.08]).flatMap((x) => rows.map((y) => ({ x, y, width, height })));
}

const overlap = (a: Area, b: Area): number => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/** The calmest place for a title that is not on top of a face or the product. */
export function roomFor({ cells }: Glance, frame: Size, keepFree: readonly Area[] = []): Room {
  const cell = (i: number): Area => ({ x: (i % ACROSS) / ACROSS, y: Math.floor(i / ACROSS) / DOWN, width: 1 / ACROSS, height: 1 / DOWN });
  const places = spots(frame).map((spot) => {
    const size = spot.width * spot.height;
    const activity = cells.reduce((sum, v, i) => sum + v * overlap(spot, cell(i)), 0) / size;
    const hides = keepFree.reduce((sum, area) => sum + Math.max(overlap(spot, area) / Math.max(1e-6, area.width * area.height), overlap(spot, area) / size), 0);
    const middle = spot.y + spot.height / 2 - 0.5;
    // Where two places are equally calm, the words go to the top, which is where people start.
    return { spot, calm: clamp(1 - rise(activity, 0.004, 0.06) - 1.5 * hides), rank: activity + 0.09 * hides + (middle > 0.05 ? 0.002 : Math.abs(middle) < 0.1 ? 0.004 : 0) };
  });
  const { spot, calm } = places.reduce((a, b) => (b.rank < a.rank ? b : a));
  const short = (v: number) => Math.round(v * 1000) / 1000;
  return { x: short(spot.x + spot.width / 2 - 0.5), y: short(spot.y + spot.height / 2 - 0.5), width: spot.width, calm: short(calm) };
}

// ---------------------------------------------------------------------------------------------------------------------
// How well a frame would do

/** A face in a frame. What is not known is left out. */
export interface CoverFace extends Area {
  /** How far the eyes are open, and how far it is turned away, 0 to 1. */
  eyes?: number;
  turned?: number;
}

/** Whatever shows the product at a frame. `area` is left out when it fills the picture, because nobody knows where in it the product is. */
export interface CoverProduct {
  area?: Area;
}

export interface CoverLook {
  frame: number;
  glance: Glance;
  faces: CoverFace[];
  products: CoverProduct[];
}

const sizeOf = ({ width, height }: Area): number => width * height;

/** The part of a box that is in the frame, in fractions of it. */
function seenOf({ cx, cy, width, height }: Box, frame: Size): Area {
  const [x, y] = [clamp((cx - width / 2) / frame.width), clamp((cy - height / 2) / frame.height)];
  return { x, y, width: clamp((cx + width / 2) / frame.width) - x, height: clamp((cy + height / 2) / frame.height) - y };
}

/** A picture of the product, or something that was made out of one. */
function showsProduct(project: Pick<Project, 'assets' | 'ad'>, asset: Asset): boolean {
  const pictures = project.ad.product.imageAssetIds;
  const is = (a: Asset | undefined): boolean => !!a && (a.role === 'product' || pictures.includes(a.id));
  return is(asset) || !!asset.ai?.sourceAssetIds?.some((id) => is(project.assets[id]));
}

/** Where the product is at a frame, as far as the project knows its pictures. */
export function productsAt(project: Pick<Project, 'assets' | 'ad'>, seq: Sequence, frame: number): CoverProduct[] {
  return evaluateScene(seq, frame).items.flatMap((item): CoverProduct[] => {
    const layer = item.type === 'layer' ? item.layer : null;
    const asset = project.assets[layer?.clip.assetId ?? ''];
    if (!layer || !asset || !showsProduct(project, asset)) return [];
    const area = seenOf(croppedBox(layerBox(layer, clipSize(layer.clip, asset, seq), seq), layer.clip.crop), seq);
    if (sizeOf(area) < 0.005) return [];
    return [sizeOf(area) > 0.8 && !asset.hasAlpha ? {} : { area }];
  });
}

/** A face that is large, looks out of the picture and has its eyes open. Closed eyes are worse than no face at all. */
function faceValue(face: CoverFace, frame: Size): number {
  const across = (face.width * frame.width) / Math.min(frame.width, frame.height);
  const seen = overlap(face, { x: 0, y: 0, width: 1, height: 1 }) / Math.max(1e-6, sizeOf(face));
  const open = face.eyes === undefined ? 0.8 : rise(face.eyes, 0.35, 0.65);
  const large = rise(across, 0.08, 0.36);
  return open < 0.2 ? -0.5 * large : large * open * (1 - 0.6 * rise(face.turned ?? 0, 0.35, 0.9)) * rise(seen, 0.6, 0.95);
}

const productValue = ({ area }: CoverProduct): number => (area ? rise(sizeOf(area), 0.03, 0.22) : 0.6);

export interface CoverOffer {
  frame: number;
  /** Above 1 is good. */
  score: number;
  /** False when it is smeared or dark, or the eyes in it are shut. Such a frame is only offered when there is no other. */
  works: boolean;
  room: Room;
  /** What speaks for it and against it, in a few words each. */
  good: string[];
  weak: string[];
}

const whereIs = ({ x, y }: Room): string => (Math.abs(x) > 0.1 ? (x < 0 ? 'on the left' : 'on the right') : y < -0.08 ? 'at the top' : y > 0.08 ? 'at the bottom' : 'in the middle');

/** Nothing to see: black, white, or one colour. */
const isEmpty = ({ contrast }: Glance): boolean => contrast < 0.025;

export function rateCover({ frame, glance, faces, products }: CoverLook, size: Size): CoverOffer {
  const seen = faces.map((face) => ({ face, value: faceValue(face, size) })).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const main = seen[0];
  const product = Math.max(0, ...products.map(productValue));
  // Of several people the first counts. The others only take something away, when their eyes are shut.
  const people = main ? main.value + seen.slice(1).reduce((sum, s) => sum + Math.min(0, s.value), 0) : 0;
  const subject = people < 0 ? people + 0.5 * product : Math.max(people, product) + 0.3 * Math.min(people, product);
  const room = roomFor(glance, size, [...faces, ...products.flatMap((p) => p.area ?? [])]);
  const [dark, pale] = [1 - rise(glance.bright, 0.06, 0.22), rise(glance.bright, 0.82, 0.95)];
  const score = isEmpty(glance) ? -1 : subject + 0.7 * glance.sharp + 0.5 * room.calm + 0.15 * rise(glance.colour, 0.03, 0.25) + 0.15 * rise(glance.contrast, 0.05, 0.2) - 0.6 * dark - 0.4 * pale;
  const eyes = main?.face.eyes;
  const good = [
    main && main.value > 0.3 ? (eyes === undefined ? 'Large face' : 'Large face, eyes open') : main && main.value > 0.1 ? 'Face' : '',
    products.some((p) => p.area && productValue(p) > 0.5) ? 'Product large' : product > 0.2 ? 'Shows the product' : '',
    glance.sharp > 0.6 ? 'Sharp' : '',
    room.calm > 0.5 ? `Room for words ${whereIs(room)}` : '',
  ];
  const weak = [
    isEmpty(glance) ? 'Nothing to see' : '',
    main && main.value < 0 ? 'Eyes closed' : '',
    main && (main.face.turned ?? 0) > 0.7 ? 'Looks away' : '',
    glance.sharp < 0.4 && !isEmpty(glance) ? 'A little blurred' : '',
    dark > 0.5 ? 'Dark' : pale > 0.5 ? 'Very bright' : '',
    room.calm < 0.2 && !isEmpty(glance) ? 'Little room for words' : '',
  ];
  return { frame, score: Math.round(score * 1000) / 1000, works: glance.sharp >= 0.32 && dark < 0.8 && people > -0.1, room, good: good.filter(Boolean), weak: weak.filter(Boolean) };
}

/** The best frames, and different ones: six times the same face would be no choice. */
export function chooseCovers(looks: readonly CoverLook[], size: Size, stretches: readonly Range[], fps: number, count = COVERS): CoverOffer[] {
  const shotOf = (frame: number): number => stretches.findIndex((s) => s.start <= frame && frame < s.end);
  const seen = looks.map((look) => ({ look, offer: rateCover(look, size), shot: shotOf(look.frame) })).filter(({ offer }) => offer.score > -1);
  const working = seen.filter(({ offer }) => offer.works);
  const all = working.length ? working : seen;
  const chosen: typeof all = [];
  const alike = (a: (typeof all)[number], b: (typeof all)[number]): number =>
    (a.shot === b.shot ? 0.3 : 0) + (Math.abs(a.look.frame - b.look.frame) < exactFps(fps) ? 0.3 : 0) + 0.6 * (1 - rise(apart(a.look.glance, b.look.glance), 0.02, 0.14));
  while (chosen.length < count) {
    const open = all.filter((c) => !chosen.includes(c)).map((c) => ({ c, worth: c.offer.score - Math.max(0, ...chosen.map((d) => alike(c, d))) }));
    // The very same picture again is worse than one offer less.
    const best = open.filter(({ c }) => chosen.every((d) => apart(c.look.glance, d.look.glance) > 0.004)).reduce<(typeof open)[number] | null>((a, b) => (!a || b.worth > a.worth ? b : a), null);
    if (!best) break;
    chosen.push(best.c);
  }
  return chosen.map(({ offer }) => offer);
}

// ---------------------------------------------------------------------------------------------------------------------
// The cover of a timeline

/** Whether a clip is what a cover shows, and not only over it. A title card is, on a cover that shows the texts of the video. */
const carries = (project: Nested, clip: Clip, words = false): boolean => (words ? FILMED.has(clip.kind) : isFilmed(project, clip));

/** What the picture is made of. Words, graphics and music run over one moment as well as over the next. */
function pictured(project: Nested, seq: Sequence, words?: boolean): Pick<Sequence, 'fps' | 'tracks'> {
  const footage = hasFootage(project, seq);
  return { fps: seq.fps, tracks: seq.tracks.filter((t) => t.kind === 'video').map((t) => ({ ...t, clips: footage ? t.clips.filter((c) => carries(project, c, words)) : t.clips })) };
}

/** The footage that fills a frame, and of several the one on top. There is none in a blend, or where small pictures lie side by side. */
const filling = (project: Project, seq: Sequence, { at, words }: Cover): Clip | undefined =>
  evaluateScene(seq, at).items.flatMap((item) => (item.type === 'layer' ? [item.layer.clip] : [])).findLast((clip) => {
    const box = carries(project, clip, words) && !project.assets[clip.assetId ?? '']?.hasAlpha ? roughBox(project, seq, clip) : null;
    return !!box && sizeOf(seenOf(box, seq)) > 0.5;
  });

/** Covers stay with what they show: after an edit that moved, cut or removed clips they stand where that moment is now. */
export function carryCovers(before: Project, after: Project, became?: ReadonlyMap<string, readonly string[]>): Project {
  const moves = Object.values(after.sequences).flatMap((seq) => {
    const { cover } = seq;
    const old = before.sequences[seq.id];
    // One that this edit has chosen itself stays where it is.
    if (!cover || cover.gone || !old || old.tracks === seq.tracks || old.cover?.at !== cover.at) return [];
    const [then, now] = [footprintOf(pictured(before, old, cover.words)), pictured(after, seq, cover.words)];
    const shown = filling(before, old, cover);
    const { at, gone } = placesIn(shown ? { ...then, clips: then.clips.filter((c) => c.id === shown.id) } : then, now, became)(cover.at);
    if (gone) return [{ id: seq.id, at: placesIn(then, now, became)(cover.at).at, gone }];
    return at === cover.at ? [] : [{ id: seq.id, at }];
  });
  if (!moves.length) return after;
  return produce(after, (draft) => {
    for (const { id, ...place } of moves) Object.assign(draft.sequences[id]!.cover!, place);
  });
}

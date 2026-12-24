/**
 * Several shots in one frame: above each other, side by side, in a grid, or small ones in the corner of a large one. The clips are linked and come and
 * go together. How they share the frame is not written down anywhere, it is read from where they lie. So what somebody moves by hand stays there.
 */
import { linkedTo, recordingOf, shotOfSound } from './alternates';
import { upright } from './boxes';
import { defaultTransform } from './defaults';
import { halfway } from './evaluate';
import { clipSource } from './faces';
import { clipSize, croppedBox, layerBox, refScale, type Size } from './layout';
import { STILL } from './motion';
import { wayOfWhatMoves } from './moving';
import { applyMap, invertMap, pictureOnCanvas } from './picture';
import { bothParts, largestPiece, middleOf, partOf, showPiece, WHOLE } from './pieces';
import { centreOn, coverOverflow } from './reframe';
import { areaFor } from './safe';
import { clipEnd, findClip, indexAt, withPartners, type ClipLocation } from './timeline';
import { heardWith } from './together';
import type { Area, Asset, Clip, Project, Sequence } from './types';
import { clone } from './util';

type Media = Pick<Project, 'assets' | 'sequences'>;
type Whole = Pick<Project, 'assets' | 'sequences' | 'kind' | 'ad' | 'clip'>;

export const SPLIT_LAYOUTS = ['stack', 'columns', 'grid', 'corner'] as const;
export type SplitLayout = (typeof SPLIT_LAYOUTS)[number];
export const SPLIT_CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
export type SplitCorner = (typeof SPLIT_CORNERS)[number];
/** More than these are too small to look at. */
export const MOST_AT_ONCE = 4;

export interface SplitLook {
  layout: SplitLayout;
  /** How much of the frame the first one gets: of its height, or of its width beside the others. In a corner: the longer side of a small one, measured by the shorter side of the frame. */
  share: number;
  /** Width of the line between them, or of the border around a small one, in reference pixels. */
  line: number;
  color: string;
  /** The line runs along the edge of the frame as well. */
  around: boolean;
  /** Corner radius in reference pixels. */
  round: number;
  /** Where the small ones are. Null: where somebody has put them. */
  corner: SplitCorner | null;
  /** What a small one is cut to. */
  shape: 'own' | 'square' | 'circle';
}

export interface Split {
  /** Null when somebody has put them where no layout does. */
  look: SplitLook | null;
  /** From the first to the last: from the top or from the left, and in a corner the large one before the small ones. */
  parts: ClipLocation[];
}

/** What matters in a picture, as filmed, and how much closer it is than it has to be to fill its part. */
export interface Aim {
  x: number;
  y: number;
  zoom: number;
}

/** Shares of the frame by which a clip may miss its part and still be in it. */
const HAIR = 0.004;
/** Shares of the shorter side of the frame: what small ones keep from its edges, and from each other. */
const [MARGIN, APART] = [0.04, 0.025];
/** So much of the height that is there do small ones take at most. */
const MOST_OF_ROOM = 0.96;
/** A small one takes up less of the frame than this. */
const SMALL = 0.75;
/** Less than this of a side in sight means that somebody has chosen which part. */
const CHOSEN = 0.97;
/** Eyes belong above the middle: so far below a face the middle of its piece is, in heights of the piece. */
const BELOW_FACE = 0.08;

const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));
const near = (a: number, b: number, by = HAIR): boolean => Math.abs(a - b) < by;
const covers = (a: Area, b: Area, by = HAIR): boolean => (['x', 'y', 'width', 'height'] as const).every((key) => near(a[key], b[key], by));
const isUpright = ({ width, height }: Size): boolean => width <= height;
/** Width divided by height of a part of the frame, in pixels. */
export const shapeOf = (part: Area, canvas: Size): number => (part.width * canvas.width) / (part.height * canvas.height);

/** What people expect who have not chosen anything. */
export function usualSplit(layout: SplitLayout, count: number): SplitLook {
  const plain = { layout, line: 0, color: '#ffffff', around: false, round: 0, corner: null, shape: 'own' } as const;
  if (layout === 'corner') return { ...plain, share: 0.42, round: 24, corner: 'bottom-right' };
  return { ...plain, share: layout === 'grid' ? 0.5 : 1 / count };
}

/** The layout for so many shots in a frame of this shape when nobody has said which. */
export const layoutFor = (count: number, canvas: Size): SplitLayout => (count > 2 ? 'grid' : isUpright(canvas) ? 'stack' : 'columns');

/**
 * The look for so many shots after a change. What is not named stays, as far as it means the same in the other layout. `was` is how many they were.
 */
export function changedSplit(look: SplitLook | null, was: number, count: number, canvas: Size, wanted: Partial<SplitLook> = {}): SplitLook {
  const asked = wanted.layout ?? look?.layout ?? layoutFor(count, canvas);
  const layout = asked === 'grid' && count < 3 ? layoutFor(count, canvas) : asked;
  const usual = usualSplit(layout, count);
  if (!look || (look.layout === 'corner') !== (layout === 'corner')) return { ...usual, ...(look && { color: look.color }), ...wanted, layout };
  const even = Math.abs(look.share - usualSplit(look.layout, was).share) < 0.01;
  return { ...look, ...(even && { share: usual.share }), ...wanted, layout };
}

// ---------------------------------------------------------------------------------------------------------------------
// Which part of the frame each one gets

interface Stretch {
  from: number;
  size: number;
}

/** Cuts a side of the frame up, with a line between the parts. The first gets its share and the others what is left, equally, all of it on whole pixels. */
function cutUp(length: number, count: number, share: number, gap: number, edge: number): Stretch[] {
  const free = length - 2 * edge - (count - 1) * gap;
  const first = count > 1 ? Math.round(free * share) : free;
  const until = (i: number): number => first + Math.round(((free - first) * i) / Math.max(1, count - 1));
  return Array.from({ length: count }, (_, i) => ({ from: edge + i * gap + (i ? until(i - 1) : 0), size: i ? until(i) - until(i - 1) : first }));
}

/** Where small ones may stand: a little away from the edges, and not under the buttons of the apps. */
export function roomForSmall(project: Pick<Project, 'kind' | 'ad' | 'clip'>, seq: Sequence): Area {
  const [across, down] = [(MARGIN * Math.min(seq.width, seq.height)) / seq.width, (MARGIN * Math.min(seq.width, seq.height)) / seq.height];
  const { top = 0, bottom = 0, left = 0, right = 0 } = areaFor(project, seq) ?? {};
  const [x, y] = [Math.max(across, left), Math.max(down, top)];
  return { x, y, width: 1 - x - Math.max(across, right), height: 1 - y - Math.max(down, bottom) };
}

export interface Around {
  /** Width divided by height of every picture, for small ones that keep their shape. */
  shapes?: readonly number[];
  room?: Area;
  /** Where they are now, for small ones that somebody has put somewhere. */
  now?: readonly (Area | undefined)[];
}

/** Small ones in a corner of the first, one above the other. */
function inCorner({ share, corner, shape }: SplitLook, count: number, canvas: Size, { shapes = [], room = WHOLE, now = [] }: Around): Area[] {
  const short = Math.min(canvas.width, canvas.height);
  const apart = (APART * short) / canvas.height;
  const sizes = Array.from({ length: count - 1 }, (_, i): Size => {
    const own = shape === 'own' ? (shapes[i + 1] ?? 1) : 1;
    return { width: (share * short * Math.min(1, own)) / canvas.width, height: (share * short) / Math.max(1, own) / canvas.height };
  });
  // Several of them have to find room above each other, and not all of it, or nobody could tell which corner they are in.
  const fits = Math.min(1, (MOST_OF_ROOM * room.height - apart * (count - 2)) / sizes.reduce((sum, { height }) => sum + height, 0));
  let passed = 0;
  return [WHOLE, ...sizes.map((wanted, i): Area => {
    const size = { width: wanted.width * fits, height: wanted.height * fits };
    const there = now[i + 1];
    if (!corner && there) return { x: middleOf(there).x - size.width / 2, y: middleOf(there).y - size.height / 2, ...size };
    const [down, side] = (corner ?? 'bottom-right').split('-');
    const y = down === 'top' ? room.y + passed : room.y + room.height - passed - size.height;
    passed += size.height + apart;
    return { x: side === 'left' ? room.x : room.x + room.width - size.width, y, ...size };
  })];
}

/** The part of the frame that each of so many shots gets, in their order, as fractions from the top left. */
export function splitAreas(look: SplitLook, count: number, canvas: Size, around: Around = {}): Area[] {
  if (look.layout === 'corner') return inCorner(look, count, canvas, around);
  const gap = Math.round(look.line * refScale(canvas));
  const edge = look.around ? gap : 0;
  const across = (parts: number, share = 0.5): Stretch[] => cutUp(canvas.width, parts, share, gap, edge);
  const down = (parts: number, share = 0.5): Stretch[] => cutUp(canvas.height, parts, share, gap, edge);
  const part = (column: Stretch, row: Stretch): Area => ({ x: column.from / canvas.width, y: row.from / canvas.height, width: column.size / canvas.width, height: row.size / canvas.height });
  const [wide, tall] = [across(1)[0]!, down(1)[0]!];
  if (look.layout === 'stack') return down(count, look.share).map((row) => part(wide, row));
  if (look.layout === 'columns') return across(count, look.share).map((column) => part(column, tall));
  if (count > 3) return down(2, look.share).flatMap((row) => across(2).map((column) => part(column, row)));
  // Of three the first is as wide as an upright frame, or as tall as a wide one.
  if (isUpright(canvas)) {
    const [first, second] = down(2, look.share);
    return [part(wide, first!), ...across(2).map((column) => part(column, second!))];
  }
  const [first, second] = across(2, look.share);
  return [part(first!, tall), ...down(2).map((row) => part(second!, row))];
}

/** What a part is called: "top", "bottom left", "in the corner". */
export function partName(look: Pick<SplitLook, 'layout'>, count: number, index: number, canvas: Size): string {
  if (look.layout === 'corner') return index ? 'in the corner' : 'behind';
  const along = (first: string, last: string) => (index === 0 ? first : index === count - 1 ? last : count === 3 ? 'middle' : `${index + 1} from the ${first}`);
  if (look.layout === 'stack') return along('top', 'bottom');
  if (look.layout === 'columns') return along('left', 'right');
  if (count > 3) return ['top left', 'top right', 'bottom left', 'bottom right'][index]!;
  return (isUpright(canvas) ? ['top', 'bottom left', 'bottom right'] : ['left', 'top right', 'bottom right'])[index]!;
}

// ---------------------------------------------------------------------------------------------------------------------
// Reading it from a timeline

/** Whether a clip is a picture that can share the frame with others. What lies on something in another picture, or is seen through a shape, cannot. */
export const canShare = (clip: Clip): boolean => (clip.kind === 'video' || clip.kind === 'image' || clip.kind === 'sequence') && !clip.surface && !clip.inside && !clip.front;

/** The size of what a clip shows, before it is fitted into the frame. */
export function pictureSize({ assets, sequences }: Media, clip: Clip): Size | null {
  const shown: Size | undefined = clip.kind === 'sequence' ? sequences[clip.sequenceId ?? ''] : assets[clip.assetId ?? ''];
  return shown?.width && shown.height ? { width: shown.width, height: shown.height } : null;
}

/** The pictures that are linked to a clip and there at the same moment, itself among them, from the lowest up. */
export function seenWith(seq: Sequence, clip: Clip): ClipLocation[] {
  if (!clip.linkId) return [];
  return seq.tracks.flatMap((track) => {
    const index = track.kind === 'video' ? indexAt(track, clip.start) : -1;
    const there = track.clips[index];
    return there && there.linkId === clip.linkId && there.start === clip.start && there.duration === clip.duration && canShare(there) ? [{ clip: there, track, index }] : [];
  });
}

/** Whether two clips show the same moment of one recording, each of them a part of it. */
const showSame = (a: Clip, b: Clip): boolean => a.assetId === b.assetId && a.sequenceId === b.sequenceId && a.speed === b.speed && Math.abs(a.sourceIn - b.sourceIn) < 0.05;

/** The other shots that a clip, or the picture of a sound, shares the frame with. */
export function sharers({ assets }: Pick<Project, 'assets'>, seq: Sequence, clip: Clip): ClipLocation[] {
  const picture = clip.kind === 'audio' ? shotOfSound(seq, assets, clip) : clip;
  return picture ? seenWith(seq, picture).filter((at) => at.clip.id !== picture.id && !showSame(at.clip, picture)) : [];
}

/**
 * The clips of one shot: its picture and its sound, as far as they are linked. Shots that it shares the frame with are not among them, and neither is what
 * a recorder took down beside several of them. That one stays for as long as one of them does, and by itself it stands for all of them.
 */
export function ownShot(project: Pick<Project, 'assets' | 'together'>, seq: Sequence, clip: Clip): Set<string> {
  const ids = withPartners(seq, [clip.id], false);
  const others = sharers(project, seq, clip);
  if (!others.length) return ids;
  const { assets } = project;
  const own = clip.kind === 'audio' ? shotOfSound(seq, assets, clip)! : clip;
  const filmed = new Set([own, ...others.map((at) => at.clip)].map((shot) => recordingOf(assets, shot)));
  const recorded = linkedTo(seq, clip).filter((at) => at.clip.kind === 'audio' && !filmed.has(recordingOf(assets, at.clip)));
  const theirs = new Set([...others.flatMap((at) => heardWith(project, seq, at.clip)), ...recorded].map((at) => at.clip.id));
  if (theirs.has(clip.id)) return ids;
  for (const id of [...others.map((at) => at.clip.id), ...theirs]) ids.delete(id);
  return ids;
}

/** The corners and the border of a picture grow with it. These are what is seen of them, in reference pixels, so that all shots in a frame get the same. */
interface Edges {
  round: number;
  line: number;
}
const tenths = (n: number): number => Math.round(n * 10) / 10;
const drawnAt = ({ transform: { scale, scaleX, scaleY } }: Clip): number => scale * Math.sqrt(scaleX * scaleY) || 1;
const edgesOf = (clip: Clip): Edges => ({ round: tenths(clip.radius * drawnAt(clip)), line: tenths(clip.stroke.width * drawnAt(clip)) });
function setEdges(clip: Clip, { round, line }: Edges): void {
  const hundredths = (n: number): number => Math.round((n / drawnAt(clip)) * 100) / 100;
  clip.radius = hundredths(round);
  clip.stroke = { ...clip.stroke, width: hundredths(line) };
}
interface Lying {
  at: ClipLocation;
  size: Size;
  area: Area;
}

/** Reads the look from the first two, and gives it when all of them lie where that look puts them. The colour of the lines is behind the lowest one. */
function matching(order: readonly Lying[], { backdrop }: Clip, canvas: Size, layout: Exclude<SplitLayout, 'corner'>): SplitLook | null {
  const [first, second] = [order[0]!.area, order[1]!.area];
  const count = order.length;
  const beside = layout === 'columns' || (layout === 'grid' && count === 3 && !isUpright(canvas));
  const [length, from, size] = beside ? ([canvas.width, 'x', 'width'] as const) : ([canvas.height, 'y', 'height'] as const);
  const edge = Math.round(beside ? first.y * canvas.height : first.x * canvas.width);
  const rows = layout === 'grid' && count > 3;
  const gap = Math.round(rows ? (second.x - first.x - first.width) * canvas.width : (second[from] - first[from] - first[size]) * length);
  const pieces = layout === 'grid' ? 2 : count;
  const free = length - 2 * edge - (pieces - 1) * gap;
  if (gap < 0 || edge < 0 || free <= 0) return null;
  const look: SplitLook = {
    layout, share: (first[size] * length) / free, line: Math.max(0, tenths(gap / refScale(canvas))), color: backdrop.color, around: edge > 0, round: edgesOf(order[0]!.at.clip).round, corner: null, shape: 'own',
  };
  const wanted = splitAreas(look, count, canvas);
  return order.every(({ area }, i) => covers(area, wanted[i]!)) ? look : null;
}

/** Small ones over a large one. */
function smallOnes(lying: readonly Lying[], canvas: Size, room: Area): { look: SplitLook; order: Lying[] } | null {
  const [large, ...small] = lying as [Lying, ...Lying[]];
  if (large.area.width < 1 - HAIR && large.area.height < 1 - HAIR) return null;
  if (small.some(({ area }) => area.width * area.height > SMALL || area.width > 1 - HAIR || area.height > 1 - HAIR)) return null;
  const one = small[0]!;
  const [width, height] = [one.area.width * canvas.width, one.area.height * canvas.height];
  const even = small.every(({ area }) => Math.abs(shapeOf(area, canvas) - 1) < 0.02);
  const { round, line } = edgesOf(one.at.clip);
  const look: SplitLook = {
    layout: 'corner', share: Math.max(width, height) / Math.min(canvas.width, canvas.height), line, color: one.at.clip.stroke.color, around: false,
    round, corner: null, shape: !even ? 'own' : round * refScale(canvas) > 0.48 * width ? 'circle' : 'square',
  };
  const shapes = (order: readonly Lying[]) => order.map(({ area }) => shapeOf(area, canvas));
  for (const corner of SPLIT_CORNERS) {
    const down = corner.startsWith('top') ? 1 : -1;
    const order = [large, ...[...small].sort((a, b) => (a.area.y - b.area.y) * down)];
    const wanted = inCorner({ ...look, corner }, order.length, canvas, { shapes: shapes(order), room });
    if (order.every(({ area }, i) => !i || covers(area, wanted[i]!, 0.01))) return { look: { ...look, corner }, order };
  }
  return { look, order: [large, ...small] };
}

/** How pictures that are there at the same moment share the frame. They come from the lowest up. Null when they do not. */
export function readSplit(project: Whole, seq: Sequence, places: readonly ClipLocation[]): Split | null {
  if (places.length < 2 || places.length > MOST_AT_ONCE) return null;
  // The pictures out of a layered file lie where they lie in the design.
  if (places.some(({ clip }) => project.assets[clip.assetId ?? '']?.layer)) return null;
  const canvas = { width: seq.width, height: seq.height };
  const lying = places.flatMap((at): Lying[] => {
    const size = pictureSize(project, at.clip);
    return size ? [{ at, size, area: partOf(at.clip, size, canvas) }] : [];
  });
  if (lying.length < places.length || lying.every(({ area }) => area.width > 1 - HAIR && area.height > 1 - HAIR)) return null;
  if (places.some(({ clip }) => clip.transform.rotation)) return { look: null, parts: [...places] };
  const by = (first: 'x' | 'y', then: 'x' | 'y') => [...lying].sort((a, b) => (near(a.area[first], b.area[first], 0.01) ? a.area[then] - b.area[then] : a.area[first] - b.area[first]));
  const [rows, columns] = [by('y', 'x'), by('x', 'y')];
  const tries = [['stack', rows], ['columns', columns], ...(places.length > 2 ? [['grid', places.length === 3 && !isUpright(canvas) ? columns : rows] as const] : [])] as const;
  for (const [layout, order] of tries) {
    const look = matching(order, places[0]!.clip, canvas, layout);
    if (look) return { look, parts: order.map((l) => l.at) };
  }
  const small = smallOnes(lying, canvas, roomForSmall(project, seq));
  return small ? { look: small.look, parts: small.order.map((l) => l.at) } : { look: null, parts: rows.map((l) => l.at) };
}

/** Whether two clips show pieces of one recording with a small camera picture in it, which has a layout of its own. */
const isCameraAndScreen = ({ assets }: Media, seq: Sequence, places: readonly ClipLocation[]): boolean =>
  places.length === 2 && !!assets[places[0]!.clip.assetId ?? '']?.inset && bothParts(seq, places[0]!).over !== null;

/** The shots a clip shares the frame with, in the order of their parts. Null when it has the frame for itself. */
export function splitOf(project: Whole, seq: Sequence, clipId: string): Split | null {
  const clip = findClip(seq, clipId)?.clip;
  const places = clip ? seenWith(seq, clip) : [];
  return isCameraAndScreen(project, seq, places) ? null : readSplit(project, seq, places);
}

/** Pictures on several tracks that are linked and there from the same frame to the same frame, those that belong together in one list, from the lowest up. */
export function linkedPictures(seq: Sequence): ClipLocation[][] {
  const groups = new Map<string, ClipLocation[]>();
  for (const track of seq.tracks) {
    if (track.kind !== 'video') continue;
    track.clips.forEach((clip, index) => {
      if (!clip.linkId || !canShare(clip)) return;
      const key = `${clip.linkId} ${clip.start} ${clip.duration}`;
      const group = groups.get(key);
      if (group) group.push({ clip, track, index });
      else groups.set(key, [{ clip, track, index }]);
    });
  }
  return [...groups.values()].filter((places) => places.length > 1);
}

/** All of them on a timeline. */
export const splitsIn = (project: Whole, seq: Sequence): Split[] =>
  linkedPictures(seq).flatMap((places) => (isCameraAndScreen(project, seq, places) ? [] : (readSplit(project, seq, places) ?? [])));

/** The lowest line across the frame on which pictures that share it meet, counted like the position of a clip. Null when they lie in other ways. */
export function lineAcross(project: Media, places: readonly ClipLocation[], canvas: Size): number | null {
  const parts = places.flatMap(({ clip }) => {
    const size = pictureSize(project, clip);
    return size ? [partOf(clip, size, canvas)] : [];
  });
  const above = (part: Area, y: number) => part.y + part.height < y + HAIR;
  const line = parts.map((p) => p.y).sort((a, b) => b - a).find((y) => parts.some((p) => above(p, y)) && parts.every((p) => p.y > y - HAIR || above(p, y)));
  return line === undefined ? null : line - 0.5;
}

/** What the assistant reads about shots that share the frame, by the ids of their clips. */
export function sharingWords(project: Whole, seq: Sequence): Map<string, string> {
  return new Map(splitsIn(project, seq).flatMap(({ look, parts }) => parts.map(({ clip }, i) => {
    const others = parts.filter((p) => p.clip.id !== clip.id).map((p) => p.clip.id).join(' and ');
    const where = look ? `${partName(look, parts.length, i, seq)}${look.layout === 'corner' && !i ? ' them' : ''}` : 'placed by hand';
    return [clip.id, `shares the frame with ${others}, ${where}`] as const;
  })));
}

// ---------------------------------------------------------------------------------------------------------------------
// Putting them there

/** The piece of a picture that is in sight halfway through a clip, as filmed. */
function inSight(clip: Clip, size: Size, canvas: Size): Area | null {
  const layer = { clip: halfway(clip), motion: STILL, sourceTime: clip.sourceIn };
  const box = upright(croppedBox(layerBox(layer, clipSize(layer.clip, size, canvas), canvas), layer.clip.crop));
  const [left, right] = [Math.max(0, box.cx - box.width / 2), Math.min(canvas.width, box.cx + box.width / 2)];
  const [top, bottom] = [Math.max(0, box.cy - box.height / 2), Math.min(canvas.height, box.cy + box.height / 2)];
  if (right - left < 1 || bottom - top < 1) return null;
  const back = invertMap(pictureOnCanvas(layer, size, canvas));
  const [a, b] = [applyMap(back, left, top), applyMap(back, right, bottom)];
  const [x, y] = [clamp(Math.min(a[0], b[0]), 0, 1), clamp(Math.min(a[1], b[1]), 0, 1)];
  return { x, y, width: clamp(Math.max(a[0], b[0]), 0, 1) - x, height: clamp(Math.max(a[1], b[1]), 0, 1) - y };
}

/** What a clip that shares the frame shows of its picture now. */
export function aimOf(clip: Clip, size: Size, canvas: Size): Aim {
  const piece = inSight(clip, size, canvas);
  if (!piece?.width || !piece.height) return { x: 0.5, y: 0.5, zoom: 1 };
  const all = largestPiece(WHOLE, size, (piece.width * size.width) / (piece.height * size.height));
  const zoom = Math.max(1, all.width / piece.width);
  return { ...middleOf(piece), zoom: zoom < 1.005 ? 1 : zoom };
}

/** Where the largest face usually is while a clip is there. */
function faceSeen({ faces }: Asset, clip: Clip, fps: number): { x: number; y: number } | null {
  if (!faces) return null;
  const { start, end } = clipSource(clip, fps);
  const seen = clip.kind === 'image' ? faces.samples.slice(0, 1) : faces.samples.slice(Math.floor(start / faces.interval), Math.ceil(end / faces.interval) + 1);
  const found = seen.flatMap((boxes) => (boxes.length ? [boxes.reduce((a, b) => (b.h > a.h ? b : a))] : []));
  if (!found.length) return null;
  const usual = (axis: 'x' | 'y') => found.map((b) => b[axis]).sort((a, b) => a - b)[found.length >> 1]!;
  return { x: usual('x'), y: usual('y') };
}

/** What matters in a picture for a part of the frame, as far as anybody has looked: the face, then what moves, then the middle. */
export function whatMatters(project: Pick<Project, 'assets'>, seq: Sequence, clip: Clip, size: Size, part: Area, zoom = 1): Aim {
  const asset = project.assets[clip.assetId ?? ''];
  const face = asset && faceSeen(asset, clip, seq.fps);
  if (face) return { x: face.x, y: face.y + (BELOW_FACE * largestPiece(WHOLE, size, shapeOf(part, seq)).height) / zoom, zoom };
  const frame = { width: part.width * seq.width, height: part.height * seq.height, fps: seq.fps };
  const way = asset && clip.kind === 'video' ? wayOfWhatMoves(clip, asset, frame) : null;
  return { x: 0.5, y: 0.5, ...(way && { [way.axis]: 0.5 - (way.from + way.to) / 2 / coverOverflow(asset!, frame)[way.axis] }), zoom };
}

/** What a shot should show that comes to share the frame: the part somebody has chosen for it, and what matters where all of the picture was in sight. */
export function firstAim(project: Pick<Project, 'assets'>, seq: Sequence, clip: Clip, size: Size, part: Area): Aim {
  const [now, piece] = [aimOf(clip, size, seq), inSight(clip, size, seq)];
  const found = whatMatters(project, seq, clip, size, part, now.zoom);
  const chosen = (side: 'width' | 'height', axis: 'x' | 'y') => !!piece && piece[side] < CHOSEN && isMoved(clip, axis);
  return { x: chosen('width', 'x') ? now.x : found.x, y: chosen('height', 'y') ? now.y : found.y, zoom: now.zoom };
}

/** Whether somebody, or the framing that follows people, has moved a picture on this side. */
const isMoved = ({ transform, keyframes, crop }: Clip, axis: 'x' | 'y'): boolean =>
  Math.abs(transform[axis]) > 1e-4 || !!keyframes[`transform.${axis}`]?.length || (axis === 'x' ? crop.left + crop.right : crop.top + crop.bottom) > 0;

/** The piece of a picture for a part of the frame: as much as fits, or closer, around what matters. */
export function pieceFor(size: Size, canvas: Size, part: Area, { x, y, zoom }: Aim): Area {
  const all = largestPiece(WHOLE, size, shapeOf(part, canvas), { x, y });
  const [width, height] = [all.width / Math.max(1, zoom), all.height / Math.max(1, zoom)];
  return { x: clamp(x - width / 2, 0, 1 - width), y: clamp(y - height / 2, 0, 1 - height), width, height };
}

/** Lets one picture fill the frame again, around what it showed. */
export function fillFrame(clip: Clip, size: Size, canvas: Size, { x, y, zoom }: Aim = aimOf(clip, size, canvas)): void {
  const { flipX, flipY } = clip.transform;
  const room = coverOverflow(size, canvas, zoom);
  const tidy = (n: number) => Math.round(n * 1e4) / 1e4 || 0;
  for (const path of Object.keys(clip.keyframes)) if (/^(transform|crop)\./.test(path)) delete clip.keyframes[path];
  Object.assign(clip, { fit: 'cover', crop: { left: 0, right: 0, top: 0, bottom: 0 }, radius: 0, backdrop: { ...clip.backdrop, type: 'none' }, stroke: { ...clip.stroke, width: 0 } });
  clip.transform = { ...defaultTransform(), flipX, flipY, scale: tidy(zoom), x: tidy(centreOn(flipX ? 1 - x : x, room.x)), y: tidy(centreOn(flipY ? 1 - y : y, room.y)) };
}

/** A copy of a clip. Where the shots that it shares the frame with are not taken along it fills the frame. */
export function copyOf(project: Media, seq: Sequence, clip: Clip, taken: ReadonlySet<string>): Clip {
  const [copy, size, canvas] = [clone(clip), pictureSize(project, clip), { width: seq.width, height: seq.height }];
  if (clip.kind !== 'audio' && size && sharers(project, seq, clip).some((at) => !taken.has(at.clip.id)) && !standsAlone(clip, size, canvas)) fillFrame(copy, size, canvas);
  return copy;
}

/** Whether a picture has the frame for itself: it fills it, or it is shown whole in its middle. One that goes along with somebody does so on purpose. */
export function standsAlone(clip: Clip, size: Size, canvas: Size): boolean {
  const { x, y, width, height } = partOf(clip, size, canvas);
  if (x < HAIR && y < HAIR && x + width > 1 - HAIR && y + height > 1 - HAIR) return true;
  const { left, right, top, bottom } = clip.crop;
  return left + right + top + bottom === 0 && near(x + width / 2, 0.5) && near(y + height / 2, 0.5) && (near(width, 1) || near(height, 1));
}

export interface Placed {
  clip: Clip;
  size: Size;
  aim: Aim;
}

/** Puts shots into their parts of the frame, the first one first. `lowest` is the one of them that lies below the others, where the colour of the lines goes. */
export function layOutSplit(look: SplitLook, shots: readonly Placed[], areas: readonly Area[], canvas: Size, lowest: Clip): void {
  const corner = look.layout === 'corner';
  shots.forEach(({ clip, size, aim }, i) => {
    const part = areas[i]!;
    if (corner && !i) {
      if (!standsAlone(clip, size, canvas)) fillFrame(clip, size, canvas, aim);
      return;
    }
    showPiece(clip, size, canvas, { piece: pieceFor(size, canvas, part, aim), part });
    const side = (part.width * canvas.width) / refScale(canvas);
    if (corner) clip.stroke = { ...clip.stroke, color: look.color };
    setEdges(clip, { round: corner && look.shape === 'circle' ? Math.ceil(side / 2) : look.round, line: corner ? look.line : 0 });
    clip.backdrop = { ...clip.backdrop, type: !corner && clip === lowest && (look.line > 0 || look.round > 0) ? 'color' : 'none', color: look.color };
  });
}

/** The same look in a frame it was not chosen for: side by side in a wide one, above each other in any other. */
export function turnedSplit(look: SplitLook, was: Size, now: Size): SplitLook {
  if (was.width > was.height === now.width > now.height) return look;
  return { ...look, layout: look.layout === 'stack' ? 'columns' : look.layout === 'columns' ? 'stack' : look.layout };
}

/**
 * Remembers the part of the frame that a clip has among others. When it shows another file, what comes back puts that picture there. `camera`: it is
 * what another one filmed, where people are somewhere else and just as near.
 */
export function showInstead(project: Whole, seq: Sequence, clip: Clip, camera = false): () => void {
  const canvas = { width: seq.width, height: seq.height };
  const [size, split] = [pictureSize(project, clip), splitOf(project, seq, clip.id)];
  if (!size || !split || (split.look?.layout === 'corner' && split.parts[0]!.clip.id === clip.id)) return () => {};
  const [part, edges, zoom] = [partOf(clip, size, canvas), edgesOf(clip), camera ? aimOf(clip, size, canvas).zoom : 1];
  return () => {
    const now = pictureSize(project, clip);
    // Of the same shape it is another take or version, and the same part of it is meant.
    if (!now || (!camera && Math.abs(now.width * size.height - now.height * size.width) <= Math.max(now.width, now.height))) return;
    showPiece(clip, now, canvas, { piece: pieceFor(now, canvas, part, whatMatters(project, seq, clip, now, part, zoom)), part });
    setEdges(clip, edges);
  };
}

/** Lays shots out that shared a frame of another shape, as far as their clips are among these. Gives the clips it has placed. */
export function refitSplits(project: Whole, seq: Sequence, clips: readonly Clip[], was: Size): Set<string> {
  const [before, now, own] = [{ ...seq, width: was.width, height: was.height }, { width: seq.width, height: seq.height }, new Set(clips.map((c) => c.id))];
  const done = new Set<string>();
  for (const places of linkedPictures(seq)) {
    if (!places.every((at) => own.has(at.clip.id)) || isCameraAndScreen(project, before, places)) continue;
    const { look = null, parts = [] } = readSplit(project, before, places) ?? {};
    if (!look) continue;
    const turned = turnedSplit(look, was, now);
    const shots = parts.map(({ clip }) => {
      const size = pictureSize(project, clip)!;
      return { clip, size, aim: aimOf(clip, size, was), area: partOf(clip, size, was) };
    });
    const areas = splitAreas(turned, shots.length, now, { shapes: shots.map((s) => shapeOf(s.area, was)), room: roomForSmall(project, seq), now: shots.map((s) => s.area) });
    layOutSplit(turned, shots, areas, now, turned.layout === 'corner' ? shots[0]!.clip : places[0]!.clip);
    for (const { clip } of shots.slice(turned.layout === 'corner' ? 1 : 0)) done.add(clip.id);
  }
  return done;
}

const touches = ({ clip, track }: ClipLocation, side: 'start' | 'end'): boolean => track.clips.some((c) => (side === 'start' ? clipEnd(c) === clip.start : c.start === clipEnd(clip)));

/**
 * The other shots in the frame that begin with a clip, and those that end with the one it follows, as far as nothing is beside them on their own tracks.
 * They come out of nothing and go into nothing, at the moment at which the transition of the clip itself runs.
 */
export function besideCut(seq: Sequence, { clip, track }: ClipLocation): { come: ClipLocation[]; go: ClipLocation[] } {
  const previous = track.clips.find((c) => clipEnd(c) === clip.start);
  const others = (of: Clip) => seenWith(seq, of).filter((at) => at.clip.id !== of.id);
  return { come: others(clip).filter((at) => !touches(at, 'start')), go: previous ? others(previous).filter((at) => !touches(at, 'end')) : [] };
}

/** Where a transition runs so that all of a shared frame comes or goes at once: behind the cut when it comes, before it when it goes. */
export const alignFor = ({ come, go }: { come: readonly unknown[]; go: readonly unknown[] }): 'center' | 'start' | 'end' => (come.length && !go.length ? 'start' : go.length && !come.length ? 'end' : 'center');

/** Lets shots that have come to share the frame begin and end in the way in which the lowest one does. */
export function comeAndGo(seq: Sequence, group: readonly ClipLocation[], lowest: ClipLocation): void {
  const { transitionIn, transitionOut } = lowest.clip;
  const others = group.filter((at) => at.clip.id !== lowest.clip.id);
  if (transitionIn) {
    if (touches(lowest, 'start') && transitionIn.align === 'center') transitionIn.align = alignFor(besideCut(seq, lowest));
    for (const at of others) if (!touches(at, 'start')) at.clip.transitionIn = clone(transitionIn);
  }
  const next = lowest.track.clips.find((c) => c.start === clipEnd(lowest.clip));
  if (next?.transitionIn?.align === 'center') next.transitionIn.align = alignFor(besideCut(seq, { clip: next, track: lowest.track, index: 0 }));
  const out = next ? next.transitionIn : transitionOut;
  if (out) for (const at of others) if (!touches(at, 'end')) at.clip.transitionOut = clone(out);
}

/** What belongs to the place of a clip on the timeline, and not to what it shows. */
const PLACE = ['id', 'start', 'duration', 'linkId', 'groupId', 'beat', 'transitionIn', 'transitionOut'] as const;

/** Two shots that somebody has laid out by hand change their parts. Each one still shows what mattered in it, as far as its new part has room for that. */
export function changeParts(project: Whole, seq: Sequence, one: Clip, other: Clip): void {
  const canvas = { width: seq.width, height: seq.height };
  const read = (clip: Clip) => {
    const [size, { stroke, backdrop }] = [pictureSize(project, clip)!, clip];
    return { size, aim: aimOf(clip, size, canvas), part: partOf(clip, size, canvas), colors: clone({ stroke, backdrop }), edges: edgesOf(clip) };
  };
  const [a, b] = [read(one), read(other)];
  exchange(one, other);
  for (const [clip, { part, colors, edges }, { size, aim }] of [[one, a, b], [other, b, a]] as const) {
    if (part.width > 1 - HAIR && part.height > 1 - HAIR) fillFrame(clip, size, canvas, aim);
    else showPiece(clip, size, canvas, { piece: pieceFor(size, canvas, part, aim), part });
    Object.assign(clip, colors);
    setEdges(clip, edges);
  }
}

/** Lets two clips of the same length show what the other one did. So the one below stays where it is, and whatever lies over it stays with it. */
export function exchange(one: Clip, other: Clip): void {
  const [a, b] = [clone(one), clone(other)];
  // Of two parts of one recording only one is heard, and that says nothing about which part it is.
  const place = showSame(a, b) ? ([...PLACE, 'audio'] as const) : PLACE;
  for (const [clip, own, shown] of [[one, a, b], [other, b, a]] as const) {
    for (const key of Object.keys(clip) as (keyof Clip)[]) delete clip[key as 'note'];
    Object.assign(clip, shown);
    for (const key of place) {
      if (own[key] === undefined) delete clip[key as 'note'];
      else Object.assign(clip, { [key]: own[key] });
    }
  }
}

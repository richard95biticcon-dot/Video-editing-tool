/** What stands in the frame that nothing else should cover, faces first of all, and where there is room beside it. */
import { common, hides, overlap, roughBox, upright } from './boxes';
import { clipAtFrame } from './evaluate';
import type { Box, Size } from './layout';
import { STILL } from './motion';
import { pictureOnCanvas, spotOnCanvas } from './picture';
import { captionBand } from './safe';
import { exactFps } from './time';
import { clipEnd, sourceTimeAt } from './timeline';
import type { Area, Asset, Clip, FaceTrack, Project, Sequence, Track } from './types';

type Media = Pick<Project, 'assets' | 'sequences'>;

/** A face lower than this, as a part of the frame's height, belongs to somebody in the background. */
const FAR = 0.06;
/** A face is looked at from the forehead to the lips. The chin may be covered. */
const TO_THE_LIPS = 0.88;
/** What lies in front of this much of a face hides it. */
const HIDDEN = 0.6;
/** Above the forehead, hair takes up this much of what a face does, and is a little wider. */
const [HAIR, FULLER] = [0.4, 1.15];
/** Below the lips the chin takes up this much, and is a little narrower. */
const [CHIN, NARROWER] = [0.17, 0.8];

export const isLogo = ({ kind, assetId }: Clip, { assets, brand }: Pick<Project, 'assets' | 'brand'>): boolean => kind === 'image' && !!assetId && (assetId === brand.logoAssetId || assets[assetId]?.role === 'logo');

/** The clips that are there at a frame, highest first. */
const layersAt = (seq: Sequence, frame: number): { clip: Clip; track: Track }[] => seq.tracks.filter((t) => t.kind === 'video' && !t.hidden).reverse().flatMap((track) => {
  const clip = track.clips.find((c) => c.enabled && c.start <= frame && clipEnd(c) > frame);
  return clip ? [{ clip, track }] : [];
});

/** The faces somebody found around a moment of the file. One that is missing in a single picture was only not recognised. */
function sampleAt({ interval, samples }: FaceTrack, time: number): Area[] {
  const at = Math.round(time / interval);
  const found = [at, at - 1, at + 1].map((i) => samples[i]).find((s) => s?.length) ?? [];
  return found.map(({ x, y, w, h }) => ({ x, y, width: w, height: h * TO_THE_LIPS })).map((a, i) => ({ ...a, y: a.y - (found[i]!.h * (1 - TO_THE_LIPS)) / 2 }));
}

/** What a clip shows then: the picture, or the timeline inside of it with its frame, and how its places come out in the frame. */
function insideOf(project: Media, seq: Sequence, whole: Clip, frame: number, depth: number) {
  const clip = clipAtFrame(whole, frame - whole.start);
  const time = sourceTimeAt(whole, frame - whole.start, seq.fps);
  const inner = whole.kind === 'sequence' && depth < 3 ? project.sequences[whole.sequenceId ?? ''] : undefined;
  const source = inner ?? project.assets[whole.assetId ?? ''];
  const map = source && pictureOnCanvas({ clip, motion: STILL, sourceTime: time }, source, seq);
  return {
    clip, time, inner: inner && { seq: inner, frame: Math.floor(time * exactFps(inner.fps)) },
    /** From fractions of the picture to pixels of the frame. */
    place: (part: Area): Box | null => (map ? upright(spotOnCanvas(map, { ...part, turn: 0 })) : null),
  };
}

const partOf = ({ cx, cy, width, height }: Box, of: Size): Area => ({ x: cx / of.width, y: cy / of.height, width: width / of.width, height: height / of.height });

interface Head<T> {
  /** From the forehead to the lips. */
  face: T;
  /** What is above the forehead, as far as the picture shows it, and what is below the lips. */
  hair: T | null;
  chin: T | null;
}

const headOf = (face: Area): Head<Area> => ({
  face,
  hair: { x: face.x, y: face.y - ((1 + HAIR) / 2) * face.height, width: face.width * FULLER, height: face.height * HAIR },
  chin: { x: face.x, y: face.y + ((1 + CHIN) / 2) * face.height, width: face.width * NARROWER, height: face.height * CHIN },
});

/** The heads that can be seen at a frame, in pixels of the frame. `except`: clips that are taken away first, or what is to be moved would hide the face it lies on. */
function headsAt(project: Media, seq: Sequence, frame: number, except: ReadonlySet<string> = new Set(), depth = 0): Head<Box>[] {
  const frameBox: Box = { cx: seq.width / 2, cy: seq.height / 2, width: seq.width, height: seq.height, rotation: 0 };
  const [found, over]: [Head<Box>[], Box[]] = [[], []];
  for (const { clip: whole } of layersAt(seq, frame)) {
    const { clip, time, inner, place } = insideOf(project, seq, whole, frame, depth);
    const track = project.assets[whole.assetId ?? '']?.faces;
    const heads = inner
      ? headsAt(project, inner.seq, inner.frame, except, depth + 1).map(({ face, hair, chin }): Head<Area> => ({ face: partOf(face, inner.seq), hair: hair && partOf(hair, inner.seq), chin: chin && partOf(chin, inner.seq) }))
      : track ? sampleAt(track, time).map(headOf) : [];
    const own = roughBox(project, seq, clip);
    const window = own && common(upright(own), frameBox);
    if (!window) continue;
    const seen = (part: Area | null) => {
      const there = part && place(part);
      return there && common(there, window);
    };
    for (const { face, hair, chin } of heads) {
      const box = seen(face);
      const behind = (o: Box) => overlap(box!, o) * Math.min(box!.width * box!.height, o.width * o.height) > HIDDEN * box!.width * box!.height;
      if (box && box.height >= FAR * seq.height && !over.some(behind)) found.push({ face: box, hair: seen(hair), chin: seen(chin) });
    }
    if (!except.has(whole.id) && hides(clip, project.assets)) over.push(window);
  }
  return found;
}

/** The faces that can be seen at a frame, from the forehead to the lips, in pixels of the frame. */
export const facesAt = (project: Media, seq: Sequence, frame: number): Box[] => headsAt(project, seq, frame).map(({ face }) => face);

/** As much of a picture as shows something: all but the empty edges of a cut-out or the plain ground of a photo. */
export function shownPart(project: Media, seq: Sequence, clip: Clip): Box | null {
  const asset = project.assets[clip.assetId ?? ''];
  const [box, part] = [roughBox(project, seq, clip), asset?.tones?.subject];
  if (!box || !part || !asset) return box;
  const map = pictureOnCanvas({ clip, motion: STILL, sourceTime: 0 }, asset, seq);
  return common(upright(spotOnCanvas(map, { x: part.x + part.width / 2, y: part.y + part.height / 2, width: part.width, height: part.height, turn: 0 })), upright(box));
}

/** The photo that fills the frame behind everything else then, if there is one. */
export function photoBehind(project: Media, seq: Sequence, frame: number): { clip: Clip; asset: Asset } | null {
  const all: Box = { cx: seq.width / 2, cy: seq.height / 2, width: seq.width, height: seq.height, rotation: 0 };
  const back = layersAt(seq, frame).find(({ clip }) => {
    const box = hides(clip, project.assets) ? roughBox(project, seq, clip) : null;
    return !!box && box.width * box.height > 0.97 * all.width * all.height && overlap(box, all) > 0.97;
  })?.clip;
  const asset = back?.kind === 'image' ? project.assets[back.assetId ?? ''] : undefined;
  return back && asset ? { clip: clipAtFrame(back, frame - back.start), asset } : null;
}

export type Kind = 'face' | 'hair' | 'chin' | 'product' | 'logo' | 'words' | 'captions';
/** What nothing should lie on. Hair and a chin are no fault, there are only better places. */
export const SEEN: readonly Kind[] = ['face', 'product', 'logo', 'words', 'captions'];
export interface InFrame {
  what: Kind;
  box: Box;
  /** Faces are part of a clip and have none of their own. */
  clip?: Clip;
}

/** How much it matters that something can be seen. */
const WORTH: Record<Kind, number> = { face: 1, words: 1, captions: 1, logo: 0.8, product: 0.6, hair: 0.1, chin: 0.1 };
/** A picture that fills more of the frame than this is the shot itself. */
const SHOT = 0.6;

/** The product and the logo as far as they are pictures of their own, captions and other words, at a frame. */
function piecesAt(project: Pick<Project, 'assets' | 'sequences' | 'brand' | 'ad'>, seq: Sequence, frame: number, except: ReadonlySet<string>, depth = 0): InFrame[] {
  return layersAt(seq, frame).flatMap(({ clip: whole, track }): InFrame[] => {
    if (except.has(whole.id)) return [];
    if (whole.caption) return track.captionStyle ? [{ what: 'captions', box: captionBand({ ...track.captionStyle, ...whole.caption.style }, seq), clip: whole }] : [];
    const { clip, inner, place } = insideOf(project, seq, whole, frame, depth);
    if (clip.text || clip.card) {
      const box = roughBox(project, seq, clip);
      return box ? [{ what: 'words', box: upright(box), clip: whole }] : [];
    }
    if (inner) return piecesAt(project, inner.seq, inner.frame, except, depth + 1).flatMap(({ what, box }) => {
      const there = place(partOf(box, inner.seq));
      return there ? [{ what, box: there, clip: whole }] : [];
    });
    const asset = project.assets[clip.assetId ?? ''];
    if (clip.kind !== 'image' || !asset) return [];
    const what = isLogo(clip, project) ? 'logo' : asset.role === 'product' || asset.role === 'cutout' || project.ad.product.imageAssetIds.includes(asset.id) ? 'product' : null;
    const box = what && shownPart(project, seq, clip);
    return box && (what === 'logo' || asset.tones?.subject || box.width * box.height < SHOT * seq.width * seq.height) ? [{ what: what!, box: upright(box), clip: whole }] : [];
  });
}

/** What should stay visible at a frame. */
export function thingsAt(project: Pick<Project, 'assets' | 'sequences' | 'brand' | 'ad'>, seq: Sequence, frame: number, { kinds = SEEN, except = new Set() }: { kinds?: readonly Kind[]; except?: ReadonlySet<string> } = {}): InFrame[] {
  const heads = headsAt(project, seq, frame, except).flatMap((head) => (['face', 'hair', 'chin'] as const).flatMap((what): InFrame[] => (head[what] ? [{ what, box: head[what] }] : [])));
  return [...heads, ...piecesAt(project, seq, frame, except)].filter((t) => kinds.includes(t.what));
}

export interface Moment {
  things: readonly InFrame[];
  /** What is to be placed is this large then. */
  size: Size;
  /** For how long. */
  weight: number;
  /** How much a box hides of what the picture behind everything shows, from 0. */
  hides?: ((box: Box) => number) | undefined;
}

/** How much a step away from the wish has to be worth: moved by the whole height of the frame, it is as bad as covering a face for this much of the time. */
export const AWAY = 0.3;
/** What is placed keeps at least this far from everything else, as a part of the frame's height. */
export const AIR = 0.008;
/** The frame is tried in this many steps from top to bottom. */
const STEPS = 200;

/** Of all the time there is, how much is spent on top of something, 0 to 1. */
export function covering(moments: readonly Moment[], cx: number, cy: number): number {
  const all = moments.reduce((sum, m) => sum + m.weight, 0);
  const bad = ({ things, size, hides: hidden }: Moment) => {
    const box: Box = { cx, cy, ...size, rotation: 0 };
    return Math.min(1, things.reduce((sum, thing) => sum + WORTH[thing.what] * overlap(thing.box, box), hidden?.(box) ?? 0));
  };
  return all ? moments.reduce((sum, m) => sum + m.weight * bad(m), 0) / all : 0;
}

/** The height at which something covers as little as possible for as short as possible. The wish wins where nothing is in the way. Pixels of the frame. */
export function freeHeight(moments: readonly Moment[], { wish, from, to, cx }: { wish: number; from: number; to: number; cx: number }, frame: Size): number {
  if (!moments.some((m) => m.things.length || m.hides)) return wish;
  const step = frame.height / STEPS;
  const tried = [wish, ...Array.from({ length: Math.max(1, Math.floor((to - from) / step) + 1) }, (_, i) => from + i * step), to];
  const cost = (cy: number) => covering(moments, cx, cy) + (AWAY * Math.abs(cy - wish)) / frame.height;
  return tried.reduce((best, cy) => (cy >= from - 0.5 && cy <= to + 0.5 && cost(cy) < cost(best) - 1e-6 ? cy : best), wish);
}

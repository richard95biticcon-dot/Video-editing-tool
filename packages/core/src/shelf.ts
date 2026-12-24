/**
 * The shelf: what a person has set up once and wants to have in the next project as well. Here is what such a thing consists of and how it
 * is taken out of a project. Where it is kept is up to the server (api.ts); putting it to use goes through the ordinary edits.
 */
import type { SavedMacro } from './again';
import { cardPictures } from './cards';
import { neutralGrade } from './defaults';
import { forgetRemarks } from './notes';
import { coverOverflow } from './reframe';
import { sameName } from './speakers';
import { exactFps, framesToSeconds } from './time';
import { allClips, clipEnd, sequenceDuration, withPartners } from './timeline';
import type { Asset, BrandKit, CaptionStyle, CardContent, Clip, ColorGrade, Ease, Effect, MotionRef, Product, Project, ProjectKind, Sequence, TextStyle } from './types';
import { clone } from './util';

/** In seconds, because the next project may run at another frame rate. */
export interface SavedMotion {
  id: string;
  seconds: number;
  strength: number;
}

/** A title without its place in time. */
export interface SavedTitle {
  /** What it said, as an example. */
  text: string;
  x: number;
  y: number;
  width: number;
  /** Absent when it is as large as its style says and stands straight. */
  scale?: number;
  rotation?: number;
  style: TextStyle;
  in?: SavedMotion;
  out?: SavedMotion;
  loop?: SavedMotion;
}

export interface SavedEffect {
  type: string;
  enabled: boolean;
  params: Effect['params'];
  /** Animated settings: seconds from the start of the clip. */
  keys?: Record<string, { t: number; v: number; ease: Ease }[]>;
}

/** Clips with everything about them, in the form in which clips are copied and pasted. */
export interface SavedPiece {
  /** Holds only these clips, and starts with the first of them. */
  from: Sequence;
  /** The sequences that are nested in it, by id. */
  sequences: Record<string, Sequence>;
}

export interface ShelfContents {
  caption: CaptionStyle;
  title: SavedTitle;
  look: ColorGrade;
  effects: SavedEffect[];
  piece: SavedPiece;
  brand: BrandKit;
  product: Product;
  /** Several edits, for any clip. */
  macro: SavedMacro;
  template: Project;
}

export type ShelfKind = keyof ShelfContents;

const motionOf = (motion: MotionRef | undefined, fps: number): SavedMotion | undefined => motion && { id: motion.id, seconds: framesToSeconds(motion.duration, fps), strength: motion.strength };

export function titleOf(clip: Clip, fps: number): SavedTitle | null {
  if (!clip.text) return null;
  const [start, end, loop] = [clip.motionIn, clip.motionOut, clip.motionLoop].map((motion) => motionOf(motion, fps));
  const { x, y, scale, rotation } = clip.transform;
  const { follows: _style, ...text } = clone(clip.text);
  return { ...text, x, y, ...(scale !== 1 ? { scale } : {}), ...(rotation ? { rotation } : {}), ...(start ? { in: start } : {}), ...(end ? { out: end } : {}), ...(loop ? { loop } : {}) };
}

export function effectsOf(clip: Pick<Clip, 'effects' | 'keyframes'>, fps: number): SavedEffect[] {
  return clip.effects.map(({ id, type, enabled, params }) => {
    const path = `effects.${id}.`;
    const animated = Object.entries(clip.keyframes).filter(([key, keys]) => key.startsWith(path) && keys.length);
    const keys = Object.fromEntries(animated.map(([key, list]) => [key.slice(path.length), list.map(({ t, v, ease }) => ({ t: framesToSeconds(t, fps), v, ease }))]));
    return { type, enabled, params: { ...params }, ...(animated.length ? { keys } : {}) };
  });
}

/** False when a grade would change nothing. */
export const isGraded = (grade: ColorGrade): boolean => {
  const { enabled: _on, lutMix: _mix, ...neutral } = neutralGrade();
  return !!grade.keep?.length || Object.entries(neutral).some(([key, value]) => JSON.stringify(grade[key as keyof ColorGrade]) !== JSON.stringify(value));
};

/** What is being sold, with everything that is known about it. A picture whose file is gone must not stand in the way of the rest. */
export function productOf({ ad: { product }, assets }: Pick<Project, 'ad' | 'assets'>): Product {
  const here = (id: string): boolean => Object.hasOwn(assets, id) && assets[id]!.status !== 'offline' && assets[id]!.status !== 'error';
  return { ...clone(product), imageAssetIds: product.imageAssetIds.filter(here) };
}

/** Every sequence that is nested in this one, also inside others. */
export function nestedIn(project: Project, seq: Sequence, found: Record<string, Sequence> = {}): Record<string, Sequence> {
  for (const { clip } of allClips(seq)) {
    const inner = clip.sequenceId ? project.sequences[clip.sequenceId] : undefined;
    if (!inner || found[inner.id]) continue;
    found[inner.id] = clone(inner);
    nestedIn(project, inner, found);
  }
  return found;
}

/** Takes clips, and what is linked or grouped with them, out of a sequence as a piece that can stand on its own. Null when there are none. */
export function pieceOf(project: Project, seq: Sequence, clipIds: Iterable<string>): SavedPiece | null {
  const chosen = withPartners(seq, clipIds);
  const { variant: _variant, posts: _posts, episode: _episode, placement: _placement, madeFrom: _madeFrom, row: _row, closedUp: _closedUp, cover: _cover, ...rest } = seq;
  const from = clone<Sequence>({ ...rest, markers: [], inPoint: null, outPoint: null, tracks: seq.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => chosen.has(c.id)) })).filter((t) => t.clips.length) });
  if (!from.tracks.length) return null;
  const sequences = nestedIn(project, from);
  const start = Math.min(...allClips(from).map(({ clip }) => clip.start));
  for (const { clip, track } of allClips(from)) {
    clip.start -= start;
    // In the next project the captions around it look different, and these should still look the way they were saved.
    if (clip.caption && track.captionStyle) clip.caption.style = { ...track.captionStyle, ...clip.caption.style };
  }
  const all = [from, ...Object.values(sequences)];
  const kept = new Set(all.flatMap(allClips).flatMap(({ clip }) => clip.assetId ?? []));
  for (const { clip } of all.flatMap(allClips)) {
    delete clip.pendingJobId;
    // The one that was chosen comes along, without the files of the others.
    delete clip.takes;
    // The style belongs to this project. Its look is on the title already.
    delete clip.text?.follows;
    // The words were heard in a file that does not come along.
    for (const word of clip.caption?.words ?? []) if (word.ref && !kept.has(heardIn(word.ref))) delete word.ref;
  }
  return { from, sequences };
}

/** The file a caption's word was heard in. */
export const heardIn = (ref: string): string => ref.slice(0, ref.lastIndexOf(':'));

/** The media something needs: files it names by id, and the files of the fonts it names. It looks everywhere, so that a new kind of clip needs no change here. */
export function mediaIn(content: unknown, assets: Readonly<Record<string, Asset>>): string[] {
  const found = new Set<string>();
  const families = new Map<string, string[]>();
  for (const { id, font } of Object.values(assets)) if (font) families.set(font.family, [...(families.get(font.family) ?? []), id]);
  const visit = (value: unknown, key: string): void => {
    if (typeof value === 'string') {
      if (Object.hasOwn(assets, value)) found.add(value);
      else if (/font$/i.test(key)) for (const id of families.get(value) ?? []) found.add(id);
    } else if (value && typeof value === 'object') for (const [name, item] of Object.entries(value)) visit(item, Array.isArray(value) ? key : name);
  };
  visit(content, '');
  return [...found];
}

/** Neutral on purpose: violet is for what the AI is making. */
const SLOT = '#2b2e33';

/**
 * A project to start others from. Media that is not kept leaves empty places for pictures, which keep their length, position, look and
 * movement. Sounds and the captions of what was said go, because the next video says something else.
 */
export function templateOf(project: Project, keeps: (asset: Asset) => boolean): Project {
  const copy = clone(project);
  const { brand, ad, clip: clips } = copy;
  const setUp = (asset: Asset): boolean => asset.kind === 'font' || asset.kind === 'lut' || asset.id === brand.logoAssetId || asset.id === brand.show?.artAssetId || asset.id === clips.recipe.backdropAssetId || asset.id === clips.recipe.musicAssetId;
  copy.assets = Object.fromEntries(Object.entries(copy.assets).filter(([, asset]) => setUp(asset) || keeps(asset)));
  const has = (id: string | null | undefined): boolean => !!id && Object.hasOwn(copy.assets, id);
  const kept = (id: string | null): string | null => (has(id) ? id : null);
  /** The same shot in several places, or in several versions of an ad, stays recognisable as the same. */
  const slots = new Map<string, number>();
  const stays = (clip: Clip): boolean => {
    if (clip.caption) return !clip.caption.words.some((word) => word.ref && !has(heardIn(word.ref)));
    return clip.kind !== 'audio' || has(clip.assetId);
  };
  delete copy.pages;
  delete copy.log;
  for (const seq of Object.values(copy.sequences)) {
    forgetRemarks(seq);
    for (const track of seq.tracks) track.clips = track.clips.filter(stays);
    for (const { clip } of allClips(seq)) {
      delete clip.pendingJobId;
      delete clip.takes;
      if (clip.card) clearCard(clip.card, has);
      const { assetId } = clip;
      if (!assetId || has(assetId)) continue;
      if (!slots.has(assetId)) slots.set(assetId, slots.size + 1);
      if (onlyFramed(clip, project.assets[assetId], seq)) centre(clip);
      delete clip.assetId;
      delete clip.linkId;
      delete clip.steady;
      Object.assign(clip, { name: `Your picture ${slots.get(assetId)}`, fill: SLOT, sourceIn: 0, reversed: false, origin: 'human' });
    }
  }
  copy.fixes = Object.fromEntries(Object.entries(copy.fixes).filter(([ref]) => has(heardIn(ref))));
  if (copy.voices) copy.voices = Object.fromEntries(Object.entries(copy.voices).filter(([id]) => has(id)));
  if (copy.pauses) copy.pauses = Object.fromEntries(Object.entries(copy.pauses).filter(([id]) => has(id)));
  if (copy.knownFaces) copy.knownFaces = Object.fromEntries(Object.entries(copy.knownFaces).filter(([id]) => has(id)));
  if (copy.bleep) copy.bleep.words = copy.bleep.words.filter((word) => has(word.assetId));
  if (copy.paper) copy.paper = copy.paper.filter((line) => has(line.assetId)).map(({ over, ...line }) => ({ ...line, ...(has(over) ? { over: over! } : {}) }));
  ad.musicAssetId = kept(ad.musicAssetId);
  ad.product.imageAssetIds = ad.product.imageAssetIds.filter(has);
  for (const idea of [...ad.hooks, ...ad.scripts.flatMap((s) => s.beats)]) Object.assign(idea, { assetId: kept(idea.assetId), voAssetId: kept(idea.voAssetId), jobId: null, ...(has(idea.assetId) ? {} : { sourceIn: 0 }) });
  clips.candidates = clips.candidates.filter((c) => has(c.assetId));
  if (clips.sourceAssetId && !has(clips.sourceAssetId)) Object.assign(clips, { sourceAssetId: null, step: 'source' });
  return copy;
}

/**
 * Whether the place of a picture only says which part of it fills the frame, for example because the frame follows somebody. That means
 * nothing for other footage, and could push it out of the frame. Any other place is part of the layout.
 */
function onlyFramed(clip: Clip, asset: Asset | undefined, seq: Sequence): boolean {
  if (clip.fit !== 'cover' || !asset?.width || !asset.height || Object.values(clip.crop).some(Boolean)) return false;
  const values = (path: 'x' | 'y' | 'scale') => [clip.transform[path], ...(clip.keyframes[`transform.${path}`] ?? []).map((key) => key.v)];
  const room = coverOverflow(asset, seq, Math.min(...values('scale')));
  return (['x', 'y'] as const).every((axis) => values(axis).every((v) => Math.abs(v) <= Math.max(0, (room[axis] - 1) / 2) + 0.005));
}

function centre(clip: Clip): void {
  for (const axis of ['x', 'y'] as const) {
    clip.transform[axis] = 0;
    delete clip.keyframes[`transform.${axis}`];
  }
}

/** A clip that waits for its media: what a template leaves of a shot, or of something that could not be made. */
export const isEmptyPlace = (clip: Clip): boolean => (clip.kind === 'video' || clip.kind === 'image' || clip.kind === 'audio') && !clip.assetId;

/** What is written on a card stays; a picture on it that does not come along goes. */
function clearCard(card: CardContent, has: (id: string) => boolean): void {
  const gone = new Set<unknown>(cardPictures(card).filter((id) => !has(id)));
  for (const key of Object.keys(card.fields)) if (gone.has(card.fields[key])) card.fields[key] = null;
}

/** "Usual captions", then "Usual captions 2". Two things whose names differ only in capitals could not be told apart. */
export function ownName(name: string, taken: readonly { name: string }[]): string {
  let own = name;
  for (let n = 2; taken.some((t) => sameName(t.name, own)); n++) own = `${name} ${n}`;
  return own;
}

/** What is said about a piece or a template without opening it. */
export interface ShelfFacts {
  seconds: number;
  width: number;
  height: number;
  clips: number;
  /** Shots that are still to be put in. */
  places?: number;
  /** Of a template. */
  project?: ProjectKind;
}

export function factsOf(seq: Sequence, project?: ProjectKind): ShelfFacts {
  const clips = allClips(seq).map(({ clip }) => clip);
  const places = new Set(clips.filter(isEmptyPlace).map((clip) => clip.name)).size;
  return { seconds: Math.round((sequenceDuration(seq) / exactFps(seq.fps)) * 10) / 10, width: seq.width, height: seq.height, clips: clips.length, ...(places ? { places } : {}), ...(project ? { project } : {}) };
}

/** A frame that shows what a sequence is about: the one with the most in it once everything has come in. */
export function tellingFrame(seq: Sequence): number {
  const clips = seq.tracks.filter((t) => t.kind === 'video' && !t.hidden).flatMap((t) => t.clips.filter((c) => c.enabled && c.kind !== 'adjustment'));
  const settled = (c: Clip) => c.start + Math.min(c.duration - 1, c.motionIn?.duration ?? 0);
  const seen = (frame: number) => clips.filter((c) => settled(c) <= frame && clipEnd(c) > frame).length;
  let best = { frame: 0, count: 0 };
  for (const frame of clips.flatMap((c) => [Math.max(settled(c), c.start + Math.floor(c.duration / 2)), settled(c)])) {
    const count = seen(frame);
    if (count > best.count) best = { frame, count };
  }
  return best.frame;
}

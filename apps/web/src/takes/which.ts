/** Which takes stand next to each other, which part of them, how large, and what happens with the one that is kept. */
import { alternatesOf, clipsShowing, clockTime, exactFps, findClip, goesOnAt, isPictured, secondsIn, sourceSpan, takesOf, type Asset, type Clip, type Sequence, type Transcript } from '@cutroom/core';
import { allOf, clock, money, plural } from '../lib/format';

type Files = Readonly<Record<string, Asset>>;

export const LEAST = 2;
export const MOST = 4;

/** Whether something can be put next to others now. */
export const canStand = (asset: Asset | undefined): asset is Asset => !!asset && isPictured(asset) && asset.status === 'ready';

const byAge = (a: Asset, b: Asset): number => a.createdAt - b.createdAt;

/** The files that stay with a clip as its takes, from the one it shows on. */
export function filesOf(assets: Files, clip: Clip): Asset[] {
  const files = takesOf(clip, assets).map((take) => assets[take.assetId]!);
  const now = Math.max(0, files.findIndex((a) => a.id === clip.assetId));
  return [...files.slice(now), ...files.slice(0, now)];
}

/** This one, those that stay with its clip, and what else the library has of the shot. */
export const versionsOf = (assets: Files, asset: Asset, clip?: Clip): Asset[] => [...new Set([asset, ...(clip ? filesOf(assets, clip) : []), ...alternatesOf(assets, asset)])];

/** What to begin with, in the order in which they were made. */
export const firstOf = (assets: Files, asset: Asset, clip?: Clip): Asset[] => versionsOf(assets, asset, clip).slice(0, MOST).sort(byAge);

/** Other takes of what is compared that are not there yet. */
export function moreOf(assets: Files, takes: readonly Asset[], clip?: Clip): Asset[] {
  const found = new Map([...(clip ? filesOf(assets, clip) : []), ...takes.flatMap((take) => alternatesOf(assets, take))].map((a) => [a.id, a]));
  for (const { id } of takes) found.delete(id);
  return [...found.values()];
}

// ---------------------------------------------------------------------------------------------------------------------
// What happens with the one that is kept

/** Something outside of the timeline that shows one of them, such as a card in the Ads studio. */
export interface Place {
  /** As in "the card". */
  name: string;
  assetId: string;
  put: (take: Asset) => void;
}

/** Without clips and without a place it becomes the favourite. */
export interface Goal {
  id: string;
  label: string;
  about: string;
  clipIds: string[];
  place?: Place;
}

const FAVORITE: Goal = { id: 'favorite', label: 'Becomes the favourite', about: 'Marks it in the library. Nothing else changes.', clipIds: [] };

/** What is likely meant comes first: the clip or the place that was asked about, or clips that show one of these takes. */
export function goalsFor(seq: Sequence, assets: Files, takes: readonly Asset[], clipId: string | null, place?: Place): Goal[] {
  const nameOf = (clip: Clip): string => assets[clip.assetId ?? '']?.name ?? clip.name;
  const one = (clip: Clip): Goal => ({ id: clip.id, label: `Goes into the clip at ${clockTime(clip.start / exactFps(seq.fps))}`, about: `In place of "${nameOf(clip)}".`, clipIds: [clip.id] });
  const all = (clips: Clip[]): Goal => ({ id: `all ${clips[0]!.assetId}`, label: `Goes into ${allOf(clips.length)} clips`, about: `Every one on this timeline that shows "${nameOf(clips[0]!)}".`, clipIds: clips.map((c) => c.id) });
  const showing = (files: readonly Asset[]): Clip[] => clipsShowing(seq, new Set(files.map((a) => a.id)));

  if (place) return [{ id: 'place', label: `Goes onto ${place.name}`, about: `In place of "${assets[place.assetId]?.name ?? 'what is there'}".`, clipIds: [], place }, ...goalsFor(seq, assets, takes, clipId)];
  const own = clipId ? findClip(seq, clipId)?.clip : undefined;
  if (own) {
    const same = own.assetId ? clipsShowing(seq, new Set([own.assetId])) : [];
    return [one(own), ...(same.length > 1 ? [all(same)] : []), FAVORITE];
  }
  const groups = (clips: Clip[]): Goal[] => [...new Set(clips.map((c) => c.assetId))].map((id) => clips.filter((c) => c.assetId === id)).map((same) => (same.length > 1 ? all(same) : one(same[0]!)));
  return [...groups(showing(takes)), FAVORITE, ...groups(showing(moreOf(assets, takes)))];
}

// ---------------------------------------------------------------------------------------------------------------------
// Which part of each

export interface Part {
  /** Seconds in the file. */
  from: number;
  length: number;
}

const whole = (asset: Asset): Part => ({ from: 0, length: asset.duration });

/** What the clip would show of each take. */
export function partsIn(clip: Clip, takes: readonly Asset[], assets: Files, fps: number, transcripts: Readonly<Record<string, Transcript | undefined>>): Map<string, Part> {
  const span = sourceSpan(clip, fps);
  return new Map(takes.map((take) => {
    const from = take.id === clip.assetId ? clip.sourceIn : Math.max(0, Math.min(goesOnAt(clip, take, assets, fps, transcripts), secondsIn(take) - span));
    return [take.id, { from, length: Math.min(span, take.duration - from) }];
  }));
}

export const wholeOf = (takes: readonly Asset[]): Map<string, Part> => new Map(takes.map((take) => [take.id, whole(take)]));

/** Whether a clip leaves out enough of the takes that it makes a difference which of the two is played. */
export const leavesOut = (parts: ReadonlyMap<string, Part>, takes: readonly Asset[]): boolean => takes.some((take) => take.duration - (parts.get(take.id)?.length ?? 0) > 0.25);

// ---------------------------------------------------------------------------------------------------------------------
// How large

export interface Layout {
  columns: number;
  /** The words stand beside the picture and not below it. */
  beside: boolean;
  sizes: { width: number; height: number }[];
}

export const GAP = 16;
/** What the words need: height below a picture, width beside it. */
export const FOOT = 98;
export const SIDE = 176;

/** The arrangement in which the pictures are largest. `shapes` are width by height. */
export function arrange(shapes: readonly number[], room: { width: number; height: number }): Layout {
  if (!shapes.length) return { columns: 1, beside: false, sizes: [] };
  const layouts = shapes.flatMap((_, i) => [false, true].map((beside): Layout => {
    const columns = i + 1;
    const rows = Math.ceil(shapes.length / columns);
    const width = (room.width - GAP * (columns - 1)) / columns - (beside ? SIDE + GAP : 0);
    const height = (room.height - GAP * (rows - 1)) / rows - (beside ? 0 : FOOT);
    const fit = (shape: number) => {
      const w = Math.max(1, Math.min(width, height * shape));
      return { width: Math.floor(w), height: Math.floor(w / shape) };
    };
    return { columns, beside, sizes: shapes.map(fit) };
  }));
  const area = ({ sizes }: Layout): number => sizes.reduce((sum, s) => sum + s.width * s.height, 0);
  // Buttons and a name need some width as well.
  const roomy = layouts.filter(({ columns, beside }) => beside || (room.width - GAP * (columns - 1)) / columns >= SIDE);
  return (roomy.length ? roomy : layouts).reduce((best, next) => (area(next) > area(best) * 1.02 ? next : best));
}

// ---------------------------------------------------------------------------------------------------------------------
// In words

export const factsOf = (asset: Asset, model: string | undefined): string =>
  [model, asset.duration > 0 && clock(asset.duration), asset.width > 0 && `${asset.width} × ${asset.height}`, asset.ai?.costUsd ? money(asset.ai.costUsd) : null].filter(Boolean).join(' · ');

/** What the message says after one was kept. */
export function keptWords(take: Asset, goal: Goal, others: readonly Asset[]): { text: string; detail: string } {
  const { clipIds, place } = goal;
  if (place) return { text: `"${take.name}" is on ${place.name} now.`, detail: 'The other takes stay in your library.' };
  if (clipIds.length) return { text: `"${take.name}" is in ${clipIds.length > 1 ? plural(clipIds.length, 'clip') : 'the clip'} now.`, detail: `The other takes stay with ${clipIds.length > 1 ? 'them' : 'it'}.` };
  const former = others.filter((a) => a.favorite);
  return { text: `"${take.name}" is a favourite now.`, detail: former.length ? `${former.map((a) => `"${a.name}"`).join(' and ')} no longer ${former.length > 1 ? 'are' : 'is'}.` : 'The other takes stay in your library.' };
}

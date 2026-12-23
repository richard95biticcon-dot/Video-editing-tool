/**
 * Colour by numbers: evens out a shot, gives it the colours of another one, and says what a frame measures. Worked out in
 * this browser, free and without a key. What comes of it are ordinary colour settings. Buttons and the copilot both use this.
 */
import { clipSource, look, neutralGrade, overFootage, resolveGrade, type Asset, type Clip, type ColorGrade, type Still } from '@cutroom/core';
import { balanced, matched, measureColors, renderPixels, type Colors, type Measured } from '@cutroom/engine';
import { tableOf } from '../editor/panels/effects/tables';
import { ApiFailure, mediaUrl } from '../lib/api';
import { getProject, getSequence, run, type RunOptions } from '../state/project';
import { pixelsOf } from './frames';
import { changedWords, colorsIn, numbersOf } from './numbers';
import { footage } from './seeing';

type Extra = { run?: RunOptions; signal?: AbortSignal };

type Shown = { clipId: string } | { assetId: string };
/** What to look like: another clip as it is graded now, something from the library, or what was measured before. */
export type Reference = Shown | { colours: Measured };

export interface Recolored {
  clipId: string;
  /** What changed, for people: "0.6 stops brighter, warmer". Empty when it was right already. */
  words: string;
  grade: ColorGrade;
}

/** Moments that are enough to know a shot. */
const MOMENTS = 5;
const WIDTH = 160;
/** Fewer numbers than this, three for each colour, say nothing about a picture. */
const LEAST = 300;

const spread = ({ start, end }: { start: number; end: number }): number[] => Array.from({ length: MOMENTS }, (_, i) => start + ((end - start) * (i + 0.5)) / MOMENTS);

async function colorsOf(asset: Asset, times: readonly number[], shown: Partial<Clip>, signal?: AbortSignal): Promise<Colors> {
  const colors = colorsIn(await pixelsOf(asset, times, { width: WIDTH, shown, signal }));
  if (colors.length < LEAST) throw new ApiFailure('nothing_there', `Hardly anything shows of "${asset.name}", so its colours cannot be measured.`, 'Undo its crop or its key, or choose something else.', 422);
  return colors;
}

const momentsOf = (clip: Clip): number[] => (clip.kind === 'image' ? [0] : spread(clipSource(clip, getSequence().fps)));
const asDrawn = ({ crop, key }: Clip, color: ColorGrade): Partial<Clip> => ({ crop, key, color });

function set(clip: Clip, fields: Partial<ColorGrade>, how: RunOptions): Recolored | null {
  const grade = { ...clip.color, ...fields, enabled: true };
  const alike = clip.color.enabled && Object.entries(fields).every(([dial, v]) => Math.abs((v as number) - (clip.color[dial as keyof ColorGrade] as number)) < 0.03);
  if (alike) return { clipId: clip.id, words: '', grade: clip.color };
  const words = changedWords(clip.color, grade) || 'a little different';
  return run('set_color', { clipIds: [clip.id], enabled: true, ...fields }, how) && { clipId: clip.id, words, grade };
}

/** White balance, exposure, white and black point of every clip from its own picture. Null when an edit was refused. */
export async function balance(clipIds: string[], { run: how, signal }: Extra = {}): Promise<Recolored[] | null> {
  const group: RunOptions = how ?? { group: `balance ${Date.now()}`, groupTitle: 'Balance the colours' };
  const done: Recolored[] = [];
  for (const id of clipIds) {
    const { clip, asset } = footage(id);
    const result = set(clip, balanced(await colorsOf(asset, momentsOf(clip), asDrawn(clip, neutralGrade()), signal)), group);
    if (!result) return null;
    done.push(result);
  }
  return done;
}

/** Gives clips the brightness, contrast and colour of a reference. Their looks, curves and wheels stay and are counted in. */
export async function match(clipIds: string[], to: Reference, { run: how, signal }: Extra = {}): Promise<Recolored[] | null> {
  const group: RunOptions = how ?? { group: `match ${Date.now()}`, groupTitle: 'Match the colours' };
  const wanted = 'colours' in to ? to.colours : (keptColors(to) ?? measureColors(await referenceColors(to, signal)));
  const done: Recolored[] = [];
  for (const id of clipIds) {
    const { clip, asset } = footage(id);
    const own = clip.color.lut && !look(clip.color.lut) ? getProject().assets[clip.color.lut] : undefined;
    const { exposure, contrast, highlights, shadows, whites, blacks, temperature, tint, saturation } =
      matched(await colorsOf(asset, momentsOf(clip), asDrawn(clip, neutralGrade()), signal), wanted, clip.color, resolveGrade, own ? await tableOf(own) : null);
    const result = set(clip, { exposure, contrast, highlights, shadows, whites, blacks, temperature, tint, saturation }, group);
    if (!result) return null;
    done.push(result);
  }
  return done;
}

/** A still knows what its footage measured. In its picture the titles would count too. */
const keptColors = (to: Shown): Still['colors'] => ('assetId' in to ? getProject().assets[to.assetId]?.still?.colors : undefined);

/** What the footage at a frame of the open sequence measures, without the titles over it. Nothing when hardly any of it shows. */
export async function footageColors(frame: number): Promise<Still['colors']> {
  const project = getProject();
  const [image] = await renderPixels({ project, sequenceId: getSequence().id, mediaUrl, width: WIDTH, frames: [frame], transparent: true, without: overFootage(project) });
  const colors = colorsIn([image!]);
  return colors.length < LEAST ? undefined : measureColors(colors);
}

async function referenceColors(to: Shown, signal?: AbortSignal): Promise<Colors> {
  if ('clipId' in to) {
    const { clip, asset } = footage(to.clipId);
    return colorsOf(asset, momentsOf(clip), asDrawn(clip, clip.color), signal);
  }
  const asset = getProject().assets[to.assetId];
  if (!asset || (asset.kind !== 'video' && asset.kind !== 'image')) throw new ApiFailure('kind', 'Colours can only be taken from a video or a picture.', undefined, 422);
  return colorsOf(asset, asset.kind === 'image' ? [0] : spread({ start: 0, end: asset.duration }), {}, signal);
}

/** What moments of a file measure, in words, and frames of the open sequence as they will be exported. */
export const fileNumbers = async (asset: Asset, times: readonly number[], signal?: AbortSignal): Promise<string[]> => (await pixelsOf(asset, times, { width: WIDTH, signal })).map(numbersOf);
export async function frameNumbers(frames: number[], signal?: AbortSignal): Promise<string[]> {
  const images = await renderPixels({ project: getProject(), sequenceId: getSequence().id, mediaUrl, width: WIDTH, frames, transparent: true, ...(signal ? { signal } : {}) });
  return images.map(numbersOf);
}

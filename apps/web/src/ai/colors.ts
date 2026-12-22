/**
 * Colour by numbers: evens out a shot, gives it the colours of another one, and says what a frame measures. Worked out in
 * this browser, free and without a key. What comes of it are ordinary colour settings. Buttons and the copilot both use this.
 */
import { clipSource, look, makeClip, makeProject, makeSequence, makeTrack, neutralGrade, resolveGrade, type Asset, type Clip, type ColorGrade } from '@cutroom/core';
import { balanced, matched, measureColors, renderPixels, type Colors } from '@cutroom/engine';
import { tableOf } from '../editor/panels/effects/tables';
import { ApiFailure, mediaUrl } from '../lib/api';
import { getProject, getSequence, run, type RunOptions } from '../state/project';
import { footage } from './seeing';

type Extra = { run?: RunOptions; signal?: AbortSignal };

/** What to look like: another clip as it is graded now, or something from the library. */
export type Reference = { clipId: string } | { assetId: string };

export interface Recolored {
  clipId: string;
  /** What changed, for people: "0.6 stops brighter, warmer". Empty when it was right already. */
  words: string;
  grade: ColorGrade;
}

/** Moments of a shot, and colours of them, that are enough to know it. */
const MOMENTS = 5;
const COLORS = 2400;
const WIDTH = 160;

const spread = ({ start, end }: { start: number; end: number }): number[] => Array.from({ length: MOMENTS }, (_, i) => start + ((end - start) * (i + 0.5)) / MOMENTS);

/** Small pictures of a file at some moments. Only what shows of a clip is in them, not what it crops or keys away. */
function pixelsOf(asset: Asset, times: readonly number[], shown: Partial<Clip>, signal?: AbortSignal): Promise<ImageData[]> {
  const clips = times.map((sourceIn, i) => makeClip(asset.kind === 'image' ? 'image' : 'video', { ...shown, id: `moment${i}`, start: i, duration: 1, assetId: asset.id, sourceIn, speed: 0, fit: 'cover' }));
  const seq = makeSequence({ width: asset.width || 1280, height: asset.height || 720, tracks: [makeTrack('video', { clips })] });
  const project = makeProject(asset.name, 'edit', { assets: getProject().assets, sequences: { [seq.id]: seq }, activeSequenceId: seq.id });
  return renderPixels({ project, sequenceId: seq.id, mediaUrl, width: WIDTH, frames: clips.map((c) => c.start), transparent: true, ...(signal ? { signal } : {}) });
}

/** Colours spread evenly over pictures, without what is see-through. */
function colorsIn(images: readonly ImageData[]): Colors {
  const total = images.reduce((sum, { data }) => sum + data.length / 4, 0);
  // An odd step does not stay in the same columns.
  const step = Math.max(1, Math.floor(total / COLORS)) | 1;
  const out: number[] = [];
  for (const { data } of images) for (let i = 0; i < data.length; i += step * 4) if (data[i + 3]! > 250) out.push(data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255);
  return Float32Array.from(out);
}

async function colorsOf(asset: Asset, times: readonly number[], shown: Partial<Clip>, signal?: AbortSignal): Promise<Colors> {
  const colors = colorsIn(await pixelsOf(asset, times, shown, signal));
  if (colors.length < 300) throw new ApiFailure('nothing_there', `Hardly anything shows of "${asset.name}", so its colours cannot be measured.`, 'Undo its crop or its key, or choose something else.', 422);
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
  const wanted = measureColors(await referenceColors(to, signal));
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

async function referenceColors(to: Reference, signal?: AbortSignal): Promise<Colors> {
  if ('clipId' in to) {
    const { clip, asset } = footage(to.clipId);
    return colorsOf(asset, momentsOf(clip), asDrawn(clip, clip.color), signal);
  }
  const asset = getProject().assets[to.assetId];
  if (!asset || (asset.kind !== 'video' && asset.kind !== 'image')) throw new ApiFailure('kind', 'Colours can only be taken from a video or a picture.', undefined, 422);
  return colorsOf(asset, asset.kind === 'image' ? [0] : spread({ start: 0, end: asset.duration }), {}, signal);
}

type Dial = 'exposure' | 'contrast' | 'whites' | 'blacks' | 'temperature' | 'tint' | 'saturation';

/** How two settings differ, in words. */
export function changedWords(was: ColorGrade, is: ColorGrade): string {
  const by = (dial: Dial): number => is[dial] - was[dial];
  const say = (dial: Dial, more: string, less: string): string[] => {
    const size = Math.abs(by(dial));
    return size < 0.04 ? [] : [`${size < 0.15 ? 'a little ' : ''}${by(dial) > 0 ? more : less}`];
  };
  const stops = Math.abs(by('exposure'));
  return [
    ...(stops < 0.05 ? [] : [`${stops.toFixed(1)} stops ${by('exposure') > 0 ? 'brighter' : 'darker'}`]),
    ...say('contrast', 'more contrast', 'softer'), ...say('whites', 'brighter whites', 'calmer whites'), ...say('blacks', 'lighter blacks', 'deeper blacks'),
    ...say('temperature', 'warmer', 'cooler'), ...say('tint', 'less green', 'less magenta'), ...say('saturation', 'more colourful', 'less colourful'),
  ].join(', ');
}

// ---------------------------------------------------------------------------------------------------------------------
// In words, for the copilot

/** Where skin of every tone lies between red and yellow, in degrees, and how far around it still counts. */
const SKIN = 123;
const AROUND = 22;

const hundredths = (v: number): number => Math.round(v * 100);
const lean = ([blue, red]: readonly [number, number]): string =>
  [[blue, 'blue', 'yellow'] as const, [red, 'red', 'green'] as const].filter(([v]) => Math.abs(v) >= 0.012).map(([v, more, less]) => `${hundredths(Math.abs(v))} towards ${v > 0 ? more : less}`).join(' and ') || 'neutral';

/** What a picture measures, for someone who has no scopes to look at. */
export function numbersOf(image: ImageData): string {
  const colors = colorsIn([image]);
  const { tones, casts, colour } = measureColors(colors);
  const count = colors.length / 3;
  let [black, white, skin, angle] = [0, 0, 0, 0];
  for (let i = 0; i < colors.length; i += 3) {
    const [r, g, b] = [colors[i]!, colors[i + 1]!, colors[i + 2]!];
    if (Math.max(r, g, b) < 0.008) black++;
    if (Math.min(r, g, b) > 0.992) white++;
    const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
    const [blue, red] = [(b - y) / 1.8556, (r - y) / 1.5748];
    const at = (Math.atan2(red, blue) * 180) / Math.PI;
    if (y < 0.12 || y > 0.95 || Math.abs(Math.hypot(blue, red) - 0.15) > 0.12 || Math.abs(at - SKIN) > AROUND) continue;
    skin++;
    angle += at - SKIN;
  }
  const by = Math.round(angle / (skin || 1));
  const share = (n: number): string => `${hundredths(n / count)}%`;
  return [
    `Brightness ${hundredths(tones[0]!)} / ${hundredths(tones[4]!)} / ${hundredths(tones[8]!)} of 100 (darkest, middle, brightest)`,
    ...(black > count / 200 ? [`${share(black)} pure black`] : []), ...(white > count / 200 ? [`${share(white)} pure white`] : []),
    `cast of greyish things: dark ${lean(casts[0]!)}, middle ${lean(casts[1]!)}, bright ${lean(casts[2]!)}`,
    `colourfulness ${hundredths(colour)}`,
    ...(skin > count / 30 ? [`${share(skin)} skin-like, ${Math.abs(by) < 3 ? 'on the skin line' : `${Math.abs(by)} degrees from the skin line towards ${by > 0 ? 'yellow' : 'red'}`}`] : []),
  ].join('; ');
}

/** The same for moments of a file, and for frames of the open sequence as they will be exported. */
export const fileNumbers = async (asset: Asset, times: readonly number[], signal?: AbortSignal): Promise<string[]> => (await pixelsOf(asset, times, {}, signal)).map(numbersOf);
export async function frameNumbers(frames: number[], signal?: AbortSignal): Promise<string[]> {
  const images = await renderPixels({ project: getProject(), sequenceId: getSequence().id, mediaUrl, width: WIDTH, frames, ...(signal ? { signal } : {}) });
  return images.map(numbersOf);
}

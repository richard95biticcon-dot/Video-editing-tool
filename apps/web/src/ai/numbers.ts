/** What pictures measure and how colour settings differ, in words. */
import type { ColorGrade } from '@cutroom/core';
import { measureColors, type Colors } from '@cutroom/engine';

type Pixels = Pick<ImageData, 'data'>;

/** Colours that are enough to know a shot. */
const COLORS = 2400;

/** Colours spread evenly over pictures, without what is see-through. */
export function colorsIn(images: readonly Pixels[]): Colors {
  const total = images.reduce((sum, { data }) => sum + data.length / 4, 0);
  // An odd step does not stay in the same columns.
  const step = Math.max(1, Math.floor(total / COLORS)) | 1;
  const out: number[] = [];
  for (const { data } of images) for (let i = 0; i < data.length; i += step * 4) if (data[i + 3]! > 250) out.push(data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255);
  return Float32Array.from(out);
}

/** Where skin of every tone lies between red and yellow on a vectorscope, in degrees, how far around it still counts, and how much people differ. */
export const SKIN = 123;
const AROUND = 26;
const CLOSE = 5;

const hundredths = (v: number): number => Math.round(v * 100);
const lean = ([blue, red]: readonly [number, number]): string =>
  [[blue, 'blue', 'yellow'] as const, [red, 'red', 'green'] as const].filter(([v]) => Math.abs(v) >= 0.012).map(([v, more, less]) => `${hundredths(Math.abs(v))} towards ${v > 0 ? more : less}`).join(' and ') || 'neutral';

/** What a picture measures, for someone who has no scopes to look at. Bars and empty places are left out. */
export function numbersOf(image: Pixels): string {
  const colors = colorsIn([image]);
  const count = colors.length / 3;
  if (!count) return 'Nothing is on screen';
  const { tones, casts, colour } = measureColors(colors);
  let there = 0;
  for (let i = 3; i < image.data.length; i += 4) if (image.data[i]! > 250) there++;
  const covered = hundredths((there * 4) / image.data.length);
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
    ...(covered < 100 ? [`pictures cover ${covered}% of the frame, and only they were measured`] : []),
    ...(skin > count / 30 ? [`${share(skin)} skin-like, ${Math.abs(by) < CLOSE ? 'on the skin line' : `${Math.abs(by)} degrees from the skin line towards ${by > 0 ? 'yellow' : 'red'}`}`] : []),
  ].join('; ');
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

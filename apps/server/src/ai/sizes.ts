/** Picture sizes with exactly the wanted proportions, in the steps a model accepts. */

export interface Size {
  width: number;
  height: number;
}

type Rule = (width: number, height: number) => boolean;
export const shortSide = (most: number): Rule => (width, height) => Math.min(width, height) <= most;
export const pixels = (most: number): Rule => (width, height) => width * height <= most;

const divisor = (a: number, b: number): number => (b ? divisor(b, a % b) : a);

/** The largest size of this shape that still fits the rule. */
export function sizeFor(aspect: string, step: number, fits: Rule): Size {
  const [a = 1, b = 1] = aspect.split(':').map(Number);
  const unit = step / divisor(a, b);
  let times = 1;
  while (fits(a * unit * (times + 1), b * unit * (times + 1))) times++;
  return { width: a * unit * times, height: b * unit * times };
}

export const megapixels = ({ width, height }: Size): number => (width * height) / 1e6;

/** What a frame needs: 1K is sharp in a full HD video, 2K leaves room to zoom in. */
export const FRAME_SIDE: Record<string, number> = { '1K': 1080, '2K': 1440 };
export const ASPECTS = ['9:16', '4:5', '3:4', '2:3', '1:1', '3:2', '4:3', '5:4', '16:9', '21:9'];

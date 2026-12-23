/** What the browser and the server both have to know before a model is asked for something. */
import type { ModelInfo } from './api';

/** Cuts are made between frames and told in hundredths of a second, so a hair too long counts as exact. */
const HAIR = 0.05;

/** Whether a recording is too long or too short for a model. */
export function offLength({ limits }: Pick<ModelInfo, 'limits'>, seconds: number): 'long' | 'short' | null {
  const [min, max] = limits?.length ?? [0, Infinity];
  return seconds > max + HAIR ? 'long' : seconds < min - HAIR ? 'short' : null;
}

/** The first of these that takes so many seconds of a recording. Where none does, the one that takes the most, which can say how much that is. */
export function suitedFor<M extends Pick<ModelInfo, 'limits'>>(models: readonly M[], seconds: number): M | undefined {
  const most = ({ limits }: M) => limits?.length?.[1] ?? Infinity;
  return models.find((m) => !seconds || !offLength(m, seconds)) ?? [...models].sort((a, b) => most(b) - most(a))[0];
}

/** Seconds of a recording that go in, by the settings "from" and "to". No end, or an end of 0, is the end of the recording. */
export const goingIn = (params: Record<string, unknown> | undefined, duration: number): number => Math.min(Number(params?.to) || duration, duration) - (Number(params?.from) || 0);

/** A place in a picture that somebody clicked on, as fractions from the top left. */
export interface Click {
  x: number;
  y: number;
  /** False with a minus in front: whatever is asked for, not here. */
  meant: boolean;
}

/** What was clicked on in one picture. Of a film that is the one at this second, and null says that none was named. */
export interface ClickedPicture {
  at: number | null;
  clicks: Click[];
}

const place = (text: string): Click[] => {
  const meant = !text.trim().startsWith('-');
  const [x, y] = text.replace('-', '').split(',').map(Number);
  return x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y) ? [{ x, y, meant }] : [];
};

/** Reads "0.5,0.4; -0.1,0.9", and for several pictures of a film "1.5: 0.5,0.4 | 4: 0.6,0.5; -0.1,0.9". */
export function picturesClicked(text: string): ClickedPicture[] {
  return text.split('|').flatMap((part) => {
    const [second, places] = part.includes(':') ? [part.slice(0, part.indexOf(':')), part.slice(part.indexOf(':') + 1)] : [null, part];
    const [at, clicks] = [second === null ? null : Number(second), places.split(';').flatMap(place)];
    return clicks.length && (at === null || at >= 0) ? [{ at, clicks }] : [];
  });
}
export const clicksIn = (text: string): Click[] => picturesClicked(text).flatMap(({ clicks }) => clicks);

const short = (value: number, digits: number): string => String(Number(value.toFixed(digits)));
/** The same written down. */
export const clicksText = (pictures: readonly ClickedPicture[]): string =>
  pictures.filter(({ clicks }) => clicks.length).map(({ at, clicks }) => `${at === null ? '' : `${short(at, 4)}: `}${clicks.map(({ x, y, meant }) => `${meant ? '' : '-'}${short(x, 3)},${short(y, 3)}`).join('; ')}`).join(' | ');

/** "Remove the cup." is only the cup, for what has its own words around it. */
export const withoutOrder = (words: string): string => words.trim().replace(/^(please\s+)?(remove|erase|delete|take out|take away|get rid of)\s+/i, '').replace(/[.!\s]+$/, '');

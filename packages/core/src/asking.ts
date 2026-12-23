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

/** Reads "0.5,0.4; -0.1,0.9". */
export function clicksIn(text: string): Click[] {
  return text.split(';').flatMap((part) => {
    const meant = !part.trim().startsWith('-');
    const [x, y] = part.replace('-', '').split(',').map(Number);
    return x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y) ? [{ x, y, meant }] : [];
  });
}

/** "Remove the cup." is only the cup, for what has its own words around it. */
export const withoutOrder = (words: string): string => words.trim().replace(/^(please\s+)?(remove|erase|delete|take out|take away|get rid of)\s+/i, '').replace(/[.!\s]+$/, '');

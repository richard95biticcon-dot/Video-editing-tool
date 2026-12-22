import type { Range } from '@cutroom/core';

/** Seconds of air that stay before the first and after the last word. */
const BEFORE = 0.12;
const AFTER = 0.2;
/** A shorter remainder means that the measurement heard nothing but quiet. */
const LEAST = 0.4;

/** Whether nobody says anything in it. While the measurement is missing, somebody might. */
export const onlyQuiet = (duration: number, silences: readonly (readonly [number, number])[] = []): boolean =>
  duration - silences.reduce((sum, [from, to]) => sum + Math.max(0, Math.min(to, duration) - from), 0) < LEAST;

/**
 * The part of a take in which somebody speaks: without the moment before the first word, and without the reach for the mouse at the
 * end. `silences` are the quiet stretches measured in the file.
 */
export function spokenPart(duration: number, silences: readonly (readonly [number, number])[] = []): Range {
  const lead = silences.find(([from, to]) => from < 0.1 && to < duration)?.[1] ?? 0;
  const tail = silences.find(([from, to]) => to > duration - 0.1 && from > lead)?.[0] ?? duration;
  if (tail - lead < LEAST) return { start: 0, end: duration };
  return { start: Math.round(Math.max(0, lead - BEFORE) * 1000) / 1000, end: Math.round(Math.min(duration, tail + AFTER) * 1000) / 1000 };
}

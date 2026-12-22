/** Which time goes when pauses are cut out of the edit. Timeline seconds throughout. */
import type { Range } from '@cutroom/core';
import type { SpokenWord } from './text';

/** Left on each side of a pause that is shortened. */
const REST = 0.1;

/** The part of the pause after a word that can go. */
export const pauseOf = (words: readonly SpokenWord[], after: number): Range => ({ start: words[after]!.end + REST, end: words[after + 1]!.start - REST });

export const secondsOf = (ranges: readonly Range[]): number => ranges.reduce((sum, r) => sum + r.end - r.start, 0);

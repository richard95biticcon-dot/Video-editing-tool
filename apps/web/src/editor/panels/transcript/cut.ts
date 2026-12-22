/** Which time goes when words or pauses are cut out of the edit. Timeline seconds throughout. */
import type { Range } from '@cutroom/core';
import type { Span, SpokenWord } from './text';

/** A silence up to this long goes together with the words next to it. A longer one is something happening on screen. */
const BREATH = 2;
/** Left in front of the next word, so that its first sound is whole. */
const LEAD = 0.06;
/** Left on each side of a pause that is shortened. */
const REST = 0.1;

/** `clips` says where each clip begins and ends, so that no silent remains of an emptied clip stay behind. */
export function cutOf(words: readonly SpokenWord[], { from, to }: Span, clips: ReadonlyMap<string, Range>): Range {
  const first = words[from]!;
  const last = words[to]!;
  const before = words[from - 1];
  const after = words[to + 1];
  const said = words.slice(from, to + 1).reduce((end, w) => Math.max(end, w.end), 0);
  const head = before?.clipId === first.clipId ? Math.max(before!.end, first.start - LEAD) : Math.max(clips.get(first.clipId!)?.start ?? first.start, before?.end ?? 0);
  const tail = after && after.clipId === last.clipId ? after.start - LEAD : Math.min(clips.get(last.clipId!)?.end ?? said, after?.start ?? Infinity);
  return {
    start: head < first.start && first.start - head <= BREATH ? head : first.start,
    end: tail > said && tail - said <= BREATH ? tail : said,
  };
}

/** The part of the pause after a word that can go. */
export const pauseOf = (words: readonly SpokenWord[], after: number): Range => ({ start: words[after]!.end + REST, end: words[after + 1]!.start - REST });

export const secondsOf = (ranges: readonly Range[]): number => ranges.reduce((sum, r) => sum + r.end - r.start, 0);

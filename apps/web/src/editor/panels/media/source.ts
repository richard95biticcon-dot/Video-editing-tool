/** The arithmetic of the source viewer: which part of a file goes where, and which stretch of a long file the strip shows. */

/** Seconds. Null: not marked. */
export interface Marks {
  in: number | null;
  out: number | null;
}
export const NO_MARKS: Marks = { in: null, out: null };

/** A mark set on the far side of the other one drops that other one, so a range never runs backwards. */
export function mark(marks: Marks, edge: 'in' | 'out', at: number): Marks {
  if (edge === 'in') return { in: at, out: marks.out !== null && marks.out <= at ? null : marks.out };
  return { in: marks.in !== null && marks.in >= at ? null : marks.in, out: at };
}

export interface Placement {
  at: number;
  from: number;
  to: number;
}

/**
 * Three-point editing. Marks on the file and on the timeline decide together: two of them fix the length, a third says
 * where. With only an out mark on one side the clip is laid down backwards from it. Marks on the timeline win over marks
 * on the file when all four are set, because a hole that has to be filled is the more pressing one.
 */
export function placeRange(file: Marks & { duration: number }, line: Marks & { playhead: number }): Placement {
  const from = file.in ?? 0;
  const to = file.out ?? file.duration;
  if (line.in !== null && line.out !== null && line.out > line.in) {
    const length = line.out - line.in;
    if (file.in !== null || file.out === null) return { at: line.in, from, to: Math.min(file.duration, from + length) };
    const start = Math.max(0, file.out - length);
    return { at: line.out - (file.out - start), from: start, to: file.out };
  }
  if (line.out !== null && line.in === null) {
    // There may be less room before the mark than the range is long.
    const length = Math.min(to - from, line.out);
    return { at: line.out - length, from: to - length, to };
  }
  return { at: line.in ?? line.playhead, from, to };
}

export interface Window {
  from: number;
  to: number;
}

/** Zooms the strip around a moment, which stays under the pointer. `factor` below 1 shows less time. */
export function zoomWindow({ from, to }: Window, duration: number, factor: number, around: number): Window {
  const length = Math.min(duration, Math.max(Math.min(1, duration), (to - from) * factor));
  const share = to > from ? (around - from) / (to - from) : 0.5;
  const start = Math.min(duration - length, Math.max(0, around - share * length));
  return { from: start, to: start + length };
}

export function panWindow({ from, to }: Window, duration: number, by: number): Window {
  const start = Math.min(duration - (to - from), Math.max(0, from + by));
  return { from: start, to: start + (to - from) };
}

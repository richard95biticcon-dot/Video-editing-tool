/**
 * What to keep of everything that was said when there is only so much time: a few whole stretches that say the most, each of them beginning and
 * ending where somebody could come in and leave. By the wording alone (wording.ts), so it is a start for a person and no judgement.
 */
import { asksForIt } from './borrowed';
import type { ProjectKind } from './types';
import { readLines, WORDING, type SaidLine } from './wording';

export interface Choice extends SaidLine {
  assetId: string;
  /** What it takes in the cut, in seconds. */
  takes: number;
}

/** After a longer silence than this, in seconds, something else begins. */
const TOGETHER = 4;
/** What it costs to jump to another place, in seconds of very good talk. It keeps a cut from being pieced together out of single lines. */
const JUMP = 6;
/** How much a good or bad first and last line of a stretch count, and how many times that the very first one does: it decides who stays. */
const [OPENS, LANDS, FIRST] = [5, 3, 3];
/** An advert or a greeting is not worth its time, whatever else is in it. */
const CHORE = -10;
/** An answer this short, in words, says nothing without its question. */
const SHORT = 12;
/** A line that promises something is a good beginning. As the last one it leaves people waiting: "So here is what I got wrong." */
const PROMISES = /\b(here['’]?s|here (is|are)|this is) (what|why|how|the thing|my)\b|\b(two|three|four|five|a few|some) (things|reasons|ways|steps|rules)\.?$|\b(let me|i['’]ll|i will) (explain|show you|tell you)\b|[:,;…]$/i;
/** An ad tells its story in order, so what is said late is a bad beginning for it. */
const LATE = 4;
/** Less than this share of the time is not what somebody asked for who named a length. */
const LEAST = 0.6;
/** Time is counted in this many parts, which is finer than anybody hears. */
const PARTS = 2000;

const total = (lines: readonly Choice[]): number => lines.reduce((sum, l) => sum + l.takes, 0);

/** Which lines to keep, so that they take no more than so many seconds together. There is always one, even when it is longer than that. */
export function gistOf(lines: readonly Choice[], seconds: number, kind?: ProjectKind): boolean[] {
  if (kind !== 'ad' || total(lines) <= seconds) return stretches(lines, seconds, 0);
  const ending = askingEnd(lines);
  const spare = seconds - total(ending.map((i) => lines[i]!));
  if (!ending.length || spare < seconds / 2) return stretches(lines, seconds, LATE);
  const before = stretches(lines.slice(0, ending[0]), spare, LATE);
  return lines.map((_, i) => ending.includes(i) || Boolean(before[i]));
}

/** What an ad asks for at its end, as positions. People say it in several ways until they like one, so of lines that are nearly alike it is the last. */
function askingEnd(lines: readonly Choice[]): number[] {
  const last = lines.findLastIndex((l) => asksForIt(l.text));
  if (last < Math.max(1, lines.length * 0.6)) return [];
  const words = (i: number) => new Set(lines[i]!.text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const alike = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length >= Math.min(a.size, b.size) * 0.6;
  const end = [last];
  for (let i = last - 1; i > 0 && asksForIt(lines[i]!.text); i--) if (!end.some((j) => alike(words(i), words(j)))) end.unshift(i);
  return end;
}

/** The best stretches for this much time. `late`: what it costs to begin with the last line instead of the first. */
function stretches(lines: readonly Choice[], seconds: number, late: number): boolean[] {
  if (total(lines) <= seconds) return lines.map(() => true);
  const marks = readLines(lines);
  const good = lines.filter((_, i) => !marks[i]!.chores);
  if (!good.length) return nearest(lines, lines, seconds);
  const goesOn = lines.map((l, i) => i > 0 && l.assetId === lines[i - 1]!.assetId && l.start >= lines[i - 1]!.end - 0.01 && l.gap < TOGETHER);
  const answers = (i: number): boolean => i > 0 && lines[i]!.words < SHORT && lines[i]!.speaker !== lines[i - 1]!.speaker && WORDING.ASKS.test(lines[i - 1]!.text);
  // Where somebody turns to something else is a place to begin at, and nothing to have in the middle.
  const worth = marks.map((mark, i) => (mark.chores ? CHORE : mark.interest * lines[i]!.takes - (mark.turn ? 3 : 0)));
  const opening = marks.map((mark, i) => (mark.open - 0.5) * OPENS + (mark.turn ? 3 : 0) - (answers(i) ? 2 : 0) - JUMP);
  const ending = marks.map((mark, i) => (mark.land - 0.5) * LANDS - (WORDING.ASKS.test(lines[i]!.text) || PROMISES.test(lines[i]!.text) ? 6 : 0));

  const parts = (time: number) => Math.round((time / seconds) * PARTS);
  // Rounded by where a line begins and ends, so that a stretch of a hundred lines is as exact as one of two.
  let [time, at] = [0, 0];
  const size = lines.map((l) => {
    const from = at;
    time += l.takes;
    at = Math.max(from + 1, parts(time));
    return at - from;
  });
  // The best that can be had for exactly so much time: when the last line looked at is left out, and when it is used.
  const [out, used] = [new Float64Array(PARTS + 1).fill(-Infinity), new Float64Array(PARTS + 1).fill(-Infinity)];
  out[0] = 0;
  const steps = lines.map((_, i) => {
    // Whether the line before was used: when this one is left out or begins a stretch, and when it goes on with one.
    const [ended, on] = [new Uint8Array(PARTS + 1), new Uint8Array(PARTS + 1)];
    for (let m = 0; i && m <= PARTS; m++) {
      const over = used[m]! + ending[i - 1]!;
      if (over <= out[m]!) continue;
      ended[m] = 1;
      out[m] = over;
    }
    // From the longest down, so that what is read still belongs to the line before.
    for (let m = PARTS; m >= 0; m--) {
      const before = m - size[i]!;
      const begun = before < 0 ? -Infinity : out[before]! + (before ? opening[i]! : opening[i]! * FIRST - (late * i) / lines.length);
      const further = before >= 0 && goesOn[i] ? used[before]! : -Infinity;
      on[m] = +(further >= begun);
      used[m] = worth[i]! + Math.max(begun, further);
    }
    return { ended, on };
  });

  const best = (m: number) => Math.max(out[m]!, used[m]! + ending.at(-1)!);
  const keepFor = (time: number): boolean[] => {
    const keep = lines.map(() => false);
    let [m, last] = [time, best(time) > out[time]!];
    for (let i = lines.length - 1; i >= 0; i--) {
      const { ended, on } = steps[i]!;
      keep[i] = last;
      const further = last && on[m] === 1;
      if (last) m -= size[i]!;
      last = further || ended[m] === 1;
    }
    return keep;
  };
  const least = Math.max(1, parts(LEAST * Math.min(seconds, total(good))));
  const times = Array.from({ length: PARTS + 1 - least }, (_, i) => least + i).filter((m) => best(m) > -Infinity).sort((a, b) => best(b) - best(a));
  for (const time of times) {
    const keep = keepFor(time);
    // What is rounded adds up over many stretches.
    if (total(lines.filter((_, i) => keep[i])) <= seconds + 0.1) return keep;
  }
  return nearest(lines, good, seconds);
}

/** For lines that are too long to choose among, as in a transcript without full stops. */
function nearest(lines: readonly Choice[], among: readonly Choice[], seconds: number): boolean[] {
  const one = among.reduce((a, b) => (Math.abs(b.takes - seconds) < Math.abs(a.takes - seconds) ? b : a));
  return lines.map((l) => l === one);
}

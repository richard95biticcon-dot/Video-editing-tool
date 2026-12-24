/** Whether the words of a script fit their time, and how to make them fit. */
import { readingSeconds, totalSeconds, type BeatTime, type ScriptBeat } from '@cutroom/core';
import { readingRoom, timeBeats, wordBudget } from './script';
import { countWords } from './wording';

export interface WordFit {
  words: number;
  /** How many there is time for. Null when all of them are recorded, so that nothing is left to fit. */
  room: number | null;
  over: boolean;
}

/** Lines that are recorded take the time they take. Only the others have to fit the plan. */
export function wordFit(times: readonly BeatTime[], pace: number): WordFit {
  const count = (list: readonly BeatTime[]) => list.reduce((n, t) => n + countWords(t.vo), 0);
  const open = times.filter((t) => !t.recorded);
  const [words, left, room] = [count(times), count(open), wordBudget(totalSeconds(open), pace)];
  return { words, room: left ? words - left + room : null, over: left > room * 1.12 };
}

/** The same for a script in which nobody speaks: every text has to be read before the next one comes. */
export const readFit = (times: readonly BeatTime[]): WordFit => ({
  words: times.reduce((n, t) => n + countWords(t.overlay), 0), room: readingRoom(times.map((t) => t.seconds)), over: times.some((t) => readingSeconds(t.overlay) > t.seconds + 0.3),
});

/** The lengths that bring a script to `total` seconds, for the beats that can still be planned. Empty when that changes nothing. */
export function fitTo(beats: readonly ScriptBeat[], times: readonly BeatTime[], total: number, pace: number): Pick<ScriptBeat, 'id' | 'seconds'>[] {
  const open = beats.filter((_, i) => !times[i]!.recorded);
  const recorded = totalSeconds(times.filter((t) => t.recorded));
  const fitted = timeBeats(open, Math.max(0, total - recorded), pace);
  const nearer = Math.abs(recorded + totalSeconds(fitted) - total) < Math.abs(totalSeconds(times) - total) - 0.2;
  return nearer ? fitted.filter((b, i) => Math.abs(b.seconds - open[i]!.seconds) > 0.04).map(({ id, seconds }) => ({ id, seconds })) : [];
}

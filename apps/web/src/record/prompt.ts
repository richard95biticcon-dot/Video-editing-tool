/** The words of a prompter: how they are divided into lines, and how far they have moved. Positions in the text are counted in words. */
import { countWords } from '@cutroom/core';

/** Between two sentences. Chinese and Japanese leave no space there. */
const SENTENCE = /(?<=[.!?…]["'”’)\]]*)\s+(?=["'“‘(\[¿¡]*[\p{Lu}\d])|(?<=[。！？][」』”’）]*)(?![。！？」』”’）])/u;

/** Every sentence and every line break begins a new line, so that the eye finds its place again. */
export function linesOf(text: string): string[] {
  const parts = text.split(/\n+/).flatMap((block) => block.split(SENTENCE)).map((part) => part.trim()).filter(Boolean);
  const lines: string[] = [];
  for (const part of parts) {
    const before = lines.at(-1);
    // "Dr. Lee" is not two sentences.
    if (before && /^\p{Lu}\p{L}{0,2}\.$/u.test(before.split(' ').at(-1)!) && text.includes(`${before.split(' ').at(-1)} ${part}`)) lines[lines.length - 1] = `${before} ${part}`;
    else lines.push(part);
  }
  return lines;
}

/** How many words come before each line. The last number is all of them. */
export function startsOf(lines: string[]): number[] {
  const starts = [0];
  for (const line of lines) starts.push(starts.at(-1)! + Math.max(1, countWords(line)));
  return starts;
}

/** The line that is being read once `read` words have been said. */
export const lineAt = (starts: number[], read: number): number => Math.max(0, Math.min(starts.length - 2, starts.findLastIndex((start) => start <= read)));

/**
 * How far the text has moved up when `read` words have been said, so that the word being read is always at the same height. `tops` are
 * the upper edges of the lines and, as the last one, the end of the text.
 */
export function offsetAt(starts: number[], tops: number[], read: number): number {
  if (starts.length < 2) return 0;
  const at = lineAt(starts, read);
  const [from, to] = [starts[at]!, starts[at + 1]!];
  const share = Math.min(1, Math.max(0, (read - from) / Math.max(1, to - from)));
  return tops[at]! + (tops[at + 1]! - tops[at]!) * share;
}

/** Where the text stands one line further, or one line back. Going back from the middle of a line first goes to its beginning. */
export function step(starts: number[], read: number, by: 1 | -1): number {
  const at = lineAt(starts, read);
  if (by > 0) return starts[Math.min(starts.length - 1, at + 1)]!;
  return read - starts[at]! > 2 ? starts[at]! : starts[Math.max(0, at - 1)]!;
}

/** Seconds it takes to say all of it at so many words a minute. */
export const secondsToSay = (text: string, pace: number): number => (countWords(text) / pace) * 60;
